"use client";
// 思考力・計画力トレーニングの認定（実践者へのランクアップ）。
// ・本人が申請した時点で、条件（教材・実践3回＋ふり返り）はサーバー側で確認ずみ。ここでは中身を読んで、認定するか決める。
// ・認定・差し戻しとポイントの付与は、サーバー側の関数 growth_decide が行う（管理者だけが実行できる）。
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { GROWTH_NAME, GROWTH_SKILLS } from "../lib/growthSkills";

type Claim = { id: string; user_id: string; skill_key: string; status: string; comment: string | null; created_at: string; name: string; tries: any[] };
const RESULT_LABEL: Record<string, string> = { better: "うまくいった", same: "変わらなかった", worse: "うまくいかなかった" };

export default function GrowthClaimPanel({ onChanged }: { onChanged?: () => void }) {
    const [rows, setRows] = useState<Claim[] | null>(null);
    const [ready, setReady] = useState(true);
    const [comment, setComment] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState<string | null>(null);
    const [err, setErr] = useState("");
    const [showDone, setShowDone] = useState(false);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from("growth_rank_claims").select("id, user_id, skill_key, status, comment, created_at").order("created_at", { ascending: false }).limit(300);
        if (error) { setReady(false); setRows([]); return; }
        const list = data ?? [];
        const uids = [...new Set(list.map((r: any) => r.user_id))];
        const [pr, ex, tr] = await Promise.all([
            uids.length ? supabase.from("profiles").select("id, name").in("id", uids) : Promise.resolve({ data: [] as any[] }),
            uids.length ? supabase.from("experiments").select("id, user_id, plan, target_date, result, reflection, reviewed_at, skill_key").in("user_id", uids).not("skill_key", "is", null).order("target_date", { ascending: false }) : Promise.resolve({ data: [] as any[] }),
            uids.length ? supabase.from("growth_tries").select("id, user_id, skill_key, plan, created_at, result, reflection, done_at").in("user_id", uids).not("done_at", "is", null).order("created_at", { ascending: false }) : Promise.resolve({ data: [] as any[] }),
        ]);
        // トレーニングの画面で書いた記録も、日報の実験と同じ形にそろえて並べる
        const all = [...(ex.data ?? []), ...((tr as any).data ?? []).map((t: any) => ({ ...t, target_date: new Date(new Date(t.created_at).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10), reviewed_at: t.done_at }))];
        const nm: Record<string, string> = {}; (pr.data ?? []).forEach((p: any) => { nm[p.id] = p.name; });
        setRows(list.map((r: any) => ({ ...r, name: nm[r.user_id] ?? "（名前なし）", tries: all.filter((e: any) => e.user_id === r.user_id && e.skill_key === r.skill_key && e.reviewed_at) })));
    }, []);
    useEffect(() => { load(); }, [load]);

    const decide = async (c: Claim, ok: boolean) => {
        if (busy) return;
        if (!ok && !(comment[c.id] ?? "").trim()) { setErr("差し戻すときは、本人に伝えるコメントを書いてください。"); return; }
        setBusy(c.id); setErr("");
        const { error } = await supabase.rpc("growth_decide", { p_id: c.id, p_ok: ok, p_comment: (comment[c.id] ?? "").trim() || null });
        setBusy(null);
        if (error) { setErr("処理できませんでした：" + error.message + "（管理者として登録されていない可能性があります）"); return; }
        await load(); onChanged?.();
    };

    if (!ready || !rows) return null;
    const pending = rows.filter((r) => r.status === "pending");
    const done = rows.filter((r) => r.status !== "pending");
    if (rows.length === 0) return null;
    const card: React.CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 16, marginBottom: 12, color: "#0f172a" };
    return (
        <div style={{ marginBottom: 26 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "#0f172a" }}>🧠 トレーニングの認定（実践者）</h3>
                <span style={{ fontSize: 12, fontWeight: 800, padding: "2px 10px", borderRadius: 999, background: pending.length ? "#fef3c7" : "#f1f5f9", color: pending.length ? "#b45309" : "#64748b" }}>確認待ち {pending.length}件</span>
            </div>
            <div style={{ fontSize: 12.5, color: "#64748b", lineHeight: 1.7, marginBottom: 10 }}>教材と、実践3回（結果とふり返り）がそろった人の申請です。実践の中身を読んで、このスキルを使えているかを見てください。承認すると10ptが入ります。</div>
            {err && <div style={{ ...card, borderColor: "#fecaca", background: "#fef2f2", color: "#991b1b", fontSize: 13 }}>{err}</div>}
            {pending.length === 0 && <div style={{ ...card, color: "#64748b", fontSize: 13 }}>確認待ちの申請はありません。</div>}
            {pending.map((c) => { const sk = GROWTH_SKILLS.find((s) => s.key === c.skill_key); return (
                <div key={c.id} style={card}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                        <div style={{ fontSize: 15, fontWeight: 800 }}>{c.name}<span style={{ marginLeft: 10, color: "#1454B8", fontSize: 13 }}>{GROWTH_NAME[c.skill_key] ?? c.skill_key}</span></div>
                        <div style={{ fontSize: 12, color: "#64748b" }}>{new Date(c.created_at).toLocaleDateString("ja-JP")} 申請</div>
                    </div>
                    {sk && <div style={{ fontSize: 12.5, color: "#475569", margin: "6px 0 10px", lineHeight: 1.7 }}>見るポイント：{sk.reflectHint}</div>}
                    <div style={{ display: "grid", gap: 8, maxHeight: 340, overflow: "auto" }}>
                        {c.tries.map((t: any) => (
                            <div key={t.id} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 12px" }}>
                                <div style={{ fontSize: 12, color: "#64748b" }}>{t.target_date}　{RESULT_LABEL[t.result] ?? ""}</div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 3, whiteSpace: "pre-wrap" }}>{t.plan}</div>
                                <div style={{ fontSize: 13, color: "#334155", marginTop: 4, whiteSpace: "pre-wrap", lineHeight: 1.7 }}>ふり返り：{t.reflection || "（なし）"}</div>
                            </div>
                        ))}
                    </div>
                    <textarea value={comment[c.id] ?? ""} onChange={(e) => setComment((m) => ({ ...m, [c.id]: e.target.value }))} placeholder="コメント（差し戻すときは必須。本人に届きます）" rows={2} style={{ width: "100%", boxSizing: "border-box", marginTop: 10, padding: "9px 11px", borderRadius: 10, border: "1px solid #cbd5e1", background: "#fff", color: "#0f172a", fontSize: 13, fontFamily: "inherit" }} />
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                        <button disabled={busy === c.id} onClick={() => decide(c, true)} style={{ flex: 1, padding: "10px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#22c55e,#16a34a)", color: "#fff", fontWeight: 800, cursor: "pointer" }}>✓ 実践者に認定（+10pt）</button>
                        <button disabled={busy === c.id} onClick={() => decide(c, false)} style={{ flex: 1, padding: "10px", borderRadius: 10, border: "1px solid #fca5a5", background: "#fff", color: "#b91c1c", fontWeight: 800, cursor: "pointer" }}>↩ 差し戻す</button>
                    </div>
                </div>
            ); })}
            {done.length > 0 && <button onClick={() => setShowDone((v) => !v)} style={{ border: "none", background: "none", color: "#1454B8", fontSize: 12.5, fontWeight: 800, cursor: "pointer", padding: 0 }}>{showDone ? "これまでの結果を閉じる" : `これまでの結果を見る（${done.length}件）`}</button>}
            {showDone && <div style={{ marginTop: 8, display: "grid", gap: 6 }}>{done.map((c) => (
                <div key={c.id} style={{ fontSize: 13, color: "#334155", padding: "7px 10px", background: "#f8fafc", borderRadius: 8 }}>{c.name}　{GROWTH_NAME[c.skill_key] ?? c.skill_key}　<b style={{ color: c.status === "approved" ? "#15803d" : "#b91c1c" }}>{c.status === "approved" ? "認定" : "差し戻し"}</b>{c.comment ? `　${c.comment}` : ""}</div>
            ))}</div>}
        </div>
    );
}
