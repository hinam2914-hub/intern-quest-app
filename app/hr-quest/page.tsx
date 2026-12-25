"use client";
// 年間人事クエスト。1〜12月を一覧で見て、今月の進み具合と、過ぎた月の結果を見返す画面。
// ・中身（月ごとのテーマ・クエスト）は、管理者がこの画面から入れる。入っていない月は「準備中」と出す（中身を勝手に作らない）。
// ・達成の印は、管理者がつける。「本人が報告できる」クエストは、本人の報告で「承認待ち」になり、管理者が承認して達成になる。ポイントは一切付けない。
// ・表：hr_quest_months / hr_quest_items / hr_quest_marks（hr_quest_20261215.sql ＋ hr_quest2_20261215.sql）。書けるのは管理者だけ（サーバー側で確認）。
// ・印は、本人と管理者にだけ見える。背景・題字・ナビは、ホームや年間大会スケジュールと同じ今ある素材。
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

/** theme＝イベント名、category＝分類（短い）、summary＝実施内容 */
type MonthRow = { year: number; month: number; theme: string | null; goal1: string | null; goal2: string | null; category?: string | null; summary?: string | null };
type Item = { id: string; year: number; month: number; title: string; kind: "join" | "do"; sort: number; detail: string | null; deadline: string | null; link: string | null; self_report: boolean };
type Mark = { item_id: string; user_id: string; done: boolean; status: string; note: string | null; comment: string | null };
// つなぎ先に選べるのは、アプリに今ある画面だけ
const LINKS: { path: string; label: string }[] = [
    { path: "/goals", label: "年間目標（書く・投票する）" }, { path: "/diagnosis", label: "今年の日報診断" }, { path: "/learn", label: "学習コンテンツ" }, { path: "/tests", label: "テスト" }, { path: "/challenge", label: "チャレンジ" }, { path: "/recruit", label: "メンツナ報告（HRキャンペーン）" },
    { path: "/training", label: "思考力・計画力トレーニング" }, { path: "/skill-board", label: "SKILL WORLD" }, { path: "/report", label: "日報" }, { path: "/thanks", label: "サンキュー" },
    { path: "/mentor-report", label: "メンター報告" }, { path: "/es", label: "ES" }, { path: "/roadmap", label: "ロードマップ" }, { path: "/mtg-report", label: "MTGレポート" },
];
const fmtDay = (d: string | null) => d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "";
type Person = { id: string; name: string };
const KIND = { join: { yes: "参加", no: "未参加" }, do: { yes: "実施", no: "未実施" } } as const;

/** 月ごとのイメージ画像（ChatGPTの素材。縮小と圧縮だけ）。文字も画像に入っているので、そのまま出す。無い月は今までどおりの帯 */
const MONTH_IMG: Record<string, string> = { "2027-1": "/hrquest/m_2027_01.webp" };

export default function HrQuestPage() {
    const router = useRouter();
    const now = useMemo(() => new Date(Date.now() + 9 * 3600 * 1000), []);
    const curY = now.getUTCFullYear(), curM = now.getUTCMonth() + 1;
    const [year, setYear] = useState(curY);   // 開いたときは今年。来年は上のボタンで切りかえる
    const [open, setOpen] = useState<number | null>(null);
    const [uid, setUid] = useState("");
    const [isAdmin, setIsAdmin] = useState(false);
    const [ready, setReady] = useState<boolean | null>(null);
    const [months, setMonths] = useState<MonthRow[]>([]);
    const [items, setItems] = useState<Item[]>([]);
    const [marks, setMarks] = useState<Mark[]>([]);
    const [edit, setEdit] = useState(false);
    const [th, setTh] = useState("");
    const [cat, setCat] = useState(""); const [sum, setSum] = useState("");
    const [nt, setNt] = useState(""); const [nk, setNk] = useState<"join" | "do">("do");
    const [nd, setNd] = useState(""); const [ndl, setNdl] = useState(""); const [nl, setNl] = useState(""); const [ns, setNs] = useState(false);
    const [repItem, setRepItem] = useState<Item | null>(null); const [repText, setRepText] = useState("");
    const [markItem, setMarkItem] = useState<Item | null>(null);
    const [people, setPeople] = useState<Person[]>([]);
    const [allMarks, setAllMarks] = useState<Record<string, Mark>>({});
    const [q, setQ] = useState("");
    const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);

    const load = useCallback(async (me: string, y: number) => {
        const [m, it] = await Promise.all([
            supabase.from("hr_quest_months").select("*").eq("year", y),
            supabase.from("hr_quest_items").select("id, year, month, title, kind, sort, detail, deadline, link, self_report").eq("year", y).order("sort").order("created_at"),
        ]);
        if (m.error || it.error) { setReady(false); return; }
        const list = (it.data ?? []) as Item[];
        const mk = list.length ? await supabase.from("hr_quest_marks").select("item_id, user_id, done, status, note, comment").eq("user_id", me).in("item_id", list.map((i) => i.id)) : { data: [] as Mark[] };
        setMonths((m.data ?? []) as MonthRow[]); setItems(list); setMarks((mk.data ?? []) as Mark[]); setReady(true);
    }, []);

    useEffect(() => { (async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { router.push("/login"); return; }
        setUid(user.id);
        setIsAdmin((process.env.NEXT_PUBLIC_ADMIN_EMAILS || "").split(",").map((e) => e.trim()).filter(Boolean).includes(user.email || ""));
    })(); }, [router]);
    useEffect(() => { if (uid) load(uid, year); }, [uid, year, load]);
    useEffect(() => { if (ready && open === null && year === curY) setOpen(curM); }, [ready, open, year, curY, curM]);

    const monthOf = (m: number) => months.find((r) => r.month === m);
    const itemsOf = (m: number) => items.filter((i) => i.month === m);
    const markOf = (id: string) => marks.find((k) => k.item_id === id);
    const doneOf = (id: string) => !!markOf(id)?.done;
    const stateOf = (m: number) => year < curY || (year === curY && m < curM) ? "past" : year === curY && m === curM ? "now" : "future";

    const openMonth = (m: number) => { setOpen(m); setEdit(false); setErr(""); const r = monthOf(m); setTh(r?.theme ?? ""); setCat(r?.category ?? ""); setSum(r?.summary ?? ""); };
    const fail = (msg: string) => { setBusy(false); setErr("保存できませんでした：" + msg + "（管理者として登録されていない可能性があります）"); };
    const saveGoals = async () => {
        if (busy || open === null) return; setBusy(true); setErr("");
        const { error } = await supabase.from("hr_quest_months").upsert({ year, month: open, theme: th.trim() || null, category: cat.trim() || null, summary: sum.trim() || null, updated_at: new Date().toISOString() }, { onConflict: "year,month" });
        if (error) return fail(error.message);
        await load(uid, year); setBusy(false);
    };
    const addItem = async () => {
        if (busy || open === null || !nt.trim()) return; setBusy(true); setErr("");
        const { error } = await supabase.from("hr_quest_items").insert({ year, month: open, title: nt.trim(), kind: nk, sort: itemsOf(open).length, detail: nd.trim() || null, deadline: ndl || null, link: nl || null, self_report: ns });
        if (error) return fail(error.message);
        setNt(""); setNd(""); setNdl(""); setNl(""); setNs(false); await load(uid, year); setBusy(false);
    };
    const delItem = async (it: Item) => {
        if (busy || !window.confirm(`「${it.title}」を消します。付けた印も消えます。よろしいですか？`)) return; setBusy(true); setErr("");
        const { error } = await supabase.from("hr_quest_items").delete().eq("id", it.id);
        if (error) return fail(error.message);
        await load(uid, year); setBusy(false);
    };
    const openMarks = async (it: Item) => {
        setMarkItem(it); setQ(""); setErr("");
        const [p, k] = await Promise.all([
            supabase.from("profiles").select("id, name").eq("is_active", true).order("name"),
            supabase.from("hr_quest_marks").select("item_id, user_id, done, status, note, comment").eq("item_id", it.id),
        ]);
        setPeople((p.data ?? []) as Person[]);
        const map: Record<string, Mark> = {}; (k.data ?? []).forEach((r: any) => { map[r.user_id] = r as Mark; }); setAllMarks(map);
    };
    // 管理者が印をつける／外す。ok=true で達成、false で外す（comment があれば差し戻し）
    const setMark = async (p: Person, ok: boolean, comment?: string) => {
        if (!markItem) return; const prev = allMarks[p.id];
        const row: Mark = { item_id: markItem.id, user_id: p.id, done: ok, status: ok ? "done" : comment ? "rejected" : "none", note: prev?.note ?? null, comment: ok ? null : comment ?? null };
        setAllMarks((s) => ({ ...s, [p.id]: row }));
        const { error } = await supabase.from("hr_quest_marks").upsert({ ...row, updated_at: new Date().toISOString(), updated_by: uid }, { onConflict: "item_id,user_id" });
        if (error) { setAllMarks((s) => { const n = { ...s }; if (prev) n[p.id] = prev; else delete n[p.id]; return n; }); setErr("保存できませんでした：" + error.message); return; }
        if (p.id === uid) load(uid, year);
    };
    const toggle = (p: Person) => setMark(p, !allMarks[p.id]?.done);
    const reject = (p: Person) => { const c = window.prompt(`${p.name}さんに伝えるひとこと（差し戻しの理由）`); if (c && c.trim()) setMark(p, false, c.trim().slice(0, 200)); };
    // 本人の報告。承認待ちになるだけ（達成にするのは管理者）
    const sendReport = async () => {
        if (busy || !repItem || !repText.trim()) return; setBusy(true); setErr("");
        const { error } = await supabase.rpc("hr_quest_report", { p_item: repItem.id, p_note: repText.trim() });
        setBusy(false);
        if (error) { setErr("報告できませんでした：" + error.message); return; }
        setRepItem(null); setRepText(""); await load(uid, year);
    };
    const stOf = (it: Item, st: string) => { const k = markOf(it.id); const lb = KIND[it.kind] ?? KIND.do;
        if (k?.done) return { cls: "ok", label: it.self_report ? "達成" : lb.yes };
        if (k?.status === "pending") return { cls: "pend", label: "承認待ち" };
        if (st === "future") return { cls: "wait", label: "これから" };
        if (k?.status === "rejected") return { cls: "ng", label: "差し戻し" };
        return { cls: "ng", label: it.self_report ? "未提出" : lb.no }; };

    const cur = open !== null ? monthOf(open) : undefined;
    const curItems = open !== null ? itemsOf(open) : [];
    const curState = open !== null ? stateOf(open) : "future";
    const curDone = curItems.filter((i) => doneOf(i.id)).length;
    const pendings = people.filter((p) => allMarks[p.id]?.status === "pending");

    return (
        <main className="hq-root">
            <style>{CSS}</style>
            <div className="hq-col">
                <button className="hq-back" onClick={() => router.push("/menu")}>← メニュー</button>
                <header className="hq-title"><img src="/home/title_plate.webp" alt="" /><div><small>INTERN QUEST {year}</small><h1>年間人事クエスト</h1></div></header>
                <p className="hq-lead">1年のあいだに取り組むことの一覧です。今月の進み具合と、過ぎた月の結果を見返せます。</p>
                <div className="hq-years">{[curY, curY + 1].map((y) => <button key={y} className={y === year ? "on" : ""} onClick={() => { setYear(y); setOpen(null); setEdit(false); }}>{y}年</button>)}</div>

                {ready === false && <div className="hq-panel"><p className="hq-empty">この機能は準備中です。（データの置き場所がまだ作られていません）</p></div>}

                {ready && <div className="hq-grid">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => { const st = stateOf(m); const its = itemsOf(m); const r = monthOf(m); const done = its.filter((i) => doneOf(i.id)).length; const has = its.length > 0 || !!r?.theme; return (
                        <button key={m} className={"hq-m " + st + (open === m ? " sel" : "")} onClick={() => openMonth(m)}>
                            <span className="n">{m}<small>月</small></span>
                            {st === "now" && <em>今月</em>}{st === "past" && <em className="g">終了</em>}
                            {(r?.category || r?.theme) && <span className="th">{r?.category || r?.theme}</span>}
                            {!has ? <span className="s tbd">準備中</span>
                                : its.length === 0 ? <span className="s">クエストは準備中</span>
                                : st === "future" ? <span className="s">クエスト {its.length}件</span>
                                : <span className={"s " + (done === its.length ? "ok" : "ng")}>{done} / {its.length} 達成</span>}
                        </button>
                    ); })}
                </div>}

                {ready && open !== null && <section className="hq-panel">
                    <div className="hq-ph"><h2>{open}月{curState === "now" && <em>今月</em>}{curState === "past" && <em className="g">終了</em>}</h2>
                        {isAdmin && <button className="hq-edit" onClick={() => { setEdit(!edit); setErr(""); }}>{edit ? "編集を終わる" : "編集する（管理者）"}</button>}</div>
                    {!edit && MONTH_IMG[`${year}-${open}`] && <div className="hq-hero"><img src={MONTH_IMG[`${year}-${open}`]} alt={`${open}月の人事クエスト ${cur?.theme ?? ""}`} /></div>}
                    {!edit && cur?.theme && (cur.category || cur.summary || !MONTH_IMG[`${year}-${open}`]) && <div className="hq-theme">
                        {cur.category && <em>{cur.category}</em>}
                        <b>{cur.theme}</b>
                        {cur.summary && <p>{cur.summary}</p>}
                    </div>}
                    {!edit && curItems.length > 0 && curState !== "future" && <div className="hq-bar"><span>達成状況</span><i><u style={{ width: `${Math.round(curDone / curItems.length * 100)}%` }} /></i><b>{curDone}/{curItems.length}</b></div>}
                    {err && <div className="hq-err">{err}</div>}

                    {edit && <div className="hq-form">
                        <input value={th} onChange={(e) => setTh(e.target.value)} placeholder="イベント名" maxLength={80} />
                        <input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="分類（例：目標設定）" maxLength={20} />
                        <input value={sum} onChange={(e) => setSum(e.target.value)} placeholder="実施内容（例：年間目標の設定、匿名投票）" maxLength={80} />
                        <button onClick={saveGoals} disabled={busy}>保存</button>
                    </div>}
                    {!edit && !cur?.theme && curItems.length === 0 && <p className="hq-empty" style={{ marginTop: 10 }}>準備中です。決まったら、ここに出ます。</p>}

                    <h3>クエスト</h3>
                    {curItems.length === 0 && !edit && cur?.theme && <p className="hq-empty">クエストは準備中です。決まったら、ここに出ます。</p>}
                    <ul className="hq-list">
                        {curItems.map((it) => { const v = stOf(it, curState); const k = markOf(it.id); return (
                            <li key={it.id} className={v.cls}>
                                <div className="mn"><span className="t">{it.title}</span>
                                    {edit ? <span className="ops"><button onClick={() => openMarks(it)}>印・承認</button><button className="del" onClick={() => delItem(it)}>消す</button></span>
                                        : <span className="st">{v.label}</span>}</div>
                                {(it.detail || it.deadline) && <p className="dt">{it.deadline && <b>締切 {fmtDay(it.deadline)}</b>}{it.detail}</p>}
                                {!edit && k?.status === "rejected" && k.comment && <p className="cm">管理者から：{k.comment}</p>}
                                {!edit && (it.link || (it.self_report && !k?.done && curState !== "future")) && <div className="ac">
                                    {it.link && <button onClick={() => router.push(it.link!)}>{LINKS.find((l) => l.path === it.link)?.label ?? "この画面"}へ →</button>}
                                    {it.self_report && !k?.done && curState !== "future" && <button className="rp" onClick={() => { setRepItem(it); setRepText(k?.note ?? ""); setErr(""); }}>{k?.status === "pending" ? "報告を書き直す" : "報告する"}</button>}
                                </div>}
                            </li>
                        ); })}
                    </ul>
                    {edit && <div className="hq-form">
                        <input value={nt} onChange={(e) => setNt(e.target.value)} placeholder="クエストの名前（例：全体MTG）" maxLength={60} />
                        <select value={nk} onChange={(e) => setNk(e.target.value as "join" | "do")}><option value="do">実施／未実施</option><option value="join">参加／未参加</option></select>
                        <input value={nd} onChange={(e) => setNd(e.target.value)} placeholder="達成条件・やること（なくてもよい）" maxLength={200} style={{ flexBasis: "100%" }} />
                        <label className="lb">締切<input type="date" value={ndl} onChange={(e) => setNdl(e.target.value)} /></label>
                        <select value={nl} onChange={(e) => setNl(e.target.value)}><option value="">つなぎ先：なし</option>{LINKS.map((l) => <option key={l.path} value={l.path}>つなぎ先：{l.label}</option>)}</select>
                        <label className="lb ck"><input type="checkbox" checked={ns} onChange={(e) => setNs(e.target.checked)} />本人が報告できる（承認して達成）</label>
                        <button onClick={addItem} disabled={busy || !nt.trim()}>クエストを足す</button>
                    </div>}
                    {!edit && curItems.length > 0 && <p className="hq-note">達成の印は管理者がつけます。「報告する」があるクエストは、報告すると承認待ちになります。自分の印は、自分と管理者にだけ見えます。</p>}
                </section>}
            </div>

            {markItem && <div className="hq-ov" onClick={() => setMarkItem(null)}><div className="hq-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="hq-ph"><h2>{markItem.title}</h2><button className="hq-edit" onClick={() => setMarkItem(null)}>閉じる</button></div>
                <p className="hq-note">達成した人に印をつけます。押すたびに保存されます。（{Object.values(allMarks).filter((k) => k.done).length} / {people.length}人）</p>
                {err && <div className="hq-err">{err}</div>}
                {pendings.length > 0 && <div className="hq-pend"><b>承認待ち {pendings.length}件</b>
                    {pendings.map((p) => <div key={p.id}><span><strong>{p.name}</strong>{allMarks[p.id]?.note}</span><button onClick={() => setMark(p, true)}>承認</button><button className="del" onClick={() => reject(p)}>差し戻す</button></div>)}
                </div>}
                <input className="hq-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="名前でさがす" />
                <div className="hq-people">{people.filter((p) => !q.trim() || (p.name || "").includes(q.trim())).map((p) => (
                    <button key={p.id} className={allMarks[p.id]?.done ? "on" : ""} onClick={() => toggle(p)}><i>{allMarks[p.id]?.done ? "✓" : ""}</i>{p.name || "（名前なし）"}</button>
                ))}</div>
            </div></div>}

            {repItem && <div className="hq-ov" onClick={() => setRepItem(null)}><div className="hq-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="hq-ph"><h2>{repItem.title}</h2><button className="hq-edit" onClick={() => setRepItem(null)}>閉じる</button></div>
                {repItem.detail && <p className="hq-note">{repItem.detail}</p>}
                {err && <div className="hq-err">{err}</div>}
                <textarea className="hq-ta" value={repText} onChange={(e) => setRepText(e.target.value)} placeholder="やったことを書いてください（いつ・何を）" maxLength={500} />
                <div className="hq-form"><button onClick={sendReport} disabled={busy || !repText.trim()}>報告する（承認待ちになります）</button></div>
            </div></div>}

            <div className="hq-nav">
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
.hq-root{position:relative;min-height:100vh;background:#eaf2fd;padding:0 0 120px;color:#19356A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.hq-root::before{content:"";position:fixed;inset:0;background:url(/home/bg_mobile.webp) center top/cover no-repeat;z-index:0;pointer-events:none}
@media(min-width:900px){.hq-root::before{background-image:url(/home/bg_pc.webp)}}
.hq-root button,.hq-root input,.hq-root select{font-family:inherit}
.hq-col{position:relative;z-index:1;max-width:860px;margin:0 auto;padding:12px 12px 0;display:grid;gap:12px;box-sizing:border-box}
.hq-back{justify-self:start;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;border-radius:999px;padding:6px 14px;cursor:pointer;font-size:13px}
.hq-title{position:relative;width:min(100%,460px);margin:-2px auto 0;aspect-ratio:1200/321}
.hq-title img{position:absolute;inset:0;width:100%;height:100%}
.hq-title div{position:absolute;inset:27% 12% 14%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 2px 3px rgba(8,22,66,.6)}
.hq-title small{font-size:clamp(7.5px,2vw,10px);font-weight:800;letter-spacing:.2em;line-height:1.1}
.hq-title h1{margin:0;font-size:clamp(17px,5.2vw,25px);font-weight:900;letter-spacing:.06em;line-height:1.2;white-space:nowrap}
.hq-lead{margin:-4px auto 0;background:rgba(255,252,242,.94);border:1.5px solid #ead9a8;border-radius:16px;padding:6px 16px;font-size:12.5px;font-weight:800;color:#44506e;line-height:1.6;text-align:center}
.hq-years{display:flex;gap:8px;justify-content:center}
.hq-years button{min-height:40px;padding:6px 20px;border-radius:999px;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;font-size:14px;cursor:pointer}
.hq-years button.on{background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff}
.hq-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
@media(min-width:620px){.hq-grid{grid-template-columns:repeat(4,1fr)}}
@media(min-width:860px){.hq-grid{grid-template-columns:repeat(6,1fr)}}
.hq-m{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:100px;min-width:0;padding:10px 4px 8px;background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:16px;color:#19356A;cursor:pointer;box-shadow:0 3px 0 rgba(160,125,45,.2),0 6px 14px rgba(30,60,130,.12)}
.hq-m.now{border-color:#D4A63C;border-width:3px;box-shadow:0 0 0 3px rgba(245,220,145,.7),0 3px 0 rgba(160,125,45,.25)}
.hq-m.sel{background:linear-gradient(180deg,#eef4ff,#dbe7ff);border-color:#2455B8}
.hq-m .n{font-size:26px;font-weight:900;color:#2455B8;line-height:1}
.hq-m .n small{font-size:12px;margin-left:1px}
.hq-m em,.hq-ph h2 em{font-style:normal;font-size:10.5px;font-weight:900;background:linear-gradient(180deg,#F5DC91,#D4A63C);color:#3d2a00;border-radius:999px;padding:1px 9px}
.hq-m em.g,.hq-ph h2 em.g{background:#eef1f7;color:#66728e}
.hq-m em{position:absolute;right:5px;top:5px}
.hq-m .th{font-size:9.5px;font-weight:900;color:#8a6207;line-height:1.2;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 2px}
.hq-m .s{font-size:11px;font-weight:900;color:#44506e;border-radius:999px;padding:2px 8px;background:#f1f4fa}
.hq-m .s.tbd{color:#8a93a6}
.hq-m .s.ok{background:#fff3cf;color:#6e4a00;border:1.5px solid #D4A63C}
.hq-m .s.ng{background:#d92d20;color:#fff}
.hq-panel{background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:20px;padding:14px;box-shadow:0 4px 0 rgba(160,125,45,.2),0 10px 22px rgba(30,60,130,.14)}
.hq-ph{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.hq-ph h2{margin:0;font-size:22px;font-weight:900;color:#2455B8;display:flex;align-items:center;gap:8px}
.hq-edit{min-height:36px;padding:4px 14px;border-radius:999px;border:2px solid #b9cdf6;background:#f4f7ff;color:#17397d;font-size:12.5px;font-weight:900;cursor:pointer}
.hq-panel h3{margin:16px 0 8px;font-size:14px;font-weight:900;color:#fff;background:linear-gradient(180deg,#3b70d4,#1d3f96);border:1.5px solid #e2bf63;border-radius:10px;padding:5px 12px}
.hq-goals{display:grid;gap:8px}
@media(min-width:620px){.hq-goals{grid-template-columns:1fr 1fr}}
.hq-goals div{background:#fff;border:2px solid #D4A63C;border-radius:14px;padding:10px 12px;display:grid;gap:3px}
.hq-goals span{font-size:11px;font-weight:900;color:#8a6207;letter-spacing:.08em}
.hq-goals b{font-size:15.5px;font-weight:900;color:#19356A;line-height:1.45}
.hq-empty{margin:0;padding:12px;border-radius:12px;background:#f1f4fa;color:#66728e;font-size:13px;font-weight:800;text-align:center}
.hq-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.hq-list li{background:#fff;border:2px solid #d9dfeb;border-radius:14px;padding:10px 12px;display:grid;gap:6px}
.hq-list .mn{display:flex;align-items:center;gap:10px}
.hq-list .t{flex:1;min-width:0;font-size:14.5px;font-weight:800;color:#3a4256;line-height:1.45;overflow-wrap:anywhere}
.hq-list .st{flex-shrink:0;font-size:12.5px;font-weight:900;border-radius:999px;padding:4px 12px;background:#eef1f7;color:#66728e}
.hq-list .dt{margin:0;font-size:12px;font-weight:700;color:#66728e;line-height:1.6;overflow-wrap:anywhere}
.hq-list .dt b{display:inline-block;margin-right:8px;background:#fff3cf;border:1.5px solid #e2bf63;color:#8a6207;font-weight:900;font-size:11px;border-radius:999px;padding:0 8px}
.hq-list .cm{margin:0;font-size:12px;font-weight:800;color:#991b1b;background:#fef2f2;border-radius:10px;padding:6px 10px;overflow-wrap:anywhere}
.hq-list .ac{display:flex;gap:6px;flex-wrap:wrap}
.hq-list .ac button{min-height:38px;padding:4px 14px;border-radius:999px;border:2px solid #b9cdf6;background:#f4f7ff;color:#17397d;font-size:12.5px;font-weight:900;cursor:pointer}
.hq-list .ac .rp{border-color:#D4A63C;background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff}
.hq-list li.ok{border-color:#D4A63C;background:#fffaf0}
.hq-list li.ok .st{background:linear-gradient(180deg,#F5DC91,#D4A63C);color:#3d2a00}
.hq-list li.pend{border-color:#7fa6ec;background:#f4f8ff}
.hq-list li.pend .st{background:#2455B8;color:#fff}
.hq-list li.ng{border-color:#d92d20;border-width:3px;background:#fff1f0}
.hq-list li.ng .st{background:#d92d20;color:#fff;font-size:15px;padding:6px 16px;box-shadow:0 0 0 3px rgba(217,45,32,.22)}
.hq-hero{position:relative;margin-top:8px;border-radius:14px;overflow:hidden;border:2px solid #D4A63C;box-shadow:0 3px 10px rgba(30,60,130,.16)}
.hq-hero img{display:block;width:100%;height:auto}
.hq-theme em{display:inline-block;font-style:normal;font-size:11.5px;letter-spacing:.06em;color:#fff;background:linear-gradient(180deg,#4285E8,#2455B8);border:1.5px solid #D4A63C;border-radius:999px;padding:2px 12px;margin-bottom:4px}
.hq-theme b{display:block;font-size:16.5px;line-height:1.5;letter-spacing:.02em;overflow-wrap:anywhere}
.hq-theme p{margin:5px 0 0;font-size:12.5px;font-weight:800;letter-spacing:0;color:#44506e;line-height:1.6}
.hq-theme{margin-top:8px;text-align:center;font-size:17px;font-weight:900;letter-spacing:.08em;color:#6e4a00;background:linear-gradient(180deg,#fff6d8,#f3dc95);border:2px solid #D4A63C;border-radius:12px;padding:6px 10px}
.hq-bar{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:13px;font-weight:900;color:#44506e}
.hq-bar i{flex:1;height:12px;border-radius:999px;background:#e3e9f5;overflow:hidden;border:1.5px solid #c9d5ee}
.hq-bar u{display:block;height:100%;background:linear-gradient(90deg,#4285E8,#2455B8);border-radius:999px}
.hq-bar b{font-size:18px;color:#2455B8}
.hq-form .lb{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:800;color:#44506e}
.hq-form .lb input[type=date]{flex:0 0 auto;min-width:0}
.hq-form .lb.ck input{flex:0 0 auto;min-width:0;min-height:0;width:20px;height:20px}
.hq-pend{display:grid;gap:6px;background:#f4f8ff;border:2px solid #7fa6ec;border-radius:14px;padding:10px;max-height:34vh;overflow-y:auto}
.hq-pend>b{font-size:13px;font-weight:900;color:#2455B8}
.hq-pend div{display:flex;align-items:center;gap:6px;background:#fff;border-radius:10px;padding:6px 8px}
.hq-pend span{flex:1;min-width:0;font-size:12.5px;font-weight:700;color:#3a4256;line-height:1.5;overflow-wrap:anywhere}
.hq-pend strong{display:block;font-weight:900;color:#19356A}
.hq-pend button{flex-shrink:0;min-height:36px;padding:4px 12px;border-radius:999px;border:2px solid #D4A63C;background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff;font-size:12px;font-weight:900;cursor:pointer}
.hq-pend .del{border-color:#e8a0a0;background:#fff8f8;color:#c04545}
.hq-ta{width:100%;min-height:130px;padding:10px 12px;border-radius:12px;border:2px solid #b9cdf6;background:#fff;color:#19356A;font-size:14px;font-weight:700;line-height:1.6;box-sizing:border-box;resize:vertical;font-family:inherit}
.hq-list .ops{display:flex;gap:6px;flex-shrink:0}
.hq-list .ops button{min-height:36px;padding:4px 12px;border-radius:999px;border:2px solid #b9cdf6;background:#f4f7ff;color:#17397d;font-size:12px;font-weight:900;cursor:pointer}
.hq-list .ops .del{border-color:#e8a0a0;background:#fff8f8;color:#c04545}
.hq-form{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.hq-form input,.hq-form select,.hq-q{flex:1;min-width:160px;min-height:42px;padding:6px 12px;border-radius:12px;border:2px solid #b9cdf6;background:#fff;color:#19356A;font-size:14px;font-weight:700;box-sizing:border-box}
.hq-form select{flex:0 0 auto}
.hq-form button{min-height:42px;padding:6px 18px;border-radius:999px;border:2px solid #D4A63C;background:linear-gradient(180deg,#4285E8,#2455B8);color:#fff;font-size:13.5px;font-weight:900;cursor:pointer}
.hq-form button:disabled{opacity:.5;cursor:default}
.hq-note{margin:10px 0 0;font-size:11.5px;font-weight:700;color:#66728e;line-height:1.6}
.hq-err{margin-top:8px;padding:8px 12px;border-radius:12px;background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;font-size:12.5px;font-weight:800}
.hq-ov{position:fixed;inset:0;z-index:90;background:rgba(10,20,50,.6);display:flex;align-items:flex-end;justify-content:center}
@media(min-width:620px){.hq-ov{align-items:center}}
.hq-sheet{width:100%;max-width:560px;max-height:86vh;display:flex;flex-direction:column;gap:8px;background:#FFFCF2;border:3px solid #D4A63C;border-radius:22px 22px 0 0;padding:16px;box-sizing:border-box}
@media(min-width:620px){.hq-sheet{border-radius:22px}}
.hq-q{flex:0 0 auto;width:100%}
.hq-people{flex:1;min-height:120px;overflow-y:auto;display:grid;grid-template-columns:1fr 1fr;gap:6px;align-content:start;padding:2px}
.hq-people button{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 10px;border-radius:12px;border:2px solid #d9dfeb;background:#fff;color:#3a4256;font-size:13.5px;font-weight:800;cursor:pointer;text-align:left}
.hq-people button i{flex-shrink:0;width:22px;height:22px;border-radius:6px;border:2px solid #b9cdf6;font-style:normal;display:flex;align-items:center;justify-content:center;font-size:14px;color:#fff}
.hq-people button.on{border-color:#D4A63C;background:#fffaf0}
.hq-people button.on i{background:#2455B8;border-color:#2455B8}
.hq-nav{position:fixed;left:0;bottom:0;width:100%;max-width:100vw;box-sizing:border-box;z-index:50;display:flex;height:calc(86px + env(safe-area-inset-bottom));padding:0 10px calc(10px + env(safe-area-inset-bottom));overflow:hidden}
.hq-nav .band{position:absolute;inset:6px 8px calc(8px + env(safe-area-inset-bottom));background:url(/home/nav_bar.webp);background-size:100% 100%;pointer-events:none}
.hq-nav button{position:relative;z-index:1;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;padding-bottom:calc(17px + env(safe-area-inset-bottom));background:transparent;border:none;cursor:pointer;color:#fff;text-shadow:0 1px 2px rgba(70,40,10,.7);-webkit-tap-highlight-color:transparent}
.hq-nav .lbl{font-size:10.5px;font-weight:800}
`;
