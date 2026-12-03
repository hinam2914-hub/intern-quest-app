"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Sub = {
    id: string;
    user_id: string;
    step_no: number;
    status: string;
    scheduled_date: string | null;
    mtg_date: string | null;
    event_date: string | null;
    mtg_attended: boolean | null;
    event_no_cancel: boolean | null;
    review: string | null;
    admin_comment?: string | null;   // 管理者からのコメント・差し戻し理由（列が無い環境では常に空）
    created_at: string;
    name?: string;
};

// 0＝一人前チャレンジ研修の感想（冒険マップの3つ目のSTEP。テスト合格に加えて、この感想の承認でクリアになる）
const STEP_LABEL: Record<number, string> = { 0: "一人前チャレンジ研修（感想）", 1: "STEP1 入社・スラック研修", 2: "STEP2 登竜門キックオフ研修", 3: "STEP3 プレイヤー昇格", 4: "STEP4 DRMスタート", 5: "STEP5 キャリア面談・配属" };
const STEP_PT: Record<number, number> = { 0: 0, 1: 10, 2: 10, 3: 20, 4: 20, 5: 20 };

// STEP色分け: 1緑 2青 3紫 4オレンジ 5金
const STEP_COLOR: Record<number, { fg: string; bg: string; bd: string }> = {
    0: { fg: "#38bdf8", bg: "rgba(56,189,248,.12)", bd: "rgba(56,189,248,.35)" },
    1: { fg: "#34d399", bg: "rgba(52,211,153,.12)", bd: "rgba(52,211,153,.35)" },
    2: { fg: "#60a5fa", bg: "rgba(96,165,250,.12)", bd: "rgba(96,165,250,.35)" },
    3: { fg: "#a78bfa", bg: "rgba(167,139,250,.12)", bd: "rgba(167,139,250,.35)" },
    4: { fg: "#fb923c", bg: "rgba(251,146,60,.12)", bd: "rgba(251,146,60,.35)" },
    5: { fg: "#fbbf24", bg: "rgba(251,191,36,.12)", bd: "rgba(251,191,36,.35)" },
};

// 提出タイプアイコン
const stepIcon = (n: number) => n === 0 ? "🌱" : n === 1 ? "🏘️" : n === 2 ? "📚" : n === 3 ? "🎁" : n === 4 ? "📞" : "🤝";

const STEPS = [
    { no: 1, icon: "🏘️", title: "入社・スラック研修" },
    { no: 2, icon: "⛩️", title: "登竜門キックオフ" },
    { no: 3, icon: "🔮", title: "プレイヤー昇格" },
    { no: 4, icon: "📨", title: "DRMスタート" },
    { no: 5, icon: "🏛️", title: "キャリア面談・配属" },
    { no: 6, icon: "🏆", title: "営業デビュー" },
];

// 経過時間の表示（🟢新しい 🟡数時間 🔴3日以上）
function timeAgo(iso: string): { label: string; color: string } {
    const diff = Date.now() - new Date(iso).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 60) return { label: min <= 1 ? "たった今" : min + "分前", color: "#34d399" };
    const hr = Math.floor(min / 60);
    if (hr < 24) return { label: hr + "時間前", color: "#fbbf24" };
    const day = Math.floor(hr / 24);
    return { label: day + "日前", color: day >= 3 ? "#ef4444" : "#fbbf24" };
}

type Filter = "all" | "pending" | "approved" | 1 | 2 | 3 | 4 | 5;

export default function JourneyTab() {
    const [subs, setSubs] = useState<Sub[]>([]);
    const [totalInterns, setTotalInterns] = useState(0);
    const [doneByStep, setDoneByStep] = useState<Record<number, number>>({});
    const [loading, setLoading] = useState(true);
    const [showApproved, setShowApproved] = useState(false);
    const [filter, setFilter] = useState<Filter>("all");
    const [menuOpen, setMenuOpen] = useState<string | null>(null);
    // コメント／却下の入力欄（どの提出に対して開いているか）
    const [box, setBox] = useState<{ id: string; mode: "comment" | "reject"; text: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [showRejected, setShowRejected] = useState(false);
    const [roster, setRoster] = useState<{ title: string; people: { name: string; date: string }[] } | null>(null);
    const [userMax, setUserMax] = useState<Record<string, { name: string; max: number; dates: Record<number, string> }>>({});

    const load = async () => {
        setLoading(true);
        const [{ data: subRows }, { data: userRows }] = await Promise.all([
            supabase.from("journey_submissions").select("*").in("step_no", [0, 1, 2, 3, 4, 5]).order("created_at", { ascending: false }),
            supabase.from("profiles").select("id, name").eq("is_active", true),
        ]);
        const nameMap: Record<string, string> = {};
        (userRows || []).forEach((u: any) => { nameMap[u.id] = u.name; });
        setSubs(((subRows || []).map((s: any) => ({ ...s, name: nameMap[s.user_id] || "(不明)" }))) as Sub[]);
        setTotalInterns((userRows || []).length);
        const maxApproved: Record<string, number> = {};
        const um: Record<string, { name: string; max: number; dates: Record<number, string> }> = {};
        (subRows || []).forEach((s: any) => {
            if (s.status === "approved") {
                maxApproved[s.user_id] = Math.max(maxApproved[s.user_id] || 0, s.step_no);
                if (!um[s.user_id]) um[s.user_id] = { name: nameMap[s.user_id] || "(不明)", max: 0, dates: {} };
                um[s.user_id].max = Math.max(um[s.user_id].max, s.step_no);
                um[s.user_id].dates[s.step_no] = (s.created_at || "").slice(0, 10);
            }
        });
        setUserMax(um);
        const d: Record<number, number> = {};
        for (let st = 1; st <= 5; st++) d[st] = Object.values(maxApproved).filter((m) => m >= st).length;
        setDoneByStep(d);
        setLoading(false);
    };

    useEffect(() => { load(); }, []);

    const approve = async (s: Sub) => {
        const pt = STEP_PT[s.step_no] || 0;
        if (!confirm(s.name + " さんの「" + STEP_LABEL[s.step_no] + "」を承認しますか？" + (pt > 0 ? "（+" + pt + "pt）" : "（ポイントの付与はありません）"))) return;
        const { error } = await supabase.from("journey_submissions").update({ status: "approved" }).eq("id", s.id);
        if (error) { alert("承認に失敗: " + error.message); return; }
        if (s.status !== "approved" && pt > 0) {
            const { error: phErr } = await supabase.from("points_history").insert({ user_id: s.user_id, change: STEP_PT[s.step_no], reason: STEP_LABEL[s.step_no] + " 完了" });
            if (phErr) alert("ポイント付与に失敗: " + phErr.message);
        }
        await load();
    };

    // admin_comment 列が無い（SQL未実行）かどうか
    const noCommentCol = (e: any) => !!e && (e.code === "PGRST204" || e.code === "42703" || String(e.message || "").includes("admin_comment"));
    const notify = async (s: Sub, title: string, message: string, icon: string) => {
        const { error } = await supabase.from("notifications").insert({ user_id: s.user_id, type: "journey", title, message, link: "/skill-board?journey=1", icon });
        return !error;
    };

    /** コメントを送る：本人に通知し、提出にも残す（状態は変えない） */
    const sendComment = async (s: Sub, text: string) => {
        const t = text.trim(); if (!t || busy) return;
        setBusy(true);
        const { error } = await supabase.from("journey_submissions").update({ admin_comment: t }).eq("id", s.id);
        const kept = !error;
        if (error && !noCommentCol(error)) { setBusy(false); alert("コメントの保存に失敗: " + error.message); return; }
        const sent = await notify(s, "💬 冒険マップにコメントが届きました", "「" + STEP_LABEL[s.step_no] + "」：" + t, "💬");
        setBusy(false); setBox(null);
        if (!sent) alert("コメントは保存しましたが、本人への通知に失敗しました");
        else if (!kept) alert("本人に通知しました。（journey_review.sql が未実行のため、コメントは通知にだけ残ります）");
        await load();
    };

    /** 却下（差し戻し）：承認待ち → 差し戻し。理由は必須。ポイントは動かない（承認前なので付与していない） */
    const reject = async (s: Sub, text: string) => {
        const t = text.trim(); if (!t || busy) return;
        if (s.status !== "pending") { alert("却下できるのは承認待ちの提出だけです"); return; }
        setBusy(true);
        let { error } = await supabase.from("journey_submissions").update({ status: "rejected", admin_comment: t }).eq("id", s.id);
        if (noCommentCol(error)) ({ error } = await supabase.from("journey_submissions").update({ status: "rejected" }).eq("id", s.id));
        if (error) { setBusy(false); alert("却下に失敗: " + error.message); return; }
        const sent = await notify(s, "↩ 冒険マップの提出が差し戻されました", "「" + STEP_LABEL[s.step_no] + "」：" + t + "（直してもう一度送ってください）", "↩");
        setBusy(false); setBox(null);
        if (!sent) alert("却下しましたが、本人への通知に失敗しました");
        await load();
    };

    const revoke = async (s: Sub) => {
        setMenuOpen(null);
        if (!confirm(s.name + " さんの「" + STEP_LABEL[s.step_no] + "」の承認を取り消しますか？")) return;
        const { error } = await supabase.from("journey_submissions").update({ status: "pending" }).eq("id", s.id);
        if (error) { alert("取り消しに失敗: " + error.message); return; }
        await load();
    };

    if (loading) return <div style={{ padding: 40, color: "#8b8fa8" }}>集計中...</div>;

    const pending = subs.filter(s => s.status === "pending");
    const approved = subs.filter(s => s.status === "approved");
    const rejected = subs.filter(s => s.status === "rejected");

    const doneAll = doneByStep[5] || 0;
    const inProgress = new Set(subs.map(s => s.user_id)).size;
    const step3reach = doneByStep[3] || 0;
    const completeRate = totalInterns > 0 ? Math.round((doneAll / totalInterns) * 100) : 0;

    const openRoster = (minStep: number, title: string) => {
        const people = Object.values(userMax)
            .filter((u) => u.max >= minStep)
            .sort((a, b) => b.max - a.max)
            .map((u) => ({ name: u.name, date: u.dates[minStep] || u.dates[u.max] || "" }));
        setRoster({ title, people });
    };

    const applyFilter = (list: Sub[]) => {
        if (filter === "all") return list;
        if (filter === "pending") return list.filter(s => s.status === "pending");
        if (filter === "approved") return list.filter(s => s.status === "approved");
        return list.filter(s => s.step_no === filter);
    };

    const kpiCard = (label: string, value: string, sub: string, accent: string, onClick?: () => void) => (
        <div onClick={onClick} style={{ flex: "1 1 180px", padding: "20px 22px", borderRadius: 24, background: "linear-gradient(145deg, rgba(139,92,246,.18), rgba(30,27,58,.6))", border: "1px solid rgba(167,139,250,.25)", boxShadow: "0 4px 24px rgba(139,92,246,.15)", backdropFilter: "blur(8px)", cursor: onClick ? "pointer" : "default" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#a78bfa", marginBottom: 8 }}>{label}</div>
            <div style={{ fontSize: 30, fontWeight: 900, color: accent, lineHeight: 1 }}>{value}</div>
            <div style={{ fontSize: 11, color: "#8b8fa8", marginTop: 6 }}>{sub}</div>
        </div>
    );

    const feedCard = (s: Sub) => {
        const c = STEP_COLOR[s.step_no];
        const t = timeAgo(s.created_at);
        return (
            <div key={s.id} style={{ padding: "18px 20px", borderRadius: 24, background: "linear-gradient(160deg, rgba(30,27,58,.75), rgba(14,12,28,.75))", border: "1px solid rgba(139,92,246,.18)", boxShadow: "0 4px 18px rgba(0,0,0,.25)", marginBottom: 16, backdropFilter: "blur(6px)" }}>
                {/* ヘッダー行 */}
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                    <div style={{ width: 40, height: 40, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, background: c.bg, border: "2px solid " + c.bd, flexShrink: 0 }}>{stepIcon(s.step_no)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 15, fontWeight: 800, color: "#f9fafb" }}>{s.name}</span>
                            <span style={{ fontSize: 11, fontWeight: 800, color: c.fg, background: c.bg, border: "1px solid " + c.bd, padding: "2px 10px", borderRadius: 999 }}>{STEP_LABEL[s.step_no]}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 3, fontSize: 11.5, color: "#8b8fa8", flexWrap: "wrap" }}>
                            <span style={{ color: t.color, fontWeight: 700 }}>● {t.label}</span>
                            {s.scheduled_date && <span>📅 {s.scheduled_date}</span>}
                            {s.step_no === 3 && s.mtg_date && <span>🗣 MTG {s.mtg_date}</span>}
                            {s.step_no === 3 && s.event_date && <span>🎪 {s.event_date}</span>}
                        </div>
                    </div>
                    {/* 右アクション */}
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, position: "relative" }}>
                        <button title="コメントを送る" onClick={() => setBox(box?.id === s.id && box.mode === "comment" ? null : { id: s.id, mode: "comment", text: "" })} style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid rgba(167,139,250,.35)", cursor: "pointer", background: "transparent", color: "#a78bfa", fontSize: 12, fontWeight: 800 }}>💬</button>
                        {s.status === "pending"
                            ? <button onClick={() => approve(s)} style={{ padding: "8px 18px", borderRadius: 999, border: "none", cursor: "pointer", background: "linear-gradient(135deg, #34d399, #10b981)", color: "#fff", fontSize: 12.5, fontWeight: 800, boxShadow: "0 2px 12px rgba(52,211,153,.35)" }}>✔ 承認</button>
                            : s.status === "rejected"
                                ? <span style={{ fontSize: 12, fontWeight: 800, color: "#f87171" }}>↩ 差し戻し済み</span>
                                : <span style={{ fontSize: 12, fontWeight: 800, color: "#34d399" }}>✔ 承認済み</span>}
                        {s.status === "pending" && <button onClick={() => setBox(box?.id === s.id && box.mode === "reject" ? null : { id: s.id, mode: "reject", text: "" })} style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid rgba(248,113,113,.5)", cursor: "pointer", background: "transparent", color: "#f87171", fontSize: 12.5, fontWeight: 800 }}>↩ 却下</button>}
                        <button onClick={() => setMenuOpen(menuOpen === s.id ? null : s.id)} style={{ padding: "6px 10px", borderRadius: 8, border: "none", cursor: "pointer", background: "transparent", color: "#8b8fa8", fontSize: 16, fontWeight: 900 }}>⋯</button>
                        {menuOpen === s.id && (
                            <div style={{ position: "absolute", top: "110%", right: 0, zIndex: 10, background: "#1a1830", border: "1px solid rgba(139,92,246,.3)", borderRadius: 12, padding: 6, boxShadow: "0 8px 24px rgba(0,0,0,.5)" }}>
                                {s.status === "approved" && <button onClick={() => revoke(s)} style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", background: "transparent", color: "#f87171", fontSize: 12.5, fontWeight: 700, whiteSpace: "nowrap" }}>承認を取り消す</button>}
                                <button onClick={() => { setMenuOpen(null); alert("詳細画面は準備中です"); }} style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer", background: "transparent", color: "#c2b8ee", fontSize: 12.5, fontWeight: 700, whiteSpace: "nowrap" }}>👀 詳細</button>
                            </div>
                        )}
                    </div>
                </div>
                {/* 提出内容 */}
                {s.review && <div style={{ fontSize: 13, color: "#c2b8ee", lineHeight: 1.7, whiteSpace: "pre-wrap", padding: "12px 14px", borderRadius: 14, background: "rgba(0,0,0,.25)", border: "1px solid rgba(255,255,255,.04)" }}>{s.review}</div>}
                {/* 管理者からのコメント・差し戻し理由 */}
                {s.admin_comment && (
                    <div style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.7, whiteSpace: "pre-wrap", padding: "10px 14px", borderRadius: 14, background: s.status === "rejected" ? "rgba(248,113,113,.1)" : "rgba(167,139,250,.1)", border: "1px solid " + (s.status === "rejected" ? "rgba(248,113,113,.3)" : "rgba(167,139,250,.3)"), color: s.status === "rejected" ? "#fca5a5" : "#d8ccff" }}>
                        <b style={{ marginRight: 8 }}>{s.status === "rejected" ? "↩ 差し戻し理由" : "💬 送ったコメント"}</b>{s.admin_comment}
                    </div>
                )}
                {/* コメント／却下の入力欄 */}
                {box?.id === s.id && (
                    <div style={{ marginTop: 10, padding: 12, borderRadius: 14, background: "rgba(0,0,0,.3)", border: "1px solid " + (box.mode === "reject" ? "rgba(248,113,113,.4)" : "rgba(167,139,250,.4)") }}>
                        <div style={{ fontSize: 12, fontWeight: 800, color: box.mode === "reject" ? "#fca5a5" : "#c4b5fd", marginBottom: 6 }}>{box.mode === "reject" ? "↩ 却下する理由（必須）：本人に通知され、もう一度提出できる状態に戻ります" : "💬 コメント：本人に通知されます（承認・却下はしません）"}</div>
                        <textarea autoFocus value={box.text} onChange={(e) => setBox({ ...box, text: e.target.value })} rows={3} placeholder={box.mode === "reject" ? "例：感想が短いので、学んだことを3つ書いてください" : "例：いいね！次のSTEPも期待してます"} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(255,255,255,.15)", background: "rgba(0,0,0,.35)", color: "#f9fafb", fontSize: 14, lineHeight: 1.6, resize: "vertical", outline: "none", fontFamily: "inherit" }} />
                        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
                            <button onClick={() => setBox(null)} disabled={busy} style={{ padding: "8px 16px", borderRadius: 999, border: "1px solid rgba(255,255,255,.15)", cursor: "pointer", background: "transparent", color: "#c2b8ee", fontSize: 12.5, fontWeight: 800 }}>やめる</button>
                            <button onClick={() => (box.mode === "reject" ? reject(s, box.text) : sendComment(s, box.text))} disabled={busy || !box.text.trim()} style={{ padding: "8px 18px", borderRadius: 999, border: "none", cursor: busy || !box.text.trim() ? "not-allowed" : "pointer", opacity: busy || !box.text.trim() ? 0.5 : 1, background: box.mode === "reject" ? "linear-gradient(135deg,#f87171,#dc2626)" : "linear-gradient(135deg,#a78bfa,#7c5cf0)", color: "#fff", fontSize: 12.5, fontWeight: 800 }}>{busy ? "送信中…" : box.mode === "reject" ? "↩ 却下して通知する" : "💬 コメントを送る"}</button>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const chip = (label: string, val: Filter) => (
        <button key={String(val)} onClick={() => setFilter(val)} style={{ padding: "7px 16px", borderRadius: 999, border: filter === val ? "1px solid rgba(167,139,250,.6)" : "1px solid rgba(255,255,255,.1)", cursor: "pointer", background: filter === val ? "rgba(139,92,246,.25)" : "rgba(255,255,255,.03)", color: filter === val ? "#e5e0ff" : "#8b8fa8", fontSize: 12.5, fontWeight: 800 }}>{label}</button>
    );

    const filteredPending = applyFilter(pending);
    const filteredApproved = applyFilter(approved);
    const filteredRejected = filter === "pending" || filter === "approved" ? [] : applyFilter(rejected);

    return (
        <div style={{ padding: "8px 0" }}>
            <div style={{ marginBottom: 20 }}>
                <h2 style={{ fontSize: 22, fontWeight: 900, color: "#f9fafb", margin: "0 0 4px" }}>🗺️ 冒険マップ 司令室</h2>
                <p style={{ fontSize: 13, color: "#8b8fa8", margin: 0 }}>インターン全員の成長ログをリアルタイムで管理</p>
            </div>

            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 24 }}>
                {kpiCard("全体完了率", completeRate + "%", "STEP5到達 " + doneAll + " / " + totalInterns + "名", "#a78bfa", () => openRoster(5, "STEP5到達者"))}
                {kpiCard("進行中インターン", inProgress + "名", "冒険マップ開始済み", "#818cf8", () => openRoster(1, "冒険マップ進行中"))}
                {kpiCard("STEP3到達", step3reach + "名", "プレイヤー昇格以上", "#34d399", () => openRoster(3, "STEP3到達者"))}
                {kpiCard("営業デビュー", doneAll + "名", "キャリア面談まで完了", "#fbbf24", () => openRoster(5, "営業デビュー名簿"))}
            </div>

            <div style={{ fontSize: 13, fontWeight: 800, color: "#c4b5fd", marginBottom: 12, letterSpacing: 1 }}>ステップ別 到達状況</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 28 }}>
                {STEPS.map((st) => {
                    const cnt = st.no <= 5 ? (doneByStep[st.no] || 0) : (doneByStep[5] || 0);
                    const rate = totalInterns > 0 ? Math.round((cnt / totalInterns) * 100) : 0;
                    return (
                        <div key={st.no} onClick={() => openRoster(st.no <= 5 ? st.no : 5, (st.no <= 5 ? "STEP" + st.no + " " : "GOAL ") + st.title + " 到達者")} style={{ flex: "1 1 140px", minWidth: 130, padding: "16px 14px", borderRadius: 20, textAlign: "center", cursor: "pointer", background: "linear-gradient(160deg, rgba(30,27,58,.7), rgba(16,14,32,.7))", border: "1px solid rgba(139,92,246,.2)" }}>
                            <div style={{ fontSize: 30, marginBottom: 6 }}>{st.icon}</div>
                            <div style={{ fontSize: 11, fontWeight: 800, color: "#a78bfa" }}>{st.no <= 5 ? "STEP " + st.no : "GOAL"}</div>
                            <div style={{ fontSize: 11.5, color: "#c2b8ee", margin: "2px 0 8px", lineHeight: 1.3, minHeight: 30 }}>{st.title}</div>
                            <div style={{ fontSize: 22, fontWeight: 900, color: "#f9fafb" }}>{cnt}<span style={{ fontSize: 12, color: "#8b8fa8", fontWeight: 700 }}>名</span></div>
                            <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,.08)", marginTop: 8, overflow: "hidden" }}>
                                <div style={{ width: rate + "%", height: "100%", background: "linear-gradient(90deg, #a78bfa, #7c5cf0)" }} />
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* フィルター */}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
                {chip("すべて", "all")}
                {chip("⏳ 承認待ち", "pending")}
                {chip("✔ 承認済み", "approved")}
                {chip("STEP1", 1)}
                {chip("STEP2", 2)}
                {chip("STEP3", 3)}
                {chip("STEP4", 4)}
                {chip("STEP5", 5)}
            </div>

            {/* 活動フィード：承認待ち優先 */}
            {filteredPending.length > 0 && (
                <div style={{ marginBottom: 24 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: "#fbbf24", marginBottom: 12 }}>🟡 承認待ち（{filteredPending.length}）</div>
                    {filteredPending.map(feedCard)}
                </div>
            )}
            {filteredPending.length === 0 && filter !== "approved" && (
                <div style={{ padding: "18px 20px", borderRadius: 16, background: "rgba(52,211,153,.06)", border: "1px solid rgba(52,211,153,.2)", color: "#34d399", fontSize: 13, fontWeight: 700, marginBottom: 24 }}>✔ 承認待ちはありません</div>
            )}

            {/* 承認済み（折りたたみ） */}
            <div>
                <button onClick={() => setShowApproved(!showApproved)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 16px", borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", cursor: "pointer", background: "rgba(255,255,255,.03)", color: "#8b8fa8", fontSize: 13, fontWeight: 800, marginBottom: 14 }}>
                    <span style={{ color: "#34d399" }}>✔ 承認済み</span>
                    <span>{showApproved ? "▲" : "▼"} {filteredApproved.length}件</span>
                </button>
                {showApproved && (filteredApproved.length === 0 ? <div style={{ fontSize: 13, color: "#6b7280" }}>まだありません</div> : filteredApproved.map(feedCard))}
            </div>

            {/* 差し戻し済み（折りたたみ）：本人が出し直すと承認待ちに戻る */}
            {filteredRejected.length > 0 && (
                <div style={{ marginTop: 12 }}>
                    <button onClick={() => setShowRejected(!showRejected)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 16px", borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", cursor: "pointer", background: "rgba(255,255,255,.03)", color: "#c2b8ee", fontSize: 13, fontWeight: 800, marginBottom: 12 }}>
                        <span style={{ color: "#f87171" }}>↩ 差し戻し済み</span>
                        <span>{showRejected ? "▲" : "▼"} {filteredRejected.length}件</span>
                    </button>
                    {showRejected && filteredRejected.map(feedCard)}
                </div>
            )}

            {/* 名簿モーダル */}
            {roster && (
                <div onClick={() => setRoster(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.75)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
                    <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 440, maxHeight: "80vh", overflowY: "auto", borderRadius: 24, padding: 26, background: "linear-gradient(160deg, rgba(30,27,58,.97), rgba(14,12,28,.97))", border: "1px solid rgba(167,139,250,.35)", boxShadow: "0 12px 48px rgba(139,92,246,.3)" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                            <div style={{ fontSize: 16, fontWeight: 900, color: "#f9fafb" }}>📜 {roster.title}（{roster.people.length}名）</div>
                            <button onClick={() => setRoster(null)} style={{ background: "none", border: "none", color: "#8b8fa8", fontSize: 22, cursor: "pointer", lineHeight: 1 }}>×</button>
                        </div>
                        {roster.people.length === 0 ? (
                            <div style={{ fontSize: 13, color: "#6b7280", padding: "20px 0", textAlign: "center" }}>まだいません</div>
                        ) : (
                            roster.people.map((p, i) => (
                                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 14, background: "rgba(255,255,255,.03)", border: "1px solid rgba(139,92,246,.12)", marginBottom: 8 }}>
                                    <div style={{ width: 34, height: 34, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, background: "rgba(167,139,250,.15)", border: "1px solid rgba(167,139,250,.3)", flexShrink: 0 }}>👤</div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: 14, fontWeight: 800, color: "#f9fafb" }}>{p.name}</div>
                                        {p.date && <div style={{ fontSize: 11, color: "#8b8fa8", marginTop: 1 }}>📅 {p.date} 承認</div>}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
