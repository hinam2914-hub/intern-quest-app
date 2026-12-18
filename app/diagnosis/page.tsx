"use client";
// 今年の日報診断。自分の1年分の日報から、よく使った言葉と、AIのひとこと・アドバイスを見る画面。
// ・作るのはサーバー側（/api/report-diagnosis）。言葉の回数も、ひとこと・アドバイスも、数えた結果から決まったルールで作る（AIは使わない）。
// ・見えるのは自分だけ。保存した結果を出す。作り直しはいつでもできる。ポイントは付けない。
// ・表：report_diagnoses（report_diagnosis_20261215.sql）。背景・題字・ナビは、ホームなどと同じ今ある素材。
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

// false のあいだは、メンバーには「準備中」とだけ出す。管理者だけが試せる（うまく動くのを確かめてから true にする）。
const DIAGNOSIS_READY = true;
// 文の作り方の版。保存してある結果がこれより古い作り方のときは、開いたときに自動で作り直す（サーバー側の by と同じ値）
const RULE_VERSION = "rule5";

type W = { word: string; count: number };
type D = { word: string; before: number; after: number };
type Adv = string | { title: string; fact: string; why: string; todo: string };
type Result = { by?: string; year: number; count: number; months: number[]; top: W[]; up: D[]; down: D[]; ai: { headline?: string; summary: string; good: string[]; advice: Adv[]; question: string } | null };

export default function DiagnosisPage() {
    const router = useRouter();
    const year = useMemo(() => new Date(Date.now() + 9 * 3600 * 1000).getUTCFullYear(), []);
    const [state, setState] = useState<"load" | "none" | "busy" | "done" | "few" | "off">("load");
    const [res, setRes] = useState<Result | null>(null);
    const [at, setAt] = useState("");
    const [few, setFew] = useState({ count: 0, need: 10 });
    const [err, setErr] = useState("");
    const [isAdmin, setIsAdmin] = useState(false);
    const [stale, setStale] = useState(false);

    useEffect(() => { (async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { router.push("/login"); return; }
        const admin = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "").split(",").map((e) => e.trim()).filter(Boolean).includes(user.email || "");
        setIsAdmin(admin);
        if (!DIAGNOSIS_READY && !admin) { setState("off"); return; }
        const { data, error } = await supabase.from("report_diagnoses").select("result, updated_at").eq("user_id", user.id).eq("year", year).maybeSingle();
        if (error) { setState("off"); return; }
        if (data) { setRes(data.result as Result); setAt(data.updated_at); setState("done"); if ((data.result as Result).by !== RULE_VERSION) setStale(true); } else setState("none");
    })(); }, [router, year]);

    const run = async () => {
        if (state === "busy") return; setState("busy"); setErr("");
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const r = await fetch("/api/report-diagnosis", { method: "POST", headers: { Authorization: `Bearer ${session?.access_token ?? ""}` } });
            const j = await r.json();
            if (j.error === "few") { setFew({ count: j.count, need: j.need }); setState("few"); return; }
            if (j.error === "not_ready") { setState("off"); return; }
            if (j.error || !j.result) { setErr("診断を作れませんでした。少し時間をおいて、もう一度ためしてください。" + (isAdmin ? `（管理者向け・原因：${j.error ?? "結果なし"} ${j.detail ?? ""}）` : "")); setState(res ? "done" : "none"); return; }
            setRes(j.result as Result); setAt(j.updated_at); setState("done");
        } catch (e: any) { setErr("診断を作れませんでした。通信を確かめて、もう一度ためしてください。" + (isAdmin ? `（管理者向け・原因：応答を読めませんでした ${String(e?.message || e).slice(0, 80)}）` : "")); setState(res ? "done" : "none"); }
    };

    // 古い作り方の結果が残っていたら、1回だけ自動で作り直す
    useEffect(() => { if (stale) { setStale(false); run(); } }, [stale]);   // eslint-disable-line react-hooks/exhaustive-deps

    const maxC = res ? Math.max(1, ...res.top.map((t) => t.count)) : 1;
    const maxM = res ? Math.max(1, ...res.months) : 1;
    const atLabel = at ? (() => { const d = new Date(new Date(at).getTime() + 9 * 3600 * 1000); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; })() : "";

    return (
        <main className="dg-root">
            <style>{CSS}</style>
            <div className="dg-col">
                <button className="dg-back" onClick={() => router.push("/menu")}>← メニュー</button>
                <header className="dg-title"><img src="/home/title_plate.webp" alt="" /><div><small>INTERN QUEST {year}</small><h1>今年の日報診断</h1></div></header>
                <p className="dg-lead">今年アプリで書いた日報から、よく使った言葉と、これからのアドバイスを出します。見えるのは自分だけです。</p>
                {err && <div className="dg-err">{err}</div>}

                {state === "load" && <div className="dg-panel"><p className="dg-empty">読みこみ中…</p></div>}
                {state === "off" && <div className="dg-panel"><p className="dg-empty">準備中です。もうすぐ使えるようになります。</p></div>}
                {isAdmin && !DIAGNOSIS_READY && <div className="dg-err" style={{ background: "#fff6d8", borderColor: "#D4A63C", color: "#6e4a00" }}>いまはメンバーには「準備中」と出ています。この画面を試せるのは管理者だけです。</div>}
                {state === "few" && <div className="dg-panel"><p className="dg-empty">まだ診断できる量がありません。今年の日報は{few.count}本です（{few.need}本から診断できます）。</p></div>}
                {(state === "none" || state === "busy") && !res && <section className="dg-panel c">
                    <p className="dg-big">{year}年の日報を<br />まとめて読み返します</p>
                    <button className="dg-btn" onClick={run} disabled={state === "busy"}>{state === "busy" ? "診断しています…" : "診断してアドバイスをもらう"}</button>
                    <p className="dg-note">日報の本数や、出てくる言葉をアプリが数えて、これからのアドバイスを出します。書きはじめた時期に合わせて見ます。性格の診断ではありません。</p>
                </section>}

                {res && <>
                    <section className="dg-sum">
                        <div><span>今年書いた日報</span><b>{res.count}<small>本</small></b></div>
                        <div><span>書いた月</span><b>{res.months.filter((n) => n > 0).length}<small>か月</small></b></div>
                    </section>

                    <section className="dg-panel">
                        <h2>よく使った言葉 トップ{res.top.length}</h2>
                        {res.top.length === 0 ? <p className="dg-empty">くり返し出てくる言葉は見つかりませんでした。</p> : <ol className="dg-top">
                            {res.top.map((t, i) => <li key={t.word} className={i < 3 ? "hi" : ""}><em>{i + 1}</em><span>{t.word}</span><i><u style={{ width: `${Math.round(t.count / maxC * 100)}%` }} /></i><b>{t.count}<small>本</small></b></li>)}
                        </ol>}
                        <p className="dg-note">数字は、その言葉が出てきた日報の本数です。</p>
                    </section>

                    {(res.up.length > 0 || res.down.length > 0) && <section className="dg-panel">
                        <h2>前半と後半でかわった言葉</h2>
                        <div className="dg-two">
                            <div><h3 className="up">後半に増えた</h3>{res.up.length ? res.up.map((d) => <p key={d.word}><span>{d.word}</span><b>{d.before} → {d.after}本</b></p>) : <p className="n">なし</p>}</div>
                            <div><h3 className="dn">後半に減った</h3>{res.down.length ? res.down.map((d) => <p key={d.word}><span>{d.word}</span><b>{d.before} → {d.after}本</b></p>) : <p className="n">なし</p>}</div>
                        </div>
                    </section>}

                    <section className="dg-panel">
                        <h2>月ごとの日報の本数</h2>
                        <div className="dg-months">{res.months.map((n, i) => <div key={i}><i><u style={{ height: `${Math.round(n / maxM * 100)}%` }} /></i><b>{n}</b><span>{i + 1}月</span></div>)}</div>
                    </section>

                    {res.ai ? <section className="dg-panel ai">
                        <h2>これからのアドバイス</h2>
                        {res.ai.headline && <p className="dg-head">{res.ai.headline}</p>}
                        {res.ai.advice.length > 0 && <ol className="dg-adv">{res.ai.advice.map((g, i) => typeof g === "string" ? <li key={i}><em>{i + 1}</em>{g}</li> : (
                            <li key={i} className="lg"><em>{i + 1}</em><div><b>{g.title}</b>
                                <p><span>事実</span>{g.fact}</p><p><span>理由</span>{g.why}</p><p className="do"><span>やること</span>{g.todo}</p></div></li>
                        ))}</ol>}
                        {res.ai.good.length > 0 && <><h3>このまま続けるとよいこと</h3><ul className="dg-ul">{res.ai.good.map((g, i) => <li key={i}>{g}</li>)}</ul></>}
                        {res.ai.summary && <><h3>今の日報のようす</h3><p className="dg-say">{res.ai.summary}</p></>}
                        {res.ai.question && <div className="dg-q"><span>自分への問い</span><b>{res.ai.question}</b></div>}
                        <p className="dg-note">日報の本数と言葉の数え方から、決まったルールで出しています（AIは使っていません）。性格や成績の評価ではありません。</p>
                    </section> : <section className="dg-panel ai">
                        <h2>これからのアドバイス</h2>
                        <p className="dg-empty">アドバイスは、まだ作られていません。下のボタンで作れます。</p>
                        <button className="dg-btn sub" onClick={run} disabled={state === "busy"} style={{ justifySelf: "center" }}>{state === "busy" ? "作っています…" : "アドバイスをもらう"}</button>
                    </section>}

                    <div className="dg-foot">
                        <span>{atLabel}に作成</span>
                        {res.ai && <button className="dg-btn sub" onClick={run} disabled={state === "busy"}>{state === "busy" ? "診断し直しています…" : "最新の日報で診断し直す"}</button>}
                    </div>
                </>}
            </div>

            <div className="dg-nav">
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
.dg-root{position:relative;min-height:100vh;background:#eaf2fd;padding:0 0 120px;color:#19356A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.dg-root::before{content:"";position:fixed;inset:0;background:url(/home/bg_mobile.webp) center top/cover no-repeat;z-index:0;pointer-events:none}
@media(min-width:900px){.dg-root::before{background-image:url(/home/bg_pc.webp)}}
.dg-root button{font-family:inherit}
.dg-col{position:relative;z-index:1;max-width:720px;margin:0 auto;padding:12px 12px 0;display:grid;gap:12px;box-sizing:border-box}
.dg-back{justify-self:start;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;border-radius:999px;padding:6px 14px;cursor:pointer;font-size:13px}
.dg-title{position:relative;width:min(100%,460px);margin:-2px auto 0;aspect-ratio:1200/321}
.dg-title img{position:absolute;inset:0;width:100%;height:100%}
.dg-title div{position:absolute;inset:27% 12% 14%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 2px 3px rgba(8,22,66,.6)}
.dg-title small{font-size:clamp(7.5px,2vw,10px);font-weight:800;letter-spacing:.2em;line-height:1.1}
.dg-title h1{margin:0;font-size:clamp(17px,5.2vw,25px);font-weight:900;letter-spacing:.06em;line-height:1.2;white-space:nowrap}
.dg-lead{margin:-4px auto 0;background:rgba(255,252,242,.94);border:1.5px solid #ead9a8;border-radius:16px;padding:6px 16px;font-size:12.5px;font-weight:800;color:#44506e;line-height:1.6;text-align:center}
.dg-panel{background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:20px;padding:14px;display:grid;gap:10px;box-shadow:0 4px 0 rgba(160,125,45,.2),0 10px 22px rgba(30,60,130,.14);min-width:0}
.dg-panel.c{justify-items:center;text-align:center;padding:22px 14px}
.dg-panel.ai{border-color:#D4A63C;border-width:3px}
.dg-panel h2{margin:0;font-size:14px;font-weight:900;color:#fff;background:linear-gradient(180deg,#3b70d4,#1d3f96);border:1.5px solid #e2bf63;border-radius:10px;padding:5px 12px}
.dg-panel h3{margin:4px 0 0;font-size:12.5px;font-weight:900;color:#8a6207;letter-spacing:.06em}
.dg-big{margin:0;font-size:19px;font-weight:900;color:#17397d;line-height:1.6}
.dg-btn{min-height:48px;padding:8px 28px;border-radius:999px;border:2px solid #D4A63C;background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff;font-size:15px;font-weight:900;cursor:pointer}
.dg-btn:disabled{opacity:.6;cursor:default}
.dg-btn.sub{background:#f4f7ff;color:#17397d;border-color:#b9cdf6;font-size:13px;min-height:42px;padding:6px 18px}
.dg-note{margin:0;font-size:11.5px;font-weight:700;color:#66728e;line-height:1.7}
.dg-err{padding:8px 12px;border-radius:12px;background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;font-size:12.5px;font-weight:800}
.dg-empty{margin:0;padding:12px;border-radius:12px;background:#f1f4fa;color:#66728e;font-size:13px;font-weight:800;text-align:center;line-height:1.7}
.dg-sum{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dg-sum div{background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:16px;padding:10px 8px;display:grid;gap:2px;text-align:center;box-shadow:0 3px 0 rgba(160,125,45,.2),0 6px 14px rgba(30,60,130,.12)}
.dg-sum span{font-size:12px;font-weight:900;color:#8a6207}
.dg-sum b{font-size:30px;font-weight:900;color:#2455B8;line-height:1.1}
.dg-sum small{font-size:12px;margin-left:2px;color:#44506e}
.dg-top{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.dg-top li{display:grid;grid-template-columns:26px minmax(0,38%) 1fr auto;align-items:center;gap:8px;background:#fff;border:1.5px solid #e3e9f5;border-radius:12px;padding:7px 10px}
.dg-top em{font-style:normal;width:24px;height:24px;border-radius:50%;background:#e3e9f5;color:#44506e;font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center}
.dg-top span{font-size:15px;font-weight:900;color:#19356A;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dg-top i{height:10px;border-radius:999px;background:#e9edf5;overflow:hidden}
.dg-top u{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#7fa6ec,#2455B8)}
.dg-top b{font-size:15px;font-weight:900;color:#2455B8;min-width:44px;text-align:right}
.dg-top small{font-size:10.5px;margin-left:1px;color:#66728e}
.dg-top li.hi{border-color:#D4A63C;background:#fffaf0}
.dg-top li.hi em{background:linear-gradient(180deg,#F5DC91,#D4A63C);color:#3d2a00}
.dg-top li.hi span{font-size:17px}
.dg-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dg-two>div{background:#fff;border:1.5px solid #e3e9f5;border-radius:12px;padding:8px 10px;display:grid;gap:4px;align-content:start}
.dg-two h3{margin:0 0 2px;font-size:12px}
.dg-two h3.up{color:#0c7a55}.dg-two h3.dn{color:#66728e}
.dg-two p{margin:0;display:flex;justify-content:space-between;gap:6px;font-size:13.5px;font-weight:900;color:#19356A}
.dg-two p span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dg-two p b{flex:none;font-size:11px;font-weight:800;color:#8a93a6}
.dg-two p.n{color:#b5bdcc;font-weight:700}
.dg-months{display:grid;grid-template-columns:repeat(12,1fr);gap:3px;align-items:end}
.dg-months div{display:grid;justify-items:center;gap:2px}
.dg-months i{display:flex;align-items:flex-end;width:100%;max-width:26px;height:72px;background:#eef1f7;border-radius:6px;overflow:hidden}
.dg-months u{display:block;width:100%;background:linear-gradient(180deg,#7fa6ec,#2455B8);border-radius:6px 6px 0 0}
.dg-months b{font-size:11px;font-weight:900;color:#2455B8}
.dg-months span{font-size:9.5px;font-weight:800;color:#8a93a6;white-space:nowrap}
.dg-head{margin:0;text-align:center;font-size:18px;font-weight:900;color:#17397d;line-height:1.6;background:linear-gradient(180deg,#fff6d8,#f3dc95);border:2px solid #D4A63C;border-radius:14px;padding:10px 12px}
.dg-say{margin:0;font-size:14px;font-weight:700;color:#19356A;line-height:1.8;background:#fff;border:1.5px solid #e3e9f5;border-radius:12px;padding:10px 12px}
.dg-ul{margin:0;padding:0 0 0 18px;display:grid;gap:4px;font-size:14px;font-weight:800;color:#19356A;line-height:1.7}
.dg-adv{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.dg-adv li{display:flex;gap:10px;align-items:flex-start;background:#fff;border:2px solid #D4A63C;border-radius:12px;padding:9px 12px;font-size:14.5px;font-weight:800;color:#19356A;line-height:1.7}
.dg-adv li.lg{align-items:flex-start}
.dg-adv li.lg div{flex:1;min-width:0;display:grid;gap:5px}
.dg-adv li.lg b{font-size:16px;font-weight:900;color:#17397d}
.dg-adv li.lg p{margin:0;font-size:13.5px;font-weight:700;color:#3a4256;line-height:1.65;display:grid;grid-template-columns:58px 1fr;gap:6px}
.dg-adv li.lg p span{font-size:10.5px;font-weight:900;color:#66728e;background:#eef1f7;border-radius:999px;text-align:center;align-self:start;margin-top:2px;padding:1px 0}
.dg-adv li.lg p.do{font-weight:900;color:#19356A}
.dg-adv li.lg p.do span{background:linear-gradient(180deg,#F5DC91,#D4A63C);color:#3d2a00}
.dg-adv em{flex:none;font-style:normal;width:24px;height:24px;margin-top:1px;border-radius:50%;background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff;font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center}
.dg-q{background:#fff6d8;border:2px solid #D4A63C;border-radius:14px;padding:10px 12px;display:grid;gap:2px}
.dg-q span{font-size:11px;font-weight:900;color:#8a6207;letter-spacing:.06em}
.dg-q b{font-size:16px;font-weight:900;color:#19356A;line-height:1.6}
.dg-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:rgba(255,252,242,.94);border:1.5px solid #ead9a8;border-radius:16px;padding:8px 14px;font-size:11.5px;font-weight:800;color:#66728e}
.dg-nav{position:fixed;left:0;bottom:0;width:100%;max-width:100vw;box-sizing:border-box;z-index:50;display:flex;height:calc(86px + env(safe-area-inset-bottom));padding:0 10px calc(10px + env(safe-area-inset-bottom));overflow:hidden}
.dg-nav .band{position:absolute;inset:6px 8px calc(8px + env(safe-area-inset-bottom));background:url(/home/nav_bar.webp);background-size:100% 100%;pointer-events:none}
.dg-nav button{position:relative;z-index:1;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;padding-bottom:calc(17px + env(safe-area-inset-bottom));background:transparent;border:none;cursor:pointer;color:#fff;text-shadow:0 1px 2px rgba(70,40,10,.7);-webkit-tap-highlight-color:transparent}
.dg-nav .lbl{font-size:10.5px;font-weight:800}
`;
