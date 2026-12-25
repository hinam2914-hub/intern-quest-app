"use client";
// HOMEに出す「今月の人事クエスト」。今月のテーマ・2つの目標・達成状況（進み具合の棒と残りの項目）・次にやることを出す。
// ・中身は年間人事クエスト（/hr-quest）と同じ表を読むだけ。ここでは何も書きこまない。ポイントも付けない。
// ・今月の目標もクエストも入っていないとき、表がまだ無いときは、何も出さない。
// ・未実施・未提出は赤い印で目立たせる。押すと年間人事クエストの画面へ。
// ・絵（題字の板・リボン・枠・状態の印）は ChatGPT 製（public/hrquest/）。こちらでは切り分け・余白切り・圧縮だけ。文字・棒・行の枠はCSS。
// ・クエストごとのアイコンは、絵がまだ無いので出していない（絵文字で代用しない）。
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

// false のあいだは、ホームには看板（題字の板）と「準備中」だけを出す。中身（テーマ・クエスト・達成状況）は出さない。
// 人事クエストを始めるときに true にする。
const HR_QUEST_HOME_READY = false;

type Item = { id: string; title: string; kind: "join" | "do"; self_report: boolean; deadline: string | null; detail: string | null };
const KIND = { join: { yes: "参加", no: "未参加" }, do: { yes: "実施", no: "未実施" } } as const;

export default function HrQuestHomeCard() {
    const router = useRouter();
    const [data, setData] = useState<{ month: number; theme: string; goals: string[]; items: Item[]; st: Record<string, string> } | null>(null);
    useEffect(() => { if (!HR_QUEST_HOME_READY) return; (async () => {
        const { data: { user } } = await supabase.auth.getUser(); if (!user) return;
        const now = new Date(Date.now() + 9 * 3600 * 1000); const y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
        const [mo, it] = await Promise.all([
            supabase.from("hr_quest_months").select("*").eq("year", y).eq("month", m).maybeSingle(),
            supabase.from("hr_quest_items").select("id, title, kind, self_report, deadline, detail").eq("year", y).eq("month", m).order("sort").order("created_at"),
        ]);
        if (mo.error || it.error) return;
        const items = (it.data ?? []) as Item[];
        const goals = [(mo.data as any)?.goal1, (mo.data as any)?.goal2].filter((g) => typeof g === "string" && g.trim()) as string[];
        const theme = String((mo.data as any)?.category || (mo.data as any)?.theme || "").trim();   // リボンは短い「分類」を出す（イベント名は長いので、年間人事クエストのページで見せる）
        if (items.length === 0 && goals.length === 0 && !theme) return;
        const mk = items.length ? await supabase.from("hr_quest_marks").select("item_id, done, status").eq("user_id", user.id).in("item_id", items.map((i) => i.id)) : { data: [] as any[] };
        const st: Record<string, string> = {}; (mk.data ?? []).forEach((k: any) => { st[k.item_id] = k.done ? "done" : k.status; });
        setData({ month: m, theme, goals, items, st });
    })(); }, []);
    if (!HR_QUEST_HOME_READY) return (
        <section className="hrq off" aria-label="今月の人事クエスト（準備中）">
            <style>{CSS}</style>
            <div className="plate"><img src="/hrquest/plate.webp" alt="" width={1100} height={311} /><div><span className="t1">今月の人事クエスト</span><span className="t2">MONTHLY QUEST</span></div></div>
            <div className="pn">
                <div className="bg" aria-hidden><img src="/hrquest/panel_top.webp" alt="" width={1100} height={244} /><i /><img src="/hrquest/panel_bottom.webp" alt="" width={1100} height={185} /></div>
                <div className="in"><p className="soon">準備中です<small>もうすぐ始まります</small></p></div>
            </div>
        </section>
    );
    if (!data) return null;
    const n = data.items.length; const done = data.items.filter((i) => data.st[i.id] === "done").length;
    const next = data.items.find((i) => data.st[i.id] !== "done" && data.st[i.id] !== "pending");
    const MARK = { ok: "/hrquest/st_done.webp", pend: "/hrquest/st_pending.webp", ng: "/hrquest/st_todo.webp" } as const;
    return (
        <section className="hrq" onClick={() => router.push("/hr-quest")} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") router.push("/hr-quest"); }}>
            <style>{CSS}</style>
            <div className="plate"><img src="/hrquest/plate.webp" alt="" width={1100} height={311} /><div><span className="t1">今月の人事クエスト</span><span className="t2">MONTHLY QUEST</span></div></div>
            <div className="pn">
                <div className="bg" aria-hidden><img src="/hrquest/panel_top.webp" alt="" width={1100} height={244} /><i /><img src="/hrquest/panel_bottom.webp" alt="" width={1100} height={185} /></div>
                <div className="in">
                    {data.theme && <div className="rb"><img src="/hrquest/ribbon.webp" alt="" width={800} height={234} /><span className={data.theme.length > 14 ? "s2" : data.theme.length > 9 ? "s1" : ""}>{data.theme}</span></div>}
                    {n > 0 && <div className="bar"><span className="pl">達成状況<b>{done}/{n}</b></span><i><u style={{ width: `${Math.round(done / n * 100)}%` }} /></i></div>}
                    {n > 0 && <ul>
                        {data.items.map((it) => { const v = data.st[it.id]; const lb = KIND[it.kind] ?? KIND.do; const k = v === "done" ? "ok" : v === "pending" ? "pend" : "ng"; return (
                            <li key={it.id} className={k}>
                                <div className="tx"><span className="t">{it.title}</span>{it.detail && <span className="d">{it.detail}</span>}</div>
                                <div className="st"><img src={MARK[k]} alt="" /><span>{k === "ok" ? "達成" : k === "pend" ? "承認待ち" : v === "rejected" ? "差し戻し" : it.self_report ? "未提出" : lb.no}</span></div>
                            </li>
                        ); })}
                    </ul>}
                    {n === 0 && <p className="tbd">今月のクエストは準備中です</p>}
                    {next ? <div className="nx"><span>次にやること</span><b>{next.title}</b><em>›</em></div>
                        : n > 0 && done === n ? <div className="nx all"><b>今月のクエストはすべて達成です</b></div> : null}
                </div>
            </div>
        </section>
    );
}

const CSS = `
.hrq{position:relative;margin:22px 0 0;cursor:pointer;color:#19356A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;container-type:inline-size;-webkit-tap-highlight-color:transparent;text-align:left}
.hrq .plate{position:relative;width:min(88%,520px);margin:0 auto;z-index:2}
.hrq .plate img{display:block;width:100%;height:auto;filter:drop-shadow(0 6px 12px rgba(20,60,50,.3))}
.hrq .plate>div{position:absolute;inset:37% 14% 9%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;pointer-events:none}
.hrq .plate .t1{font-size:clamp(15px,5.4cqw,25px);font-weight:900;letter-spacing:.06em;text-shadow:0 2px 4px rgba(5,45,35,.6);white-space:nowrap}
.hrq .plate .t2{font-size:clamp(7px,1.9cqw,10px);font-weight:800;letter-spacing:.4em;color:#d9f5e8;margin-top:1%}
.hrq .pn{position:relative;margin-top:-9%}
.hrq .bg{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none}
.hrq .bg img{display:block;width:100%;height:auto;flex:none}
.hrq .bg i{flex:1;min-height:0;background:url(/hrquest/panel_mid.webp) center top/100% auto repeat-y;margin:-1px 0}
.hrq .in{position:relative;padding:15% 7% 9%;display:flex;flex-direction:column;gap:10px}
.hrq .rb{position:relative;width:min(96%,470px);margin:0 auto}
.hrq .rb img{display:block;width:100%;height:auto}
.hrq .rb span{position:absolute;inset:38% 18% 25%;display:flex;align-items:center;justify-content:center;font-size:clamp(12px,4cqw,18px);font-weight:900;letter-spacing:.1em;color:#0c7a55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hrq .rb span.s1{font-size:clamp(10px,3.2cqw,15px);letter-spacing:.04em}
.hrq .rb span.s2{font-size:clamp(8px,2.25cqw,12px);letter-spacing:0}
.hrq .bar{display:flex;align-items:center;gap:10px}
.hrq .bar .pl{flex:none;display:flex;align-items:center;gap:8px;background:linear-gradient(180deg,#fffdf4,#f8efdb);border:2px solid #e2bf63;border-radius:999px;padding:4px 14px;font-weight:900;color:#7a5a1a;font-size:clamp(11px,3.3cqw,14px)}
.hrq .bar .pl b{color:#17397d;font-size:1.25em}
.hrq .bar>i{flex:1;height:14px;border-radius:999px;background:#ebe6d8;overflow:hidden;box-shadow:inset 0 1px 3px rgba(90,70,20,.25)}
.hrq .bar u{display:block;height:100%;border-radius:999px;background:linear-gradient(180deg,#2fd08f,#0c9a66);box-shadow:inset 0 2px 0 rgba(255,255,255,.35)}
.hrq ul{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.hrq li{display:flex;align-items:center;gap:8px;background:linear-gradient(180deg,#fffefb,#fbf5e8);border:1.5px solid #ecdcb4;border-radius:999px;padding:7px 12px 7px 18px;box-shadow:0 2px 5px rgba(140,100,30,.12)}
.hrq li .tx{flex:1;min-width:0;display:grid;gap:1px}
.hrq li .t{font-size:clamp(13px,4cqw,17px);font-weight:900;color:#17397d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hrq li .d{font-size:clamp(9.5px,2.7cqw,12px);font-weight:700;color:#8a8f9c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hrq li .st{flex:none;display:flex;align-items:center;gap:5px;font-size:clamp(11px,3.2cqw,14px);font-weight:900}
.hrq li .st img{height:clamp(28px,8.6cqw,40px);width:auto;display:block}
.hrq li.ok .st{color:#9a6a08}
.hrq li.pend .st{color:#17397d}
.hrq li.ng{border-color:#e9a39c;border-width:2px;background:linear-gradient(180deg,#fff8f6,#ffecea)}
.hrq li.ng .st{color:#d92d20;font-size:clamp(12.5px,3.7cqw,16px)}
.hrq.off{cursor:default}
.hrq .soon{margin:0;padding:6px 0 2px;text-align:center;font-size:clamp(16px,5cqw,22px);font-weight:900;color:#17397d;letter-spacing:.08em;display:grid;gap:4px}
.hrq .soon small{font-size:clamp(11px,3.2cqw,14px);font-weight:800;color:#8a8f9c;letter-spacing:.04em}
.hrq .tbd{margin:0;padding:10px;border-radius:14px;background:rgba(255,255,255,.7);color:#8a8f9c;font-size:13px;font-weight:800;text-align:center}
.hrq .nx{display:flex;align-items:center;gap:10px;background:linear-gradient(180deg,#fffdf4,#f8efdb);border:2px solid #e2bf63;border-radius:999px;padding:6px 14px 6px 6px}
.hrq .nx span{flex:none;background:linear-gradient(180deg,#fbe9b0,#f1d27a);border-radius:999px;padding:4px 12px;font-size:clamp(10.5px,3cqw,13px);font-weight:900;color:#6e4a00}
.hrq .nx b{flex:1;min-width:0;font-size:clamp(12.5px,3.7cqw,16px);font-weight:900;color:#17397d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hrq .nx em{font-style:normal;font-weight:900;color:#17397d;font-size:18px}
.hrq .nx.all{justify-content:center;padding:8px 14px}
.hrq .nx.all b{text-align:center}
`;
