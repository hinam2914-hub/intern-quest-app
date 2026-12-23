"use client";
// 年間活動記録。自分の1年の記録（学習・テスト・チャレンジ・メンツナ・入社報告・月次KPIの実績・人事クエスト）を、月ごとの件数で見返す画面。
// ・今ある記録を読んで数えるだけ。ここでは何も書きこまない。ポイントも付けない。新しい表も作らない。
// ・出すのは自分の記録だけ（ほかの人の数字は出さない。月次KPIは本人と管理者だけが見る決まり）。
// ・読めなかった項目は「—」と出す（0件と区別する）。背景・題字・ナビは、ホームや年間大会スケジュールと同じ今ある素材。
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

type RowDef = { key: string; label: string; unit: string; note?: string };
type Counts = Record<string, (number | null)[] | null>;   // 項目ごとに12か月ぶん。null＝読めなかった

const jst = (ts: string) => new Date(new Date(ts).getTime() + 9 * 3600 * 1000);
function kpiName(code: string, position: string): string | null {
    if (code === "IP") return "解除数";
    if (code === "HR") return "面談数";
    if ((code === "CB" || code === "SP") && position === "appointer") return "商談数";
    if ((code === "CB" || code === "SP") && position === "closer") return "受注数";
    // 役割が入っていない人：CBは商談、SPは受注（または実施）を営業の実績として数える
    if (code === "CB") return "商談数";
    if (code === "SP") return "受注・実施数";
    return null;
}

export default function YearlyPage() {
    const router = useRouter();
    const now = useMemo(() => new Date(Date.now() + 9 * 3600 * 1000), []);
    const curY = now.getUTCFullYear(), curM = now.getUTCMonth() + 1;
    const [year, setYear] = useState(curY);
    const [uid, setUid] = useState("");
    const [counts, setCounts] = useState<Counts | null>(null);
    const [kpiLabel, setKpiLabel] = useState<string | null>(null);
    const [goal, setGoal] = useState<{ life: number; learn: number; test: number; want: string; result: string } | null>(null);   // 年間目標で自分が書いた数（あれば、実績とならべて出す）
    useEffect(() => { if (!uid) return; setGoal(null); supabase.from("hr_goal_posts").select("plan").eq("year", year).eq("user_id", uid).maybeSingle().then(({ data }) => { const p = (data as any)?.plan; if (p) setGoal({ life: Number(p.life) || 0, learn: Number(p.learn) || 0, test: Number(p.test) || 0, want: String(p.want || ""), result: String(p.result || "") }); }); }, [uid, year]);

    useEffect(() => { supabase.auth.getUser().then(({ data: { user } }) => { if (!user) router.push("/login"); else setUid(user.id); }); }, [router]);

    useEffect(() => { if (!uid) return; let dead = false; setCounts(null); (async () => {
        // その年の1/1 0:00〜翌年1/1 0:00（日本時間）
        const from = new Date(Date.UTC(year, 0, 1) - 9 * 3600 * 1000).toISOString(), to = new Date(Date.UTC(year + 1, 0, 1) - 9 * 3600 * 1000).toISOString();
        const inYear = (ts: string | null | undefined) => !!ts && ts >= from && ts < to;
        const blank = () => Array.from({ length: 12 }, () => 0) as number[];
        const add = (arr: number[], ts: string, n = 1) => { arr[jst(ts).getUTCMonth()] += n; };
        const [lc, ta, cs, rp, pf, dp, kp, hi] = await Promise.all([
            supabase.from("content_completions").select("status, created_at").eq("user_id", uid).gte("created_at", from).lt("created_at", to),
            supabase.from("test_attempts").select("test_key, created_at").eq("user_id", uid).eq("passed", true).order("created_at", { ascending: true }),
            supabase.from("challenge_submissions").select("created_at, approved_at").eq("user_id", uid).eq("status", "approved"),
            supabase.from("recruit_progress").select("action_type, count, note, created_at, approved_at").eq("user_id", uid).eq("status", "approved").in("action_type", ["mentsuna", "hire"]),
            supabase.from("profiles").select("department_id, position").eq("id", uid).maybeSingle(),
            supabase.from("departments").select("id, code"),
            supabase.from("monthly_kpi").select("department_id, year_month, result").eq("user_id", uid).gte("year_month", `${year}-01`).lte("year_month", `${year}-12`),
            supabase.from("hr_quest_items").select("id, month").eq("year", year),
        ]);
        const c: Counts = {};
        // 学習：承認ずみ（差し戻し・確認待ちは数えない）
        if (lc.error) c.learn = null; else { const a = blank(); (lc.data ?? []).forEach((r: any) => { if (r.status !== "rejected" && r.status !== "pending") add(a, r.created_at); }); c.learn = a; }
        // テスト：同じテストは、はじめて合格した月に1回だけ数える
        if (ta.error) c.test = null; else { const a = blank(); const seen = new Set<string>(); (ta.data ?? []).forEach((r: any) => { if (seen.has(r.test_key)) return; seen.add(r.test_key); if (inYear(r.created_at)) add(a, r.created_at); }); c.test = a; }
        if (cs.error) c.challenge = null; else { const a = blank(); (cs.data ?? []).forEach((r: any) => { const t = r.approved_at || r.created_at; if (inYear(t)) add(a, t); }); c.challenge = a; }
        if (rp.error) { c.mentsuna = null; c.referral = null; c.hire = null; } else {
            const m = blank(), rf = blank(), h = blank();
            (rp.data ?? []).forEach((r: any) => { const t = r.approved_at || r.created_at; if (!inYear(t)) return; const n = Math.max(1, Number(r.count) || 1);
                if (r.action_type === "hire") add(h, t, n); else if (String(r.note || "").startsWith("リファラル")) add(rf, t, n); else add(m, t, n); });
            c.mentsuna = m; c.referral = rf; c.hire = h;
        }
        // 月次KPIの実績（自分の事業部のもの）。KPIの名前が決まっている人にだけ出す
        const dept = (dp.data ?? []).find((d: any) => d.id === (pf.data as any)?.department_id) as any;
        const kn = dept ? kpiName(dept.code, (pf.data as any)?.position || "") : null;
        if (kn && !kp.error) { const a: (number | null)[] = Array.from({ length: 12 }, () => null); (kp.data ?? []).forEach((r: any) => { if (r.department_id === dept.id && r.result != null) a[Number(String(r.year_month).slice(5, 7)) - 1] = Number(r.result); }); c.kpi = a; }
        // 人事クエスト：達成の印がついた数（表がまだ無いときは出さない）
        if (!hi.error && (hi.data ?? []).length > 0) {
            const items = hi.data as any[]; const mk = await supabase.from("hr_quest_marks").select("item_id").eq("user_id", uid).eq("done", true).in("item_id", items.map((i) => i.id));
            if (!mk.error) { const a = blank(); const mo: Record<string, number> = {}; items.forEach((i) => { mo[i.id] = i.month; }); (mk.data ?? []).forEach((k: any) => { if (mo[k.item_id]) a[mo[k.item_id] - 1] += 1; }); c.hrq = a; }
        }
        if (!dead) { setKpiLabel(kn); setCounts(c); }
    })(); return () => { dead = true; }; }, [uid, year]);

    const rows: RowDef[] = [
        { key: "learn", label: "学習完了", unit: "本" },
        { key: "test", label: "テスト合格", unit: "個", note: "同じテストは、はじめて合格した月に1回" },
        { key: "challenge", label: "チャレンジ達成", unit: "件" },
        { key: "mentsuna", label: "メンツナ", unit: "件", note: "アプリのHRキャンペーンで報告して、承認されたぶんだけ" },
        { key: "referral", label: "リファラル", unit: "件", note: "メンツナ報告で「リファラル」を選んで、承認されたぶんだけ" },
        { key: "hire", label: "入社報告", unit: "件", note: "アプリのHRキャンペーンで報告して、承認されたぶんだけ" },
        ...(counts && "kpi" in counts && kpiLabel ? [{ key: "kpi", label: kpiLabel, unit: "件", note: "営業の実績。月次KPIに入れた数字" }] : []),
        ...(counts && "hrq" in counts ? [{ key: "hrq", label: "人事クエスト", unit: "件", note: "達成の印がついたもの" }] : []),
    ];
    const sumOf = (k: string) => { const a = counts?.[k]; return a ? a.reduce<number>((n, v) => n + (v ?? 0), 0) : null; };
    const lastM = year < curY ? 12 : year === curY ? curM : 0;
    const cell = (k: string, i: number) => { const a = counts?.[k]; if (!a) return "—"; if (i + 1 > lastM) return ""; const v = a[i]; return v == null ? "—" : v === 0 ? "0" : String(v); };

    return (
        <main className="yr-root">
            <style>{CSS}</style>
            <div className="yr-col">
                <button className="yr-back" onClick={() => router.push("/menu")}>← メニュー</button>
                <header className="yr-title"><img src="/home/title_plate.webp" alt="" /><div><small>INTERN QUEST {year}</small><h1>年間活動記録</h1></div></header>
                <p className="yr-lead">この1年に自分がやったことを、月ごとに見返せます。見えるのは自分だけです。</p>
                <div className="yr-years">{[curY - 1, curY].map((y) => <button key={y} className={y === year ? "on" : ""} onClick={() => setYear(y)}>{y}年</button>)}</div>

                {!counts && <div className="yr-panel"><p className="yr-empty">読みこみ中…</p></div>}

                {counts && <>
                    <section className="yr-sum">
                        {rows.map((r) => { const s = sumOf(r.key); return (
                            <div key={r.key}><span>{r.label}</span><b>{s == null ? "—" : s}<small>{s == null ? "" : r.unit}</small></b></div>
                        ); })}
                    </section>

                    {goal && <section className="yr-goal">
                        <h2>{year}年の目標と、いまの数</h2>
                        {([["learn", "学習コンテンツ", "本", goal.learn], ["test", "テスト合格", "個", goal.test], ["challenge", "ライフチャレンジ", "個", goal.life]] as const).map(([k, l, u, g]) => { const v = sumOf(k) ?? 0; return g > 0 && (
                            <div key={k} className="row"><span>{l}</span><i><em style={{ width: `${Math.min(100, (v / g) * 100)}%` }} /></i><b>{v} / {g}{u}</b></div>
                        ); })}
                        {goal.want && <p><span>年末になっていたい状態</span>{goal.want}</p>}
                        {goal.result && <p><span>具体的な達成目標</span>{goal.result}</p>}
                        <button onClick={() => router.push("/goals")}>年間目標を見る →</button>
                    </section>}

                    <p className="yr-warn"><b>メンツナ・リファラル・入社報告について</b>ここに出るのは、アプリの「メンツナ報告（HRキャンペーン）」で報告して、承認されたぶんだけです。ランキングのメンツナ数（管理者が進捗表から入れている数字）とは別なので、アプリで報告していないぶんは0件のままになります。<button onClick={() => router.push("/recruit")}>メンツナ報告へ →</button></p>

                    <section className="yr-panel">
                        <h2>月ごとの記録</h2>
                        <div className="yr-scroll">
                            <table>
                                <thead><tr><th className="m">月</th>{rows.map((r) => <th key={r.key}>{r.label}</th>)}</tr></thead>
                                <tbody>
                                    {Array.from({ length: 12 }, (_, i) => (
                                        <tr key={i} className={year === curY && i + 1 === curM ? "now" : i + 1 > lastM ? "fut" : ""}>
                                            <th className="m">{i + 1}月</th>
                                            {rows.map((r) => { const t = cell(r.key, i); return <td key={r.key} className={t === "0" ? "z" : ""}>{t}</td>; })}
                                        </tr>
                                    ))}
                                    <tr className="tot"><th className="m">合計</th>{rows.map((r) => { const s = sumOf(r.key); return <td key={r.key}>{s == null ? "—" : s}</td>; })}</tr>
                                </tbody>
                            </table>
                        </div>
                        <ul className="yr-notes">
                            {rows.filter((r) => r.note).map((r) => <li key={r.key}><b>{r.label}</b>{r.note}</li>)}
                            <li><b>—</b>記録を読めなかった、または入力がない月</li>
                        </ul>
                    </section>
                </>}
            </div>

            <div className="yr-nav">
                <div className="band" />
                {[{ key: "home", label: "ホーム", href: "/home" }, { key: "ranking", label: "ランキング", href: "/ranking" }, { key: "house", label: "おうち", href: "/mypage" }, { key: "menu", label: "メニュー", href: "/menu" }].map((t) => (
                    <button key={t.href} onClick={() => router.push(t.href)}>
                        {t.key === "home" && <img src="/home/nav_home_active.webp" alt="" style={{ height: 46, marginBottom: -2, filter: "drop-shadow(0 3px 5px rgba(30,40,90,.4))" }} />}
                        {t.key === "ranking" && <img src="/home/nav_trophy.webp" alt="" style={{ height: 34 }} />}
                        {t.key === "house" && <img src="/home/nav_house.webp" alt="" style={{ height: 30 }} />}
                        {t.key === "menu" && <div style={{ fontSize: 20, lineHeight: "30px" }}>☰</div>}
                        <div className="lbl">{t.label}</div>
                    </button>
                ))}
            </div>
        </main>
    );
}

const CSS = `
.yr-root{position:relative;min-height:100vh;background:#eaf2fd;padding:0 0 120px;color:#19356A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.yr-root::before{content:"";position:fixed;inset:0;background:url(/home/bg_mobile.webp) center top/cover no-repeat;z-index:0;pointer-events:none}
@media(min-width:900px){.yr-root::before{background-image:url(/home/bg_pc.webp)}}
.yr-root button{font-family:inherit}
.yr-col{position:relative;z-index:1;max-width:900px;margin:0 auto;padding:12px 12px 0;display:grid;gap:12px;box-sizing:border-box}
.yr-back{justify-self:start;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;border-radius:999px;padding:6px 14px;cursor:pointer;font-size:13px}
.yr-title{position:relative;width:min(100%,460px);margin:-2px auto 0;aspect-ratio:1200/321}
.yr-title img{position:absolute;inset:0;width:100%;height:100%}
.yr-title div{position:absolute;inset:27% 12% 14%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 2px 3px rgba(8,22,66,.6)}
.yr-title small{font-size:clamp(7.5px,2vw,10px);font-weight:800;letter-spacing:.2em;line-height:1.1}
.yr-title h1{margin:0;font-size:clamp(17px,5.2vw,25px);font-weight:900;letter-spacing:.06em;line-height:1.2;white-space:nowrap}
.yr-lead{margin:-4px auto 0;background:rgba(255,252,242,.94);border:1.5px solid #ead9a8;border-radius:16px;padding:6px 16px;font-size:12.5px;font-weight:800;color:#44506e;line-height:1.6;text-align:center}
.yr-years{display:flex;gap:8px;justify-content:center}
.yr-years button{min-height:40px;padding:6px 20px;border-radius:999px;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;font-size:14px;cursor:pointer}
.yr-years button.on{background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff}
.yr-sum{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
@media(min-width:620px){.yr-sum{grid-template-columns:repeat(4,1fr)}}
.yr-sum div{background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:16px;padding:10px 8px;display:grid;gap:2px;text-align:center;box-shadow:0 3px 0 rgba(160,125,45,.2),0 6px 14px rgba(30,60,130,.12)}
.yr-sum span{font-size:12px;font-weight:900;color:#8a6207}
.yr-sum b{font-size:28px;font-weight:900;color:#2455B8;line-height:1.1}
.yr-sum small{font-size:12px;margin-left:2px;color:#44506e}
.yr-goal{background:#f8fbff;border:2.5px solid #9db7e8;border-radius:18px;padding:12px 14px;display:grid;gap:8px}
.yr-goal h2{margin:0;font-size:13.5px;font-weight:900;color:#17397d}
.yr-goal .row{display:flex;align-items:center;gap:10px}
.yr-goal .row span{width:116px;flex-shrink:0;font-size:12.5px;font-weight:900;color:#19356A}
.yr-goal .row i{flex:1;height:10px;border-radius:5px;background:#dfe8f8;overflow:hidden}
.yr-goal .row em{display:block;height:100%;background:linear-gradient(90deg,#4285E8,#2455B8)}
.yr-goal .row b{width:84px;flex-shrink:0;text-align:right;font-size:13px;font-weight:900;color:#2455B8}
.yr-goal p{margin:0;font-size:13px;font-weight:800;color:#19356A;line-height:1.6;overflow-wrap:anywhere}
.yr-goal p span{display:block;font-size:11px;font-weight:900;color:#8a6207}
.yr-goal button{justify-self:start;border:none;background:none;color:#2455B8;font-weight:900;font-size:12.5px;cursor:pointer;padding:0;text-decoration:underline;font-family:inherit}
.yr-warn{margin:0;background:#fff6d8;border:2px solid #D4A63C;border-radius:16px;padding:10px 14px;font-size:12.5px;font-weight:700;color:#5a4a1a;line-height:1.7}
.yr-warn b{display:block;font-weight:900;color:#6e4a00;margin-bottom:2px}
.yr-warn button{display:inline-block;margin-left:6px;border:none;background:none;color:#2455B8;font-weight:900;font-size:12.5px;cursor:pointer;padding:0;text-decoration:underline}
.yr-panel{background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:20px;padding:14px;box-shadow:0 4px 0 rgba(160,125,45,.2),0 10px 22px rgba(30,60,130,.14);min-width:0}
.yr-panel h2{margin:0 0 10px;font-size:14px;font-weight:900;color:#fff;background:linear-gradient(180deg,#3b70d4,#1d3f96);border:1.5px solid #e2bf63;border-radius:10px;padding:5px 12px}
.yr-empty{margin:0;padding:12px;border-radius:12px;background:#f1f4fa;color:#66728e;font-size:13px;font-weight:800;text-align:center}
.yr-scroll{overflow-x:auto;border:2px solid #d9dfeb;border-radius:12px;background:#fff;-webkit-overflow-scrolling:touch}
.yr-scroll table{border-collapse:collapse;width:100%;min-width:560px}
.yr-scroll th,.yr-scroll td{padding:8px 6px;text-align:center;font-size:13px;border-bottom:1px solid #e8edf6;white-space:nowrap}
.yr-scroll thead th{font-size:11.5px;font-weight:900;color:#17397d;background:#eef4ff;border-bottom:2px solid #b9cdf6}
.yr-scroll th.m{position:sticky;left:0;background:#f8fafe;font-weight:900;color:#2455B8;min-width:44px;z-index:1}
.yr-scroll thead th.m{background:#eef4ff}
.yr-scroll td{font-weight:900;color:#19356A;font-size:15px}
.yr-scroll td.z{color:#b5bdcc;font-weight:700}
.yr-scroll tr.now th.m,.yr-scroll tr.now td{background:#fff6d8}
.yr-scroll tr.fut th.m{color:#b5bdcc}
.yr-scroll tr.tot th,.yr-scroll tr.tot td{background:#eef4ff;border-top:2px solid #b9cdf6;border-bottom:none;color:#2455B8;font-size:16px}
.yr-notes{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:3px;font-size:11.5px;font-weight:700;color:#66728e;line-height:1.6}
.yr-notes b{display:inline-block;margin-right:8px;color:#44506e;font-weight:900}
.yr-nav{position:fixed;left:0;bottom:0;width:100%;max-width:100vw;box-sizing:border-box;z-index:50;display:flex;height:calc(86px + env(safe-area-inset-bottom));padding:0 10px calc(10px + env(safe-area-inset-bottom));overflow:hidden}
.yr-nav .band{position:absolute;inset:6px 8px calc(8px + env(safe-area-inset-bottom));background:url(/home/nav_bar.webp);background-size:100% 100%;pointer-events:none}
.yr-nav button{position:relative;z-index:1;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;padding-bottom:calc(17px + env(safe-area-inset-bottom));background:transparent;border:none;cursor:pointer;color:#fff;text-shadow:0 1px 2px rgba(70,40,10,.7);-webkit-tap-highlight-color:transparent}
.yr-nav .lbl{font-size:10.5px;font-weight:800}
`;
