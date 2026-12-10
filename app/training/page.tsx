"use client";
// 思考力・計画力トレーニング（第1章・第2章の4スキルを公開中）。
// ・学ぶ → 現実で3回ためす → ふり返る → 管理者の認定で「実践者」に。
// ・トップ画面の見た目は ChatGPT のデザイン案どおり（絵はデザイン案から切り出したもの。文字・ボタン・数値はHTML）。
// ・ためした記録はこの画面の中で書く（日報の「明日の実験」でスキルを選んだ記録も回数に入る）。
// ・登録・結果の記入・申請の条件の確認とポイントの付与は、すべてサーバー側の関数が行う。
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { GROWTH_SKILLS, GROWTH_ROADMAP, TRY_NEED, growthEmblem, loadGrowth, type GrowthResult, type GrowthSkill, type GrowthState, type GrowthTry } from "../lib/growthSkills";

const RANK = ["未習得", "理解者", "実践者"];
const RESULT_LABEL: Record<string, string> = { better: "うまくいった", same: "変わらなかった", worse: "うまくいかなかった" };
type Next = { title: string; sub: string; cta: string | null; go: () => void };

export default function TrainingPage() {
    const router = useRouter();
    const [uid, setUid] = useState<string | null>(null);
    const [g, setG] = useState<GrowthResult | null>(null);
    const [sel, setSel] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [msg, setMsg] = useState("");
    const [plan, setPlan] = useState("");
    const [res, setRes] = useState<string>("");
    const [ref, setRef] = useState("");

    const reload = async (id: string) => setG(await loadGrowth(supabase, id));
    useEffect(() => { (async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { router.push("/login"); return; }
        setUid(user.id); await reload(user.id);
        const q = new URLSearchParams(window.location.search).get("skill");
        if (q && GROWTH_SKILLS.some((s) => s.key === q)) setSel(q);
    })(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

    const openSkill = (k: string | null) => { setSel(k); setMsg(""); setPlan(""); setRes(""); setRef(""); window.scrollTo(0, 0); };

    const call = async (tag: string, fn: string, args: Record<string, unknown>, why: Record<string, string>) => {
        if (!uid || busy) return false;
        setBusy(tag); setMsg("");
        const { data, error } = await supabase.rpc(fn, args);
        setBusy(null);
        const r = data as { ok?: boolean; why?: string } | null;
        if (error) { setMsg("送れませんでした。時間をおいてもう一度お試しください。"); return false; }
        if (!r?.ok) { setMsg(why[r?.why ?? ""] ?? "送れませんでした。"); return false; }
        await reload(uid); return true;
    };
    const addTry = async (key: string) => { if (await call("add", "growth_try_add", { p_skill: key, p_plan: plan.trim() }, { short: "ためすことを、もう少しくわしく書いてください（5文字以上）。", long: "500文字以内で書いてください。", open: "前の記録の結果を書いてから、次を登録できます。", today: "このスキルは、今日はもう登録しています。次は明日です。" })) setPlan(""); };
    const finishTry = async (id: string) => { if (await call("fin", "growth_try_finish", { p_id: id, p_result: res || null, p_reflection: ref.trim() }, { result: "結果を1つ選んでください。", reflection: "ふり返りを書いてください。", long: "ふり返りは1000文字以内で書いてください。", early: "結果は、登録した次の日から書けます。" })) { setRes(""); setRef(""); } };
    const claim = (key: string) => call("claim", "growth_claim", { p_skill: key }, { learn: "先に教材を見て、完了報告が承認されるのを待ってください。", tries: "結果とふり返りまで書いた記録が、まだ3回そろっていません。" });

    const learnedOf = (st: GrowthState) => st.learnTotal > 0 && st.learnDone === st.learnTotal;
    const openTry = (st: GrowthState) => st.tries.find((t) => t.src === "training" && !t.reviewed);

    /** 次にやること（1つだけ） */
    const nextOf = (): Next | null => {
        if (!g || !g.ready) return null;
        // 手をつけているスキルを先に見る（途中のものを終わらせてから、新しいスキルへ）
        const started = (k: string) => { const t = g.by[k]; return t.learnDone > 0 || t.tries.length > 0; };
        for (const s of [...GROWTH_SKILLS].sort((a, b) => Number(started(b.key)) - Number(started(a.key)))) {
            const st = g.by[s.key]; if (st.claim === "approved" || st.claim === "pending") continue;
            const go = () => openSkill(s.key);
            if (!learnedOf(st)) return st.learnTotal === 0
                ? { title: `「${s.name}」の教材は準備中です`, sub: "教材が入るまで、少しお待ちください", cta: null, go }
                : { title: `「${s.name}」を学ぶ`, sub: "教材を見て、考え方の型を身につけましょう", cta: "はじめる", go };
            if (st.counted >= TRY_NEED) return { title: `「${s.name}」の認定を申請する`, sub: "3回そろいました。管理者に見てもらいましょう", cta: "申請へすすむ", go };
            const o = openTry(st);
            if (o) return o.canFinish
                ? { title: `「${s.name}」の結果を書く`, sub: "ためしてみて、どうだったか。ふり返りを書きましょう", cta: "結果を書く", go }
                : { title: `「${s.name}」を今日ためす`, sub: "決めたことをやってみよう。結果は明日から書けます", cta: "内容を見る", go };
            return { title: `「${s.name}」を現実でためす`, sub: `ためすことを1つ決めましょう（${Math.min(st.counted, TRY_NEED)} / ${TRY_NEED} 回）`, cta: "ためすことを決める", go };
        }
        const wait = GROWTH_SKILLS.some((s) => g.by[s.key].claim === "pending");
        return wait ? { title: "認定の確認待ちです", sub: "管理者が、3回の記録とふり返りを読んで確認します", cta: null, go: () => {} }
            : { title: "公開中のスキルは、すべて実践者になりました", sub: "ほかの場面でも使ってみましょう", cta: null, go: () => {} };
    };

    const skill: GrowthSkill | undefined = GROWTH_SKILLS.find((s) => s.key === sel);
    const nx = nextOf();

    return (
        <main className="tr-root">
            <style>{CSS}</style>
            <div className="tr-col">
                {/* ===== 上の絵と題名 ===== */}
                <div className="tr-hero">
                    <img src="/training/header.webp" alt="" width={852} height={300} />
                    <button className="tr-back" onClick={() => (sel ? openSkill(null) : router.push("/menu"))}>{sel ? "← 一覧へ" : "← 戻る"}</button>
                </div>
                <div className="tr-title"><h1>思考力・計画力トレーニング</h1></div>
                <p className="tr-lead">仕事で使う「考える力」を、実践を通して鍛える訓練場です</p>

                {!g && <div className="tr-card tr-pad">読み込み中…</div>}
                {g && !g.ready && <div className="tr-card tr-pad">トレーニングは準備中です。</div>}

                {/* ===== 一覧 ===== */}
                {g && g.ready && !skill && <>
                    {nx && <section className="tr-card tr-next">
                        <span className="tr-ribbon">次にやること</span>
                        <h2>{nx.title}</h2>
                        <p>{nx.sub}</p>
                        {nx.cta && <button className="tr-main" onClick={nx.go}>{nx.cta}<i>›</i></button>}
                    </section>}

                    {GROWTH_SKILLS.map((s) => { const st = g.by[s.key]; const learned = learnedOf(st); const tried = st.counted >= TRY_NEED; return (
                        <button key={s.key} className="tr-card tr-skill" onClick={() => openSkill(s.key)}>
                            <img className="em" src={growthEmblem(s)} alt="" />
                            <div className="bd">
                                <h3>{s.name}</h3>
                                <span className={`tr-rank r${st.rank}`}>{RANK[st.rank]}</span>
                                <div className="tr-flow">
                                    <span className={learned ? "on" : ""}>学ぶ{learned && <b>✓</b>}<small>{st.learnTotal ? `${st.learnDone}/${st.learnTotal}` : "準備中"}</small></span><i>›</i>
                                    <span className={tried ? "on" : ""}>ためす{tried && <b>✓</b>}<small>{Math.min(st.counted, TRY_NEED)}/{TRY_NEED}</small></span><i>›</i>
                                    <span className={st.claim === "approved" ? "on" : ""}>認定{st.claim === "approved" && <b>✓</b>}<small>{st.claim === "approved" ? "ずみ" : st.claim === "pending" ? "確認待ち" : "まだ"}</small></span>
                                </div>
                            </div>
                        </button>
                    ); })}

                    <section className="tr-card tr-soon">
                        <span className="tr-ribbon c">スキルの道のり（全7章）</span>
                        <div className="tr-cols"><b>思考力</b><b>計画力</b></div>
                        {GROWTH_ROADMAP.map((c, i) => (
                            <div key={c.no} className="tr-ch">
                                <em>第{c.no}章　{c.title}</em>
                                <div>{[c.think, c.plan].map((n) => { const live = GROWTH_SKILLS.find((x) => x.name === n); return live
                                    ? <button key={n} className="live" onClick={() => openSkill(live.key)}><img src={growthEmblem(live)} alt="" />{n}</button>
                                    : <span key={n} style={{ backgroundImage: `url(/training/locked_${(i % 2) + 1}.webp)` }}>{n}</span>; })}</div>
                            </div>
                        ))}
                        <small>金色のスキルが公開中です。鍵のついたスキルは準備中で、まだ始められません。</small>
                    </section>
                </>}

                {/* ===== スキルの中身 ===== */}
                {g && g.ready && skill && (() => {
                    const s = skill; const st = g.by[s.key]; const learned = learnedOf(st); const o = openTry(st);
                    const canClaim = learned && st.counted >= TRY_NEED && (st.claim === "none" || st.claim === "rejected");
                    const canAdd = g.triesReady && st.claim !== "approved" && st.claim !== "pending" && !o;
                    return (<>
                        <section className="tr-card tr-dhead">
                            <img className="em" src={growthEmblem(s)} alt="" />
                            <div>
                                <span className="tr-area">{s.area}</span>
                                <h2>{s.name}</h2>
                                <span className={`tr-rank r${st.rank}`}>{RANK[st.rank]}</span>
                            </div>
                            <p>{s.what}</p>
                        </section>

                        <section className="tr-card tr-step">
                            <div className="tr-sh"><b><em>1</em>学ぶ</b><span className={learned ? "ok" : ""}>{st.learnTotal === 0 ? "教材は準備中" : `${st.learnDone} / ${st.learnTotal} 本`}</span></div>
                            {learned ? <p className="tr-note">教材は見終わりました。</p> : <p className="tr-note">教材を見て、完了報告を出します。管理者に承認されると、次へ進めます。</p>}
                            {!learned && st.learnHref && <button className="tr-main" onClick={() => router.push(st.learnHref!)}>教材を開く<i>›</i></button>}
                        </section>

                        <section className="tr-card tr-step">
                            <div className="tr-sh"><b><em>2</em>現実でためす</b><span className={st.counted >= TRY_NEED ? "ok" : ""}>{Math.min(st.counted, TRY_NEED)} / {TRY_NEED} 回</span></div>
                            <div className="tr-stamps">{Array.from({ length: TRY_NEED }).map((_, i) => <i key={i} className={i < st.counted ? "on" : ""}>{i < st.counted ? "✓" : i + 1}</i>)}</div>
                            <p className="tr-note">{s.tryHow}</p>

                            {o && <div className="tr-open">
                                <span>いま、ためしていること</span>
                                <strong>{o.plan}</strong>
                                {!o.canFinish && <p className="tr-note">結果とふり返りは、明日から書けます。</p>}
                                {o.canFinish && <>
                                    <label>やってみて、どうだった？</label>
                                    <div className="tr-res">{(["better", "same", "worse"] as const).map((k) => <button key={k} className={res === k ? "on" : ""} onClick={() => setRes(k)}>{RESULT_LABEL[k]}</button>)}</div>
                                    <label>ふり返り（必須）</label>
                                    <textarea value={ref} onChange={(e) => setRef(e.target.value)} placeholder={s.reflectHint} rows={4} maxLength={1000} />
                                    <button className="tr-main" disabled={busy === "fin"} onClick={() => finishTry(o.id)}>{busy === "fin" ? "送信中…" : "結果を記録する"}</button>
                                </>}
                            </div>}

                            {canAdd && <div className="tr-open">
                                <span>ためすことを決める</span>
                                <textarea value={plan} onChange={(e) => setPlan(e.target.value)} placeholder={"例：" + s.examples[0]} rows={3} maxLength={500} />
                                <details><summary>ほかの例を見る</summary><ul>{s.examples.map((e) => <li key={e}>{e}</li>)}</ul></details>
                                <button className="tr-main" disabled={busy === "add" || plan.trim().length < 5} onClick={() => addTry(s.key)}>{busy === "add" ? "送信中…" : "これをためす"}</button>
                                <p className="tr-note">登録は1日1つ。結果は次の日から書けます。うまくいかなかった回も、ふり返りを書けば1回に数えます。</p>
                            </div>}
                            {!g.triesReady && <button className="tr-sub" onClick={() => router.push("/report")}>日報の「明日の実験」で登録する</button>}

                            {st.tries.filter((t) => t.reviewed).length > 0 && <div className="tr-tries">{st.tries.filter((t) => t.reviewed).map((t: GrowthTry) => (
                                <div key={t.src + t.id} className="tr-try">
                                    <div className="tr-td">{t.target_date ?? ""}<em className={t.result === "better" ? "good" : ""}>{RESULT_LABEL[t.result ?? ""] ?? "記録ずみ"}</em>{t.src === "report" && <em>日報から</em>}</div>
                                    <div className="tr-tp">{t.plan}</div>
                                    {t.reflection && <div className="tr-tr">ふり返り：{t.reflection}</div>}
                                    {!(t.reflection ?? "").trim() && <div className="tr-tw">ふり返りが空なので、回数に入っていません</div>}
                                </div>
                            ))}</div>}
                        </section>

                        <section className="tr-card tr-step">
                            <div className="tr-sh"><b><em>3</em>認定</b><span className={st.claim === "approved" ? "ok" : ""}>{st.claim === "approved" ? "認定ずみ" : st.claim === "pending" ? "確認待ち" : st.claim === "rejected" ? "もう一度" : "まだ"}</span></div>
                            {st.claim === "approved" && <p className="tr-done">「実践者」に認定されました。ほかの場面でも使ってみよう。</p>}
                            {st.claim === "pending" && <p className="tr-note">申請を送りました。管理者が、3回の記録とふり返りを読んで確認します。</p>}
                            {st.claim === "rejected" && <p className="tr-rej">今回は見送りになりました。{st.comment ? `コメント：${st.comment}` : ""} もう一度ためしてから、申請できます。</p>}
                            {(st.claim === "none" || st.claim === "rejected") && <button className="tr-gold" disabled={!canClaim || busy === "claim"} onClick={() => claim(s.key)}>{busy === "claim" ? "送信中…" : "実践者の認定を申請する"}</button>}
                            {(st.claim === "none" || st.claim === "rejected") && !canClaim && <p className="tr-note">教材を見て、3回（結果とふり返りまで）そろえると申請できます。</p>}
                        </section>
                        {msg && <div className="tr-toast">{msg}</div>}
                    </>);
                })()}
            </div>
        </main>
    );
}

const CSS = `
.tr-root{min-height:100vh;background:linear-gradient(180deg,#e9f1fc 0%,#f3f6fd 40%,#eef2fb 100%);padding:0 0 120px;color:#14285e;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.tr-col{max-width:480px;margin:0 auto;display:grid;gap:14px;padding:0 12px;box-sizing:border-box}
.tr-hero{position:relative;margin:0 -12px}
.tr-hero img{display:block;width:100%;height:auto}
.tr-hero::after{content:"";position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(180deg,rgba(233,241,252,0),#e9f1fc 92%)}
.tr-back{position:absolute;left:12px;top:12px;border:2px solid #D9A441;background:rgba(255,255,255,.92);color:#1d4fb0;font-weight:900;border-radius:999px;padding:7px 14px;cursor:pointer;font-size:13px;font-family:inherit;z-index:2}
.tr-title{position:relative;z-index:1;margin:-52px 6px 0;background:linear-gradient(180deg,#3567c4 0%,#1f4aa3 55%,#17397d 100%);border:3px solid #e6c56a;border-radius:999px;padding:11px 10px 12px;text-align:center;box-shadow:0 5px 0 rgba(20,40,94,.2),inset 0 2px 0 rgba(255,255,255,.28)}
.tr-title h1{margin:0;color:#fff;font-size:clamp(18px,5.6vw,25px);font-weight:900;letter-spacing:.04em;text-shadow:0 2px 3px rgba(8,22,66,.5);white-space:nowrap}
.tr-lead{margin:-8px 8px 2px;background:linear-gradient(180deg,#fffdf6,#fbf4e2);border:1.5px solid #ead9a8;border-radius:999px;padding:7px 12px;text-align:center;font-size:clamp(10px,3vw,12.5px);font-weight:800;color:#44506e;line-height:1.5;white-space:nowrap}
.tr-card{position:relative;background:linear-gradient(180deg,#fffefb,#fbf7ee);border:2.5px solid #ecd9a2;border-radius:20px;box-shadow:0 4px 0 rgba(160,130,60,.14),0 8px 18px rgba(40,70,140,.08);box-sizing:border-box;font-family:inherit;color:inherit}
.tr-pad{padding:18px;font-weight:800;font-size:14px}
.tr-ribbon{position:absolute;left:14px;top:-13px;background:linear-gradient(180deg,#d9b25a,#b98a2e);color:#fff;font-size:13px;font-weight:900;padding:4px 16px;border-radius:8px;box-shadow:0 2px 0 rgba(120,84,10,.3);letter-spacing:.04em}
.tr-ribbon.c{left:50%;transform:translateX(-50%);background:linear-gradient(180deg,#fffdf6,#f6ecd0);color:#14285e;border:2px solid #e2c46c;white-space:nowrap}
.tr-next{padding:24px 16px 16px;text-align:center;margin-top:8px}
.tr-next h2{margin:0 0 4px;font-size:clamp(17px,5vw,21px);font-weight:900;line-height:1.4}
.tr-next p{margin:0 0 12px;font-size:12.5px;font-weight:700;color:#5a6684;line-height:1.6}
.tr-main{display:flex;align-items:center;justify-content:center;gap:10px;width:min(100%,300px);margin:0 auto;min-height:48px;border-radius:999px;border:2.5px solid #e6c56a;background:linear-gradient(180deg,#3d6fd0,#1f4aa3);color:#fff;font-weight:900;font-size:16px;cursor:pointer;font-family:inherit;box-shadow:0 4px 0 rgba(20,40,94,.3);letter-spacing:.06em}
.tr-main i{font-style:normal;font-size:20px;line-height:1}
.tr-main:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
.tr-skill{display:flex;gap:14px;align-items:center;padding:14px;text-align:left;cursor:pointer;width:100%}
.tr-skill .em{width:84px;height:84px;flex:none;filter:drop-shadow(0 3px 3px rgba(20,40,94,.25))}
.tr-skill .bd{flex:1;min-width:0}
.tr-skill h3{margin:0 0 5px;font-size:18px;font-weight:900}
.tr-rank{display:inline-block;font-size:12px;font-weight:900;border-radius:999px;padding:3px 14px;background:#eef1f7;color:#66728e;border:1.5px solid #d9dfeb}
.tr-rank.r1{background:linear-gradient(180deg,#eef4ff,#dbe7fb);color:#1d4fb0;border-color:#b7cdf3}
.tr-rank.r2{background:linear-gradient(180deg,#fff6d8,#f6dc8a);color:#7a5200;border-color:#D9A441}
.tr-flow{display:flex;align-items:center;gap:4px;margin-top:9px}
.tr-flow>i{font-style:normal;color:#b3bccf;font-weight:900;font-size:15px}
.tr-flow span{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 2px 4px;border-radius:14px;background:#f0f1f4;border:1.5px solid #e2e4ea;font-size:12px;font-weight:900;color:#7b8498;white-space:nowrap}
.tr-flow span small{font-size:10.5px;font-weight:800;opacity:.85}
.tr-flow span.on{background:linear-gradient(180deg,#fff8e0,#fbe9ad);border-color:#e2bf63;color:#6e4a00}
.tr-flow span b{position:absolute;right:-5px;bottom:-6px;width:17px;height:17px;border-radius:50%;background:#D9A441;color:#fff;font-size:11px;display:grid;place-items:center;border:1.5px solid #fff}
.tr-soon{padding:26px 14px 14px;display:grid;gap:9px;margin-top:10px}
.tr-cols{display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:center;font-size:12.5px;color:#1d4fb0}
.tr-ch{display:grid;gap:4px}
.tr-ch em{font-style:normal;font-size:12px;font-weight:900;color:#7a5200}
.tr-ch>div{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tr-ch span,.tr-ch button{min-height:46px;border-radius:14px;display:flex;align-items:center;font-size:12.5px;font-weight:900;line-height:1.35;box-sizing:border-box;font-family:inherit;text-align:left}
.tr-ch span{padding:4px 6px 4px 50px;color:#4a5774;background-size:auto 100%;background-position:left center;background-repeat:no-repeat;background-color:#eceff7;border:1.5px solid #e1e5ee}
.tr-ch button{gap:6px;padding:4px 8px;cursor:pointer;color:#14285e;background:linear-gradient(180deg,#fff8e0,#fbe9ad);border:2px solid #e2bf63}
.tr-ch button img{width:30px;height:30px;flex:none}
.tr-soon small{font-size:12px;color:#66728e;font-weight:700;text-align:center}
.tr-dhead{padding:16px;display:grid;grid-template-columns:auto 1fr;gap:6px 14px;align-items:center}
.tr-dhead .em{width:96px;height:96px;filter:drop-shadow(0 3px 3px rgba(20,40,94,.25))}
.tr-dhead h2{margin:2px 0 6px;font-size:21px;font-weight:900}
.tr-dhead p{grid-column:1/-1;margin:6px 0 0;font-size:14px;line-height:1.75;color:#2a385c}
.tr-area{font-size:12px;font-weight:900;color:#1d4fb0}
.tr-step{padding:16px}
.tr-sh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.tr-sh b{font-size:16px;display:flex;align-items:center;gap:8px}
.tr-sh em{font-style:normal;width:24px;height:24px;border-radius:50%;background:linear-gradient(180deg,#3d6fd0,#1f4aa3);color:#fff;font-size:13px;display:grid;place-items:center;border:1.5px solid #e6c56a}
.tr-sh span{font-size:13px;font-weight:900;color:#66728e}
.tr-sh span.ok{color:#7a5200}
.tr-stamps{display:flex;gap:12px;justify-content:center;margin:6px 0 10px}
.tr-stamps i{font-style:normal;width:52px;height:52px;border-radius:50%;border:2.5px dashed #cfd6e4;background:#f6f7fa;color:#b3bccf;font-weight:900;font-size:17px;display:grid;place-items:center}
.tr-stamps i.on{border:3px solid #c9972f;background:radial-gradient(circle at 35% 30%,#fff3c4,#e9bf52);color:#6e4a00;font-size:22px;box-shadow:0 3px 0 rgba(120,84,10,.3)}
.tr-note{font-size:13px;line-height:1.7;color:#4a5774;margin:6px 0}
.tr-open{background:#f4f7fd;border:1.5px solid #d6e2f6;border-radius:16px;padding:12px;margin-top:10px;display:grid;gap:8px}
.tr-open>span,.tr-open label{font-size:12.5px;font-weight:900;color:#1d4fb0}
.tr-open strong{font-size:15px;line-height:1.6;white-space:pre-wrap}
.tr-open textarea{width:100%;box-sizing:border-box;border:1.5px solid #c9d6ee;border-radius:12px;padding:10px;font-size:16px;line-height:1.6;font-family:inherit;color:#14285e;background:#fff;resize:vertical}
.tr-open details{font-size:13px;color:#4a5774}
.tr-open summary{cursor:pointer;font-weight:800;color:#1d4fb0}
.tr-open ul{margin:6px 0 0;padding-left:18px;line-height:1.75}
.tr-res{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.tr-res button{min-height:44px;border-radius:12px;border:2px solid #c9d6ee;background:#fff;color:#33415f;font-weight:900;font-size:12.5px;cursor:pointer;font-family:inherit;padding:4px}
.tr-res button.on{border-color:#1f4aa3;background:#e3edff;color:#17397d}
.tr-sub{width:100%;min-height:44px;border-radius:999px;border:2px solid #1d4fb0;background:#fff;color:#1d4fb0;font-weight:900;font-size:14px;cursor:pointer;font-family:inherit;margin-top:8px}
.tr-gold{width:100%;min-height:48px;border-radius:999px;border:2px solid #b8862b;background:linear-gradient(180deg,#f4cf6b,#D9A441);color:#3d2a00;font-weight:900;font-size:15px;cursor:pointer;font-family:inherit;box-shadow:0 4px 0 rgba(120,84,10,.35)}
.tr-gold:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
.tr-tries{display:grid;gap:8px;margin-top:12px;max-height:340px;overflow:auto}
.tr-try{background:#fff;border:1.5px solid #e4e9f3;border-radius:14px;padding:10px 12px}
.tr-td{font-size:12px;font-weight:900;color:#66728e;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.tr-td em{font-style:normal;border-radius:999px;padding:1px 9px;background:#eef1f7;color:#66728e}
.tr-td em.good{background:#fff3d1;color:#7a5200}
.tr-tp{font-size:14px;font-weight:800;line-height:1.6;margin-top:4px;white-space:pre-wrap}
.tr-tr{font-size:13px;line-height:1.7;color:#33415f;margin-top:4px;white-space:pre-wrap}
.tr-tw{font-size:12px;color:#b3264f;font-weight:800;margin-top:4px}
.tr-done{font-size:14px;font-weight:900;color:#7a5200;margin:4px 0}
.tr-rej{font-size:13px;line-height:1.7;color:#b3264f;font-weight:800;margin:6px 0}
.tr-toast{position:sticky;bottom:86px;background:#fff;border:2px solid #f0b7c6;color:#b3264f;font-weight:900;font-size:13.5px;line-height:1.6;border-radius:14px;padding:10px 14px;box-shadow:0 6px 18px rgba(40,70,140,.18)}
`;
