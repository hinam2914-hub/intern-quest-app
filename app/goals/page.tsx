"use client";
// 年間目標（1月の人事クエスト）。あらかじめ用意した質問に答える形（力を入れること・具体的にやりたいこと・理由・受けたいテスト・数の目標・達成する成果・意気込み）で目標を書き、名前を出さずに掲示して、全員で投票する画面。
// ・書く・一覧・投票は、サーバー側の関数（hr_goal_save2 / hr_goal_list2 / hr_goal_vote）だけを通す。期間・1人1票・自分には入れられない、はサーバー側で確認する。
// ・ほかの人には「だれの目標か」「何票入ったか」は見えない。結果（名前と票数）は管理者だけが見られる（hr_goal_result2）。
// ・期間は管理者がこの画面で切りかえる。ポイントは付けない。表：hr_quest_all_20261215.sql ＋ hr_goal_plan_20261223.sql。
// ・背景・題字・ナビは、ホームや年間大会スケジュールと同じ今ある素材。
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { TESTS } from "../tests/meta";

type Phase = "ready" | "write" | "vote" | "closed";
/** 目標の中身。focus＝いちばん力を入れること（選ぶ）、want＝具体的にやりたいこと、why＝その理由、learn／test／life＝学習コンテンツ・テスト合格・ライフチャレンジの数、tests＝受けたいテスト、result＝具体的な達成目標、cheer＝意気込み */
type Plan = { focus: string; want: string; why: string; tests: string[]; life: number; learn: number; test: number; result: string; cheer: string };
type Post = { id: string; plan: Partial<Plan>; mine: boolean; voted: boolean };
type Result = { name: string | null; plan: Partial<Plan>; votes: number };
const EMPTY: Plan = { focus: "", want: "", why: "", tests: [], life: 0, learn: 0, test: 0, result: "", cheer: "" };
const TEST_NAMES = TESTS.map((t) => t.label);
/** いちばん力を入れること（1つ選ぶ）と、選んだときに出す書き方の例。抽象的にならないよう、例は数字や場面が入ったものにする */
const FOCUS: { key: string; want: string; why: string; result: string }[] = [
    { key: "営業の成果", want: "毎月の目標を落とさずに達成する", why: "安定して結果を出せる人になりたいから", result: "3か月連続で、月の目標を達成する" },
    { key: "採用・リファラル", want: "友人を紹介して、仲間を増やす", why: "一緒に働く人を自分で選びたいから", result: "リファラルで2人、入社まで決める" },
    { key: "学び・スキル", want: "結論から話せるようになる", why: "商談や面接で、話が長いと言われるから", result: "学習コースを2つ修了し、テストに3つ合格する" },
    { key: "就活の準備", want: "自分の経験を、数字で話せるようにする", why: "面接で成果を具体的に伝えたいから", result: "ESを完成させて、面談を月1回受ける" },
    { key: "チームをまとめる", want: "後輩に教えられるようになる", why: "自分だけできても、チームの数字は伸びないから", result: "後輩2人が初獲得するまで、週1回ロープレをする" },
    { key: "生活・習慣", want: "朝の時間を使えるようになる", why: "夜に予定がずれて、やることが終わらないから", result: "平日は8時までに作業を始める日を、月15日つくる" },
];
/** 数の目標の、えらぶだけの候補 */
const PRESET: Record<"learn" | "test" | "life", { n: number; l: string }[]> = {
    learn: [{ n: 12, l: "月1本" }, { n: 24, l: "月2本" }, { n: 36, l: "月3本" }, { n: 60, l: "月5本" }],
    test: [{ n: 2, l: "半年に1つ" }, { n: 4, l: "3か月に1つ" }, { n: 6, l: "2か月に1つ" }],
    life: [{ n: 4, l: "3か月に1個" }, { n: 6, l: "2か月に1個" }, { n: 12, l: "月1個" }],
};
/** 「〜をやりたいと思うので、〜のテストを受けたいと思います」の一文 */
const sentence = (p: Partial<Plan>) => {
    const w = (p.want || "").trim().replace(/[。.]+$/, ""); if (!w) return "";
    const t = (p.tests || []).filter(Boolean);
    return t.length ? `私は「${w}」をやりたいと思うので、${t.map((x) => `「${x}」`).join("・")}のテストを受けたいと思います。` : `私は「${w}」をやりたいと思います。`;
};
function PlanView({ p }: { p: Partial<Plan> }) {
    const s = sentence(p);
    return (<>
        {s && <div><span>やりたいこと{p.focus ? `（${p.focus}）` : ""}</span><p>{s}</p></div>}
        {p.why && <div><span>その理由</span><p>{p.why}</p></div>}
        {(p.life != null || p.learn != null || p.test != null) && <div><span>今年やる数</span><p className="num"><i>学習コンテンツ <b>{p.learn ?? 0}</b>本</i><i>テスト合格 <b>{p.test ?? 0}</b>個</i><i>ライフチャレンジ <b>{p.life ?? 0}</b>個</i></p></div>}
        {p.result && <div><span>今年のゴール</span><p>{p.result}</p></div>}
        {p.cheer && <div><span>意気込み</span><p>{p.cheer}</p></div>}
    </>);
}

/** その年の日程（決まっている年だけ）。期間の切りかえは管理者が手でする。ここは案内の表示だけ */
const SCHEDULE: Record<number, { write: string; vote: string; closed: string; note: string; sw: string }> = {
    2027: { write: "1/6〜1/15", vote: "1/16〜1/24", closed: "2/3 発表", note: "最多得票の人は、2/3の全体MTGで表彰・発表します。", sw: "切りかえる日：1/6に「目標を書く期間」、1/16に「投票の期間」、1/25に「終了」" },
};
const PHASES: { key: Phase; label: string }[] = [{ key: "ready", label: "準備中" }, { key: "write", label: "目標を書く期間" }, { key: "vote", label: "投票の期間" }, { key: "closed", label: "終了" }];

export default function GoalsPage() {
    const router = useRouter();
    const year = useMemo(() => { const n = new Date(Date.now() + 9 * 3600 * 1000); return n.getUTCMonth() === 11 ? n.getUTCFullYear() + 1 : n.getUTCFullYear(); }, []);
    const [uid, setUid] = useState("");
    const [isAdmin, setIsAdmin] = useState(false);
    const [phase, setPhase] = useState<Phase | null>(null);
    const [ok, setOk] = useState(true);
    const [plan, setPlan] = useState<Plan>(EMPTY);
    const set = (k: Partial<Plan>) => { setPlan((v) => ({ ...v, ...k })); setMsg(""); };
    const [saved, setSaved] = useState(false);
    const [posts, setPosts] = useState<Post[]>([]);
    const [result, setResult] = useState<Result[] | null>(null);
    const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");

    const load = useCallback(async (me: string) => {
        const [s, mine] = await Promise.all([
            supabase.from("hr_goal_settings").select("phase").eq("year", year).maybeSingle(),
            supabase.from("hr_goal_posts").select("work, private, plan").eq("year", year).eq("user_id", me).maybeSingle(),
        ]);
        if (s.error || mine.error) { setOk(false); setPhase("ready"); return; }
        const ph = ((s.data as any)?.phase ?? "ready") as Phase;
        setPhase(ph);
        if (mine.data) { const d = mine.data as any; setPlan({ ...EMPTY, want: d.work || "", result: d.private || "", ...(d.plan || {}) }); setSaved(true); }
        if (ph === "vote" || ph === "closed") { const l = await supabase.rpc("hr_goal_list2", { p_year: year }); setPosts(((l.data ?? []) as Post[])); } else setPosts([]);
    }, [year]);

    useEffect(() => { (async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { router.push("/login"); return; }
        setUid(user.id);
        setIsAdmin((process.env.NEXT_PUBLIC_ADMIN_EMAILS || "").split(",").map((e) => e.trim()).filter(Boolean).includes(user.email || ""));
        load(user.id);
    })(); }, [router, load]);

    const fx = FOCUS.find((f) => f.key === plan.focus);
    const canSave = !!plan.focus && !!plan.want.trim() && !!plan.why.trim() && !!plan.result.trim() && !!plan.cheer.trim();
    const save = async () => {
        if (busy || !canSave) return; setBusy(true); setErr(""); setMsg("");
        const { error } = await supabase.rpc("hr_goal_save2", { p_year: year, p_plan: { ...plan, want: plan.want.trim(), why: plan.why.trim(), result: plan.result.trim(), cheer: plan.cheer.trim() } });
        setBusy(false);
        if (error) { setErr("保存できませんでした：" + error.message); return; }
        setSaved(true); setMsg("保存しました。書く期間のあいだは、何度でも書き直せます。");
    };
    const vote = async (p: Post) => {
        if (busy || p.mine || phase !== "vote") return; setBusy(true); setErr("");
        const { error } = await supabase.rpc("hr_goal_vote", { p_year: year, p_post: p.id });
        setBusy(false);
        if (error) { setErr("投票できませんでした：" + error.message); return; }
        setPosts((l) => l.map((x) => ({ ...x, voted: x.id === p.id })));
    };
    const changePhase = async (ph: Phase) => {
        if (busy || ph === phase) return;
        if (!window.confirm(`期間を「${PHASES.find((x) => x.key === ph)?.label}」に切りかえます。よろしいですか？`)) return;
        setBusy(true); setErr("");
        const { error } = await supabase.from("hr_goal_settings").upsert({ year, phase: ph, updated_at: new Date().toISOString() }, { onConflict: "year" });
        setBusy(false);
        if (error) { setErr("切りかえできませんでした：" + error.message + "（管理者として登録されていない可能性があります）"); return; }
        setResult(null); await load(uid);
    };
    const showResult = async () => {
        setErr(""); const { data, error } = await supabase.rpc("hr_goal_result2", { p_year: year });
        if (error) { setErr("結果を読めませんでした：" + error.message); return; }
        setResult((data ?? []) as Result[]);
    };
    const myVote = posts.find((p) => p.voted);

    return (
        <main className="gl-root">
            <style>{CSS}</style>
            <div className="gl-col">
                <button className="gl-back" onClick={() => router.push("/hr-quest")}>← 年間人事クエスト</button>
                <header className="gl-title"><img src="/home/title_plate.webp" alt="" /><div><small>INTERN QUEST {year}</small><h1>年間目標</h1></div></header>
                <p className="gl-lead">7つの質問に答えると、今年の目標ができます。名前を出さずに掲示して、全員で投票します。書いた数は、年間活動記録で実績とならべて見られます。</p>

                {phase === null && <div className="gl-panel"><p className="gl-empty">読みこみ中…</p></div>}
                {err && <div className="gl-err">{err}</div>}

                {phase !== null && <div className="gl-steps">{PHASES.slice(1).map((p, i) => <span key={p.key} className={p.key === phase ? "on" : ""}><i>{i + 1}</i>{p.key === "write" ? "目標を書く" : p.key === "vote" ? "投票する" : "結果発表"}{SCHEDULE[year] && <small>{SCHEDULE[year][p.key as "write" | "vote" | "closed"]}</small>}</span>)}</div>}
                {phase !== null && SCHEDULE[year] && <p className="gl-sch">{SCHEDULE[year].note}</p>}

                {phase === "ready" && <div className="gl-panel"><p className="gl-empty">{ok ? "まだ始まっていません。始まったら、ここに出ます。" : "この機能は準備中です。（データの置き場所がまだ作られていません）"}</p></div>}

                {phase === "write" && <section className="gl-panel">
                    <h2>自分の目標を書く</h2>
                    <div className="gl-f"><b>Q1　今年、いちばん力を入れたいのはどれ？（1つ）</b>
                        <div className="gl-chips one">{FOCUS.map((f) => <button key={f.key} type="button" className={plan.focus === f.key ? "on" : ""} onClick={() => set({ focus: f.key })}>{f.key}</button>)}</div>
                    </div>
                    <label>Q2　その中で、具体的に何をやりたい？（1つだけ、短く）<textarea className="s" value={plan.want} onChange={(e) => set({ want: e.target.value })} maxLength={200} placeholder={`例：${fx?.want ?? "毎月の目標を落とさずに達成する"}`} /><small>「〜する」「〜できるようになる」で終わる形で</small></label>
                    <label>Q3　なぜ、それをやりたい？<textarea className="s" value={plan.why} onChange={(e) => set({ why: e.target.value })} maxLength={200} placeholder={`例：${fx?.why ?? "安定して結果を出せる人になりたいから"}`} /><small>「〜だから」で終わる形で</small></label>
                    <div className="gl-f"><b>Q4　そのために受けたいテストは？（あれば。いくつでも）</b>
                        <div className="gl-chips">{TEST_NAMES.map((n) => { const on = plan.tests.includes(n); return <button key={n} type="button" className={on ? "on" : ""} onClick={() => set({ tests: on ? plan.tests.filter((x) => x !== n) : plan.tests.length >= 8 ? plan.tests : [...plan.tests, n] })}>{on ? "✓ " : ""}{n}</button>; })}</div>
                    </div>
                    {sentence(plan) && <p className="gl-sent">{sentence(plan)}</p>}
                    <div className="gl-f"><b>Q5　今年、いくつやる？（えらぶか、数字を入れる）</b>
                        <div className="gl-nums">
                            {([["learn", "学習コンテンツ", "本", 300], ["test", "テスト合格", "個", 50], ["life", "ライフチャレンジ", "個", 100]] as const).map(([k, l, u, mx]) => (
                                <div key={k}><span>{l}</span>
                                    <button type="button" onClick={() => set({ [k]: Math.max(0, plan[k] - 1) } as any)} aria-label="へらす">−</button>
                                    <input inputMode="numeric" value={plan[k]} onChange={(e) => set({ [k]: Math.min(mx, Number(e.target.value.replace(/\D/g, "")) || 0) } as any)} />
                                    <button type="button" onClick={() => set({ [k]: Math.min(mx, plan[k] + 1) } as any)} aria-label="ふやす">＋</button><i>{u}</i>
                                    <p>{PRESET[k].map((o) => <button key={o.n} type="button" className={plan[k] === o.n ? "on" : ""} onClick={() => set({ [k]: o.n } as any)}>{o.l}（{o.n}）</button>)}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                    <label>Q6　今年の終わりに、何ができていたら「目標達成」？（数字を入れて1つ）<textarea className="s" value={plan.result} onChange={(e) => set({ result: e.target.value })} maxLength={200} placeholder={`例：${fx?.result ?? "3か月連続で、月の目標を達成する"}`} /><small>{/\d|[０-９]/.test(plan.result) || !plan.result.trim() ? "回数・人数・期間など、あとで数えられる形で" : "数字が入っていません。回数・人数・期間のどれかを入れてみよう"}</small></label>
                    <label>Q7　最後に、意気込みをひとこと<textarea className="s" value={plan.cheer} onChange={(e) => set({ cheer: e.target.value })} maxLength={200} /><small>{plan.cheer.length} / 200</small></label>
                    <button className="gl-btn" onClick={save} disabled={busy || !canSave}>{saved ? "書き直して保存する" : "保存する"}</button>
                    {msg && <p className="gl-ok">{msg}</p>}
                    <p className="gl-note">名前を出さずに掲示されます。だれの目標かは、ほかの人には見えません（管理者には見えます）。名前や、自分だとわかることは書かないでください。</p>
                </section>}

                {(phase === "vote" || phase === "closed") && <section className="gl-panel">
                    <h2>{phase === "vote" ? "いちばん応援したい目標に1票" : "みんなの目標"}</h2>
                    {phase === "vote" && <p className="gl-note" style={{ marginTop: 0 }}>1人1票です。投票の期間のあいだは入れ直せます。自分の目標には入れられません。{myVote ? "（投票ずみ）" : ""}</p>}
                    {phase === "closed" && <p className="gl-note" style={{ marginTop: 0 }}>投票は終わりました。結果は全体MTGで発表します。</p>}
                    {posts.length === 0 && <p className="gl-empty">まだ目標がありません。</p>}
                    <div className="gl-list">
                        {posts.map((p) => (
                            <article key={p.id} className={(p.voted ? "voted" : "") + (p.mine ? " mine" : "")}>
                                {p.mine && <em>あなたの目標</em>}
                                <PlanView p={p.plan} />
                                {phase === "vote" && !p.mine && <button className="gl-btn" onClick={() => vote(p)} disabled={busy || p.voted}>{p.voted ? "✓ この目標に投票中" : "この目標に投票する"}</button>}
                                {phase === "closed" && p.voted && <b className="vd">✓ あなたが投票した目標</b>}
                            </article>
                        ))}
                    </div>
                </section>}

                {isAdmin && phase !== null && <section className="gl-panel adm">
                    <h2>管理者の操作</h2>
                    <div className="gl-ph">{PHASES.map((p) => <button key={p.key} className={p.key === phase ? "on" : ""} onClick={() => changePhase(p.key)} disabled={busy}>{p.label}</button>)}</div>
                    {SCHEDULE[year] && <p className="gl-note" style={{ fontWeight: 900, color: "#17397d" }}>{SCHEDULE[year].sw}</p>}
                    <p className="gl-note">期間を切りかえると、全員の画面が変わります。「投票の期間」にすると、書いた目標が名前なしで掲示されます。</p>
                    <button className="gl-btn sub" onClick={showResult}>結果を見る（名前と票数）</button>
                    {result && (result.length === 0 ? <p className="gl-empty">まだ目標がありません。</p> : <div className="gl-scroll"><table>
                        <thead><tr><th>票</th><th>名前</th><th>力を入れること</th><th>やりたいこと</th><th>理由</th><th>学習</th><th>テスト</th><th>チャレンジ</th><th>受けたいテスト</th><th>達成する成果</th><th>意気込み</th></tr></thead>
                        <tbody>{result.map((r, i) => <tr key={i}><td className="v">{r.votes}</td><td className="n">{r.name ?? "（名前なし）"}</td><td className="n">{r.plan.focus}</td><td>{r.plan.want}</td><td>{r.plan.why}</td><td className="n">{r.plan.learn ?? "—"}</td><td className="n">{r.plan.test ?? "—"}</td><td className="n">{r.plan.life ?? "—"}</td><td>{(r.plan.tests || []).join("、")}</td><td>{r.plan.result}</td><td>{r.plan.cheer}</td></tr>)}</tbody>
                    </table></div>)}
                </section>}
            </div>

            <div className="gl-nav">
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
.gl-root{position:relative;min-height:100vh;background:#eaf2fd;padding:0 0 120px;color:#19356A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.gl-root::before{content:"";position:fixed;inset:0;background:url(/home/bg_mobile.webp) center top/cover no-repeat;z-index:0;pointer-events:none}
@media(min-width:900px){.gl-root::before{background-image:url(/home/bg_pc.webp)}}
.gl-root button,.gl-root textarea{font-family:inherit}
.gl-col{position:relative;z-index:1;max-width:760px;margin:0 auto;padding:12px 12px 0;display:grid;gap:12px;box-sizing:border-box}
.gl-back{justify-self:start;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;border-radius:999px;padding:6px 14px;cursor:pointer;font-size:13px}
.gl-title{position:relative;width:min(100%,460px);margin:-2px auto 0;aspect-ratio:1200/321}
.gl-title img{position:absolute;inset:0;width:100%;height:100%}
.gl-title div{position:absolute;inset:27% 12% 14%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 2px 3px rgba(8,22,66,.6)}
.gl-title small{font-size:clamp(7.5px,2vw,10px);font-weight:800;letter-spacing:.2em;line-height:1.1}
.gl-title h1{margin:0;font-size:clamp(17px,5.2vw,25px);font-weight:900;letter-spacing:.06em;line-height:1.2;white-space:nowrap}
.gl-lead{margin:-4px auto 0;background:rgba(255,252,242,.94);border:1.5px solid #ead9a8;border-radius:16px;padding:6px 16px;font-size:12.5px;font-weight:800;color:#44506e;line-height:1.6;text-align:center}
.gl-steps{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.gl-steps span{display:flex;align-items:center;gap:6px;padding:5px 12px 5px 6px;border-radius:999px;background:rgba(255,255,255,.9);border:2px solid #d9dfeb;color:#8a93a6;font-size:12.5px;font-weight:900}
.gl-steps i{width:22px;height:22px;border-radius:50%;background:#d9dfeb;color:#fff;font-style:normal;display:flex;align-items:center;justify-content:center;font-size:12px}
.gl-steps small{font-size:10.5px;font-weight:800;opacity:.85;margin-left:2px}
.gl-sch{margin:-4px 0 0;text-align:center;font-size:12px;font-weight:800;color:#44506e;background:rgba(255,252,242,.94);border-radius:12px;padding:4px 10px;justify-self:center}
.gl-steps span.on{border-color:#D4A63C;color:#19356A;background:#fff6d8}
.gl-steps span.on i{background:#2455B8}
.gl-panel{background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:20px;padding:14px;display:grid;gap:10px;box-shadow:0 4px 0 rgba(160,125,45,.2),0 10px 22px rgba(30,60,130,.14);min-width:0}
.gl-panel.adm{border-color:#9db7e8;background:#f8fbff}
.gl-panel h2{margin:0;font-size:14px;font-weight:900;color:#fff;background:linear-gradient(180deg,#3b70d4,#1d3f96);border:1.5px solid #e2bf63;border-radius:10px;padding:5px 12px}
.gl-panel label{display:grid;gap:4px;font-size:13px;font-weight:900;color:#17397d}
.gl-panel textarea{width:100%;min-height:92px;padding:10px 12px;border-radius:12px;border:2px solid #b9cdf6;background:#fff;color:#19356A;font-size:15px;font-weight:700;line-height:1.6;box-sizing:border-box;resize:vertical}
.gl-panel label small{justify-self:end;font-size:11px;font-weight:700;color:#8a93a6}
.gl-f{display:grid;gap:6px}
.gl-f>b{font-size:13px;font-weight:900;color:#17397d}
.gl-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:156px;overflow-y:auto;padding:8px;border:2px solid #d9dfeb;border-radius:12px;background:#fff}
.gl-chips button{padding:6px 11px;border-radius:999px;border:2px solid #b9cdf6;background:#f4f7ff;color:#17397d;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit}
.gl-chips button.on{background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff;border-color:#D4A63C}
.gl-sent{margin:0;padding:10px 12px;border-radius:12px;background:#fff6d8;border:1.5px solid #ead9a8;color:#19356A;font-size:13.5px;font-weight:800;line-height:1.7;overflow-wrap:anywhere}
.gl-nums{display:grid;gap:8px}
@media(min-width:760px){.gl-nums{grid-template-columns:1fr 1fr 1fr}}
.gl-nums div{display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#fff;border:2px solid #d9dfeb;border-radius:12px;padding:8px 10px}
.gl-nums span{flex:1;font-size:13px;font-weight:900;color:#19356A}
.gl-nums button{width:36px;height:36px;border-radius:50%;border:2px solid #b9cdf6;background:#f4f7ff;color:#17397d;font-size:18px;font-weight:900;cursor:pointer;line-height:1}
.gl-nums input{width:58px;height:36px;border-radius:10px;border:2px solid #b9cdf6;text-align:center;font-size:17px;font-weight:900;color:#2455B8;font-family:inherit;box-sizing:border-box}
.gl-nums i{font-style:normal;font-size:12px;font-weight:800;color:#66728e}
.gl-panel textarea.s{min-height:62px}
.gl-panel label small{justify-self:start}
.gl-chips.one{max-height:none}
.gl-chips.one button{font-size:13px;padding:8px 14px}
.gl-nums p{flex-basis:100%;margin:0;display:flex;flex-wrap:wrap;gap:5px}
.gl-nums p button{width:auto;height:auto;border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:800}
.gl-nums p button.on{background:#2455B8;color:#fff;border-color:#D4A63C}
.gl-list p.num{display:flex;flex-wrap:wrap;gap:2px 16px}
.gl-list p.num i{font-style:normal;white-space:nowrap}
.gl-list p.num b{font-size:17px;color:#2455B8}
.gl-list p.sub{font-size:12.5px;color:#44506e}
.gl-btn{min-height:46px;padding:8px 20px;border-radius:999px;border:2px solid #D4A63C;background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff;font-size:14.5px;font-weight:900;cursor:pointer}
.gl-btn:disabled{opacity:.55;cursor:default}
.gl-btn.sub{background:#f4f7ff;color:#17397d;border-color:#b9cdf6}
.gl-note{margin:0;font-size:11.5px;font-weight:700;color:#66728e;line-height:1.7}
.gl-ok{margin:0;padding:8px 12px;border-radius:12px;background:#fff3cf;border:1.5px solid #D4A63C;color:#6e4a00;font-size:12.5px;font-weight:900}
.gl-err{padding:8px 12px;border-radius:12px;background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;font-size:12.5px;font-weight:800}
.gl-empty{margin:0;padding:12px;border-radius:12px;background:#f1f4fa;color:#66728e;font-size:13px;font-weight:800;text-align:center}
.gl-list{display:grid;gap:10px}
@media(min-width:620px){.gl-list{grid-template-columns:1fr 1fr}}
.gl-list article{position:relative;background:#fff;border:2px solid #d9dfeb;border-radius:16px;padding:12px;display:grid;gap:8px;align-content:start}
.gl-list article.voted{border-color:#D4A63C;border-width:3px;background:#fffaf0;box-shadow:0 0 0 3px rgba(245,220,145,.6)}
.gl-list article.mine{background:#f4f8ff;border-color:#9db7e8}
.gl-list em{justify-self:start;font-style:normal;font-size:11px;font-weight:900;background:#2455B8;color:#fff;border-radius:999px;padding:2px 10px}
.gl-list span{font-size:11px;font-weight:900;color:#8a6207;letter-spacing:.06em}
.gl-list p{margin:2px 0 0;font-size:14.5px;font-weight:800;color:#19356A;line-height:1.6;overflow-wrap:anywhere;white-space:pre-wrap}
.gl-list .vd{font-size:12.5px;font-weight:900;color:#6e4a00}
.gl-ph{display:flex;gap:6px;flex-wrap:wrap}
.gl-ph button{min-height:40px;padding:6px 14px;border-radius:999px;border:2px solid #b9cdf6;background:#fff;color:#17397d;font-size:12.5px;font-weight:900;cursor:pointer}
.gl-ph button.on{background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff;border-color:#D4A63C}
.gl-scroll{overflow:auto;max-height:60vh;border:2px solid #d9dfeb;border-radius:12px;background:#fff}
.gl-scroll table{border-collapse:collapse;width:100%;min-width:1100px}
.gl-scroll th,.gl-scroll td{padding:8px;text-align:left;font-size:12.5px;font-weight:700;border-bottom:1px solid #e8edf6;vertical-align:top;line-height:1.5}
.gl-scroll thead th{position:sticky;top:0;background:#eef4ff;font-weight:900;color:#17397d;font-size:11.5px}
.gl-scroll td.v{font-size:17px;font-weight:900;color:#2455B8;text-align:center}
.gl-scroll td.n{font-weight:900;white-space:nowrap}
.gl-nav{position:fixed;left:0;bottom:0;width:100%;max-width:100vw;box-sizing:border-box;z-index:50;display:flex;height:calc(86px + env(safe-area-inset-bottom));padding:0 10px calc(10px + env(safe-area-inset-bottom));overflow:hidden}
.gl-nav .band{position:absolute;inset:6px 8px calc(8px + env(safe-area-inset-bottom));background:url(/home/nav_bar.webp);background-size:100% 100%;pointer-events:none}
.gl-nav button{position:relative;z-index:1;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;padding-bottom:calc(17px + env(safe-area-inset-bottom));background:transparent;border:none;cursor:pointer;color:#fff;text-shadow:0 1px 2px rgba(70,40,10,.7);-webkit-tap-highlight-color:transparent}
.gl-nav .lbl{font-size:10.5px;font-weight:800}
`;
