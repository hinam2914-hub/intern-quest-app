"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

// 画面の見た目は「天空の王国」（白×ロイヤルブルー×金）。絵はすべて今ある素材（ホームの背景・リボン・紋章・トロフィー・ナビ）の再利用で、
// 枠・文字・数字・ボタンはHTML/CSS。申請・承認・ポイントの決まりは前のまま（見た目と並べ方だけ変えた）。
// メンツナは2種類。普通（DMなどで知り合った人をつないだ）15pt／リファラル（自分の友人・知人をつないだ）30pt。
// どちらも action_type は "mentsuna" のまま保存し、リファラルはメモの先頭に REFERRAL_TAG を付けて区別する（表の形は変えない）。
// 実際に入るポイントは、管理者の承認画面（admin/RecruitTab）が種類から決める。ここの数字は表示用。
const PT = { dm: 3, mentsuna: 15, mentsuna_referral: 30, interview: 30, saiyo_interview: 50, hire: 100 };
const REFERRAL_TAG = "リファラル";
const DM_UNIT = 10;
const CAMPAIGN = { start: "", end: "", host: "人事部 採用チーム" };  // 日程が決まったら start/end に入れる
const RECRUIT_INFO = {
    job: "長期インターン（営業・企画・マーケなど）",
    place: "新宿オフィス / リモート可",
    type: "インターン",
    flow: "DM → カジュアル面談 → 面談 → 最終面談 → 内定",
};

type Progress = { id?: string; action_type: string; count: number; points: number; status: string; note?: string | null; created_at?: string };
type RankRow = { user_id: string; name: string; total: number };
type Req = { id: string; requester_id: string; requester_name: string | null; candidate_note: string | null; status: string; assignee_id: string | null; assignee_name: string | null; created_at: string };

export default function RecruitPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState("");
    const [userName, setUserName] = useState("");
    const [myStats, setMyStats] = useState({ dm: 0, mentsuna: 0, interview: 0, saiyo: 0, hire: 0, points: 0, pending: 0 });
    const [myRows, setMyRows] = useState<Progress[]>([]);
    const [sheet, setSheet] = useState<null | "mentsuna" | "interview" | "saiyo_interview" | "hire" | "dm" | "mine" | "mentor">(null);
    const [rankAll, setRankAll] = useState(false);
    const [ranking, setRanking] = useState<RankRow[]>([]);
    const [requests, setRequests] = useState<Req[]>([]);
    const [dmInput, setDmInput] = useState(10);
    const [candNote, setCandNote] = useState("");
    const [showReqForm, setShowReqForm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState("");

    const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2400); };

    const loadAll = useCallback(async (uid: string) => {
        const { data: mine } = await supabase.from("recruit_progress").select("id, action_type, count, points, status, note, created_at").eq("user_id", uid).order("created_at", { ascending: false });
        setMyRows((mine as Progress[]) || []);
        const agg = { dm: 0, mentsuna: 0, interview: 0, saiyo: 0, hire: 0, points: 0, pending: 0 };
        (mine as Progress[] || []).forEach(r => {
            if (r.status === "pending") { agg.pending += 1; return; }
            if (r.status === "rejected") return;
            if (r.action_type === "dm") agg.dm += r.count;
            if (r.action_type === "mentsuna") agg.mentsuna += r.count;
            if (r.action_type === "interview") agg.interview += r.count;
            if (r.action_type === "saiyo_interview") agg.saiyo += r.count;
            if (r.action_type === "hire") agg.hire += r.count;
            agg.points += r.points;
        });
        setMyStats(agg);

        const { data: all } = await supabase.from("recruit_progress").select("user_id, points, status").eq("status", "approved");
        const map: Record<string, number> = {};
        (all as { user_id: string; points: number }[] || []).forEach(r => { map[r.user_id] = (map[r.user_id] || 0) + r.points; });
        const ids = Object.keys(map);
        let names: Record<string, string> = {};
        if (ids.length > 0) {
            const { data: profs } = await supabase.from("profiles").select("id, name").in("id", ids);
            (profs as { id: string; name: string }[] || []).forEach(p => { names[p.id] = p.name; });
        }
        setRanking(ids.map(id => ({ user_id: id, name: names[id] || "名無し", total: map[id] })).sort((a, b) => b.total - a.total).slice(0, 20));

        const { data: reqs } = await supabase.from("interview_requests").select("*").order("created_at", { ascending: false }).limit(50);
        setRequests((reqs as Req[]) || []);
    }, []);

    useEffect(() => {
        const init = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { router.push("/login"); return; }
            setUserId(user.id);
            const { data: prof } = await supabase.from("profiles").select("name").eq("id", user.id).single();
            setUserName((prof as any)?.name || "");
            await loadAll(user.id);
            setLoading(false);
        };
        init();
    }, [router, loadAll]);

    const awardNow = async (actionType: string, count: number, points: number, note?: string) => {
        if (busy) return;
        setBusy(true);
        try {
            await supabase.from("recruit_progress").insert([{ user_id: userId, action_type: actionType, count, points, note: note || null, status: "approved" }]);
            const { data: pr } = await supabase.from("user_points").select("points").eq("id", userId).single();
            const cur = (pr as any)?.points || 0;
            await supabase.from("user_points").update({ points: cur + points }).eq("id", userId);
            await supabase.from("points_history").insert([{ user_id: userId, change: points, reason: `recruit_${actionType}` }]);
            flash(`+${points}pt 獲得！`);
            await loadAll(userId);
        } catch { flash("エラーが発生しました"); }
        setBusy(false);
    };
    const requestApproval = async (actionType: string, count: number, points: number, note?: string) => {
        if (busy) return;
        setBusy(true);
        try {
            await supabase.from("recruit_progress").insert([{ user_id: userId, action_type: actionType, count, points, note: note || null, status: "pending" }]);
            flash("申請しました！マネージャーの承認待ちです");
            await loadAll(userId);
        } catch { flash("エラーが発生しました"); }
        setBusy(false);
    };

    const recordDM = () => {
        const units = Math.floor(dmInput / DM_UNIT);
        if (units < 1) { flash(`${DM_UNIT}通以上で記録できます`); return; }
        awardNow("dm", dmInput, units * PT.dm, `${dmInput}通 (LINE報告済み)`);
    };

    const postRequest = async () => {
        if (!candNote.trim() || busy) return;
        setBusy(true);
        await supabase.from("interview_requests").insert([{ requester_id: userId, requester_name: userName, candidate_note: candNote.trim(), status: "open" }]);
        setCandNote(""); setShowReqForm(false);
        flash("面談官を募集しました！");
        await loadAll(userId);
        setBusy(false);
    };
    const acceptRequest = async (req: Req) => {
        if (busy) return;
        setBusy(true);
        await supabase.from("interview_requests").update({ status: "assigned", assignee_id: userId, assignee_name: userName, updated_at: new Date().toISOString() }).eq("id", req.id);
        flash("引き受けました！面談後に「面談完了」を押してね");
        await loadAll(userId);
        setBusy(false);
    };
    const completeRequest = async (req: Req) => {
        if (busy) return;
        setBusy(true);
        await supabase.from("interview_requests").update({ status: "done", updated_at: new Date().toISOString() }).eq("id", req.id);
        await requestApproval("interview", 1, PT.interview, "募集経由の面談実施");
        setBusy(false);
    };

    if (loading) return <div style={{ minHeight: "100vh", background: "#eaf2fd", display: "flex", alignItems: "center", justifyContent: "center", color: "#19356A", fontWeight: 800 }}>読み込み中...</div>;

    const cupOn = NEWYEAR_CUP_READY && (() => { const d = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); return d >= "2027-01-01" && d <= "2027-01-31"; })();
    const isRef = (r: Progress) => r.action_type === "mentsuna" && (r.note ?? "").startsWith(REFERRAL_TAG);
    const nameOf = (r: Progress) => isRef(r) ? "リファラルのメンツナ" : ({ dm: "DM", mentsuna: "メンツナ", interview: "面談", saiyo_interview: "採用面談", hire: "入社" } as Record<string, string>)[r.action_type] ?? r.action_type;
    const STATUS: Record<string, string> = { pending: "承認待ち", approved: "承認ずみ", rejected: "見送り" };
    const apply = async (key: string, pt: number, note: string) => { setSheet(null); await requestApproval(key, 1, pt, note); };
    const OTHERS = [
        { key: "interview" as const, img: "/world/sw2/token_practice.webp", label: "面談を報告", long: "面談を実施した", pt: PT.interview },
        { key: "saiyo_interview" as const, img: "/world/sw2/token_es.webp", label: "採用面談を報告", long: "採用面談を行った", pt: PT.saiyo_interview },
        { key: "hire" as const, img: "/world/sw2/fx_flag_blue.webp", label: "入社を報告", long: "入社が決まった", pt: PT.hire },
    ];
    const cur = OTHERS.find((o) => o.key === sheet);
    const shown = rankAll ? ranking : ranking.slice(0, 5);

    return (
        <main className="hr-root">
            <style>{CSS}</style>
            <div className="hr-col">
                <button className="hr-back" onClick={() => router.push("/menu")}>← メニュー</button>

                {/* ===== 題名 ===== */}
                <header className="hr-title">
                    <img src="/mentor/title_ribbon.webp" alt="" />
                    <div><small>HRキャンペーン</small><h1>メンツナ報告</h1></div>
                </header>
                <p className="hr-lead">新しい仲間を王国に迎えよう。</p>

                {/* ===== ニューイヤー杯（期間中だけ。集計の仕組みが入るまでは出さない） ===== */}
                {cupOn && <div className="hr-cup"><img src="/home/nav_trophy.webp" alt="" /><div><b>ニューイヤー杯　アプリ部門 開催中！</b><span>対象の採用活動が大会スコアに反映されます。</span></div></div>}

                {/* ===== あなたの採用スコア ===== */}
                <section className="hr-card hr-score">
                    <div className="sc"><span>あなたの採用スコア</span><b>{myStats.points.toLocaleString()}<i>pt</i></b></div>
                    <button className="pd" onClick={() => setSheet("mine")}><span>承認待ち</span><b>{myStats.pending}<i>件</i></b><em>申請を見る ›</em></button>
                </section>

                {/* ===== 主役：メンツナを報告する ===== */}
                <section className="hr-card hr-main">
                    <img className="em" src="/world/sw2/emblem_life_connect.webp" alt="" />
                    <div className="tx">
                        <h2>メンツナを報告する</h2>
                        <div className="pts"><span>承認で +{PT.mentsuna}pt</span><span className="g">リファラルは +{PT.mentsuna_referral}pt</span></div>
                        <p>メンターとの面談を設定したら、ここから報告しよう。</p>
                    </div>
                    <button className="hr-btn" disabled={busy} onClick={() => setSheet("mentsuna")}>報告する<i>›</i></button>
                </section>

                {/* ===== 採用の道のり（全体像。報告の順番はしばらない） ===== */}
                <section className="hr-road">
                    <span className="hr-ribbon">採用の道のり</span>
                    <div className="st">
                        {[
                            { img: "/home/icon_thanks.webp", l: "DM", v: myStats.dm, u: "通" },
                            { img: "/world/sw2/emblem_life_connect.webp", l: "メンツナ", v: myStats.mentsuna, u: "件" },
                            { img: "/world/sw2/token_practice.webp", l: "面談", v: myStats.interview + myStats.saiyo, u: "件", sub: myStats.saiyo > 0 ? `うち採用面談 ${myStats.saiyo}` : "" },
                            { img: "/world/sw2/fx_flag_blue.webp", l: "入社", v: myStats.hire, u: "件" },
                        ].map((x) => (
                            <div key={x.l} className="s"><div className="pad"><img src={x.img} alt="" /></div><b>{x.l}</b><span>{x.v}<i>{x.u}</i></span>{x.sub && <small>{x.sub}</small>}</div>
                        ))}
                    </div>
                </section>

                {/* ===== そのほかの報告 ===== */}
                <div className="hr-others">
                    {OTHERS.map((o) => (
                        <button key={o.key} className="hr-card hr-o" disabled={busy} onClick={() => setSheet(o.key)}>
                            <img src={o.img} alt="" /><b>{o.label}</b><span className="hr-pt">+{o.pt}pt</span>
                        </button>
                    ))}
                </div>

                <div className="hr-two">
                    {/* ===== 採用ランキング ===== */}
                    <section className="hr-card hr-rank">
                        <h3><img src="/home/nav_trophy.webp" alt="" />採用ランキング <em>TOP {rankAll ? 20 : 5}</em></h3>
                        {ranking.length === 0 && <p className="hr-note">まだ記録がありません。一番乗りを目指そう！</p>}
                        <div className={rankAll ? "list all" : "list"}>
                            {shown.map((r, i) => (
                                <div key={r.user_id} className={"row" + (r.user_id === userId ? " me" : "")}>
                                    <i className={"n n" + (i + 1)}>{i + 1}</i><span>{r.name}{r.user_id === userId && "（あなた）"}</span><b>{r.total.toLocaleString()}<small>pt</small></b>
                                </div>
                            ))}
                        </div>
                        {ranking.length > 5 && <button className="more" onClick={() => setRankAll((v) => !v)}>{rankAll ? "上位5人だけにする" : "ランキングをもっと見る ›"}</button>}
                    </section>

                    <div className="hr-side">
                        <button className="hr-card hr-link" onClick={() => setSheet("dm")}>
                            <img src="/home/icon_thanks.webp" alt="" /><div><b>DM送信数を記録</b><span className="hr-pt">{DM_UNIT}通ごとに +{PT.dm}pt</span></div><i>›</i>
                        </button>
                        <button className="hr-card hr-link" onClick={() => setSheet("mentor")}>
                            <img src="/world/sw2/token_practice.webp" alt="" /><div><b>面談官をやってみる</b><small>採用面談を担当したい人への案内</small></div><i>›</i>
                        </button>
                        <button className="hr-card hr-link" onClick={() => setSheet("mine")}>
                            <img src="/world/sw2/token_es.webp" alt="" /><div><b>自分の申請を見る</b><small>承認待ち {myStats.pending}件</small></div><i>›</i>
                        </button>
                    </div>
                </div>
            </div>

            {/* ===== 下から出るシート（スマホ）／まん中の窓（PC） ===== */}
            {sheet && <div className="hr-ov" onClick={() => setSheet(null)}>
                <div className="hr-sheet" onClick={(e) => e.stopPropagation()}>
                    <button className="x" onClick={() => setSheet(null)} aria-label="閉じる">×</button>

                    {sheet === "mentsuna" && <>
                        <h3>どちらのメンツナですか？</h3>
                        <p className="hr-note">申請すると承認待ちになります。管理者が承認すると、ポイントが入ります。</p>
                        <button className="hr-pick" disabled={busy} onClick={() => apply("mentsuna", PT.mentsuna, "自己申告")}>
                            <img src="/world/sw2/emblem_life_connect.webp" alt="" /><div><b>メンツナ（面談設定）</b><small>DMなどで知り合った人を、メンターとの面談につないだ</small></div><span className="hr-pt">+{PT.mentsuna}pt</span>
                        </button>
                        <button className="hr-pick gold" disabled={busy} onClick={() => apply("mentsuna", PT.mentsuna_referral, `${REFERRAL_TAG}／自己申告`)}>
                            <img src="/world/sw2/emblem_life_give.webp" alt="" /><div><b>リファラルのメンツナ</b><small>自分の友人・知人を紹介して、メンターとの面談につないだ</small></div><span className="hr-pt">+{PT.mentsuna_referral}pt</span>
                        </button>
                    </>}

                    {cur && <>
                        <h3>{cur.long}</h3>
                        <div className="hr-conf"><img src={cur.img} alt="" /><span className="hr-pt big">承認で +{cur.pt}pt</span></div>
                        <p className="hr-note">申請すると承認待ちになります。管理者が承認すると、ポイントが入ります。</p>
                        <button className="hr-btn wide" disabled={busy} onClick={() => apply(cur.key, cur.pt, "自己申告")}>申請する</button>
                    </>}

                    {sheet === "dm" && <>
                        <h3>DM送信数を記録</h3>
                        <p className="hr-note">通常ノルマ20通＋追加{DM_UNIT}通ごとに +{PT.dm}pt（LINE報告済み前提）</p>
                        <div className="hr-dm"><input type="number" value={dmInput} min={DM_UNIT} step={DM_UNIT} onChange={(e) => setDmInput(parseInt(e.target.value) || 0)} /><span>通</span></div>
                        <button className="hr-btn wide" disabled={busy} onClick={() => { recordDM(); setSheet(null); }}>記録する</button>
                    </>}

                    {sheet === "mentor" && <>
                        <h3>面談官を募集中！</h3>
                        <p className="hr-body">採用面談をやってみたい人は、<b>人事まで連絡ください</b>。<br />面談を実施すると <b className="gd">+{PT.interview}pt</b> もらえます！</p>
                    </>}

                    {sheet === "mine" && <>
                        <h3>自分の申請</h3>
                        {myRows.length === 0 && <p className="hr-note">まだ申請がありません。</p>}
                        <div className="hr-mine">
                            {myRows.map((r, i) => (
                                <div key={r.id ?? i} className={"m " + r.status}>
                                    {r.status === "approved" && <img src="/mentor/approved_emblem.webp" alt="" />}
                                    <div><b>{nameOf(r)}{r.action_type === "dm" ? ` ${r.count}通` : ""}</b><small>{(r.created_at ?? "").slice(0, 10)}</small></div>
                                    <span className={"tag " + r.status}>{STATUS[r.status] ?? r.status}</span>
                                    {r.status === "approved" && <span className="hr-pt">+{r.points}pt</span>}
                                </div>
                            ))}
                        </div>
                    </>}
                </div>
            </div>}

            {/* ===== 共通ナビ（ランキングの画面などと同じもの） ===== */}
            <div className="hr-nav">
                <div className="band" />
                {[
                    { key: "home", label: "ホーム", href: "/home" },
                    { key: "ranking", label: "ランキング", href: "/ranking" },
                    { key: "house", label: "おうち", href: "/mypage" },
                    { key: "menu", label: "メニュー", href: "/menu" },
                ].map((t) => (
                    <button key={t.href} onClick={() => router.push(t.href)}>
                        {t.key === "home" && <img src="/home/nav_home_active.webp" alt="" style={{ height: 46, marginBottom: -2, filter: "drop-shadow(0 3px 5px rgba(30,40,90,.4))" }} />}
                        {t.key === "ranking" && <img src="/home/nav_trophy.webp" alt="" style={{ height: 34 }} />}
                        {t.key === "house" && <img src="/home/nav_house.webp" alt="" style={{ height: 30 }} />}
                        {t.key === "menu" && <div style={{ fontSize: 20, lineHeight: "30px" }}>☰</div>}
                        <div className="lbl">{t.label}</div>
                    </button>
                ))}
            </div>

            {toast && <div className="hr-toast">{toast}</div>}
        </main>
    );
}

/** ニューイヤー杯の帯を出すかどうか。大会スコアの集計の仕組みが入ったら true にする（入るまでは「反映されます」と出さない） */
const NEWYEAR_CUP_READY = false;

const CSS = `
.hr-root{position:relative;min-height:100vh;background:#eaf2fd;padding:0 0 120px;color:#19356A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.hr-root::before{content:"";position:fixed;inset:0;background:url(/home/bg_mobile.webp) center top/cover no-repeat;z-index:0;pointer-events:none}
@media(min-width:900px){.hr-root::before{background-image:url(/home/bg_pc.webp)}}
.hr-col{position:relative;z-index:1;max-width:920px;margin:0 auto;padding:12px 12px 0;display:grid;gap:12px;box-sizing:border-box}
.hr-back{justify-self:start;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;border-radius:999px;padding:6px 14px;cursor:pointer;font-size:13px;font-family:inherit}
.hr-title{position:relative;width:min(100%,430px);margin:-4px auto 0;aspect-ratio:1200/371}
.hr-title img{position:absolute;inset:0;width:100%;height:100%}
.hr-title div{position:absolute;left:21%;right:10%;top:30%;bottom:27%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 2px 3px rgba(8,22,66,.6)}
.hr-title small{font-size:clamp(8.5px,2.3vw,11px);line-height:1.1;font-weight:800;letter-spacing:.12em;opacity:.95}
.hr-title h1{margin:0;font-size:clamp(16px,4.9vw,23px);font-weight:900;letter-spacing:.08em;line-height:1.15}
.hr-lead{margin:-10px auto 0;background:rgba(255,252,242,.94);border:1.5px solid #ead9a8;border-radius:999px;padding:5px 18px;font-size:12.5px;font-weight:800;color:#44506e}
.hr-cup{display:flex;align-items:center;gap:10px;background:linear-gradient(180deg,#3a6fd6,#2455B8 60%,#1a3f8e);border:2.5px solid #F5DC91;border-radius:16px;padding:8px 14px;color:#fff;box-shadow:0 4px 0 rgba(20,40,94,.25)}
.hr-cup img{width:40px}
.hr-cup b{display:block;font-size:14.5px;letter-spacing:.04em}
.hr-cup span{font-size:11.5px;color:#dbe7ff;font-weight:700}
.hr-card{position:relative;background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:20px;box-shadow:0 0 0 1px rgba(255,255,255,.9) inset,0 4px 0 rgba(160,125,45,.2),0 10px 22px rgba(30,60,130,.14);box-sizing:border-box;font-family:inherit;color:inherit}
.hr-score{display:grid;grid-template-columns:1fr auto;gap:10px;padding:10px 12px;align-items:stretch}
.hr-score .sc{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 4px;min-width:0}
.hr-score .sc span{font-size:12.5px;font-weight:900;white-space:nowrap}
.hr-score b{font-size:26px;font-weight:900;color:#a8700a;line-height:1}
.hr-score i{font-style:normal;font-size:12px;margin-left:2px;color:#7a5a12}
.hr-score .pd{border:2px solid #e6cf8f;background:#fff;border-radius:14px;padding:6px 12px;display:grid;grid-template-columns:auto auto;gap:0 8px;align-items:center;cursor:pointer;font-family:inherit;color:inherit}
.hr-score .pd span{font-size:12px;font-weight:900}
.hr-score .pd b{font-size:20px;text-align:right}
.hr-score .pd em{grid-column:1/-1;font-style:normal;font-size:10.5px;font-weight:800;color:#2455B8;text-align:right}
.hr-main{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;align-items:center;padding:16px 14px;border-width:3px;border-color:#D4A63C}
.hr-main .em{width:74px;height:auto;filter:drop-shadow(0 4px 4px rgba(20,40,94,.28))}
.hr-main h2{margin:0 0 6px;font-size:clamp(19px,5.6vw,26px);font-weight:900;color:#2455B8;letter-spacing:.03em}
.hr-main p{margin:6px 0 0;font-size:12.5px;font-weight:700;color:#44506e;line-height:1.6}
.hr-main .pts{display:flex;gap:6px;flex-wrap:wrap}
.hr-main .pts span,.hr-pt{display:inline-block;background:linear-gradient(180deg,#fff6d8,#f3dc95);border:1.5px solid #D4A63C;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:900;color:#6e4a00;white-space:nowrap}
.hr-main .pts .g{background:linear-gradient(180deg,#F5DC91,#D4A63C);color:#3d2a00}
.hr-pt.big{font-size:16px;padding:5px 16px}
.hr-main .hr-btn{grid-column:1/-1}
.hr-btn{display:flex;align-items:center;justify-content:center;gap:10px;min-height:52px;border-radius:999px;border:3px solid #F5DC91;background:linear-gradient(180deg,#4285E8,#2455B8 55%,#1a3f8e);color:#fff;font-weight:900;font-size:18px;letter-spacing:.1em;cursor:pointer;font-family:inherit;box-shadow:0 5px 0 rgba(20,40,94,.32),inset 0 2px 0 rgba(255,255,255,.3);padding:0 28px}
.hr-btn i{font-style:normal;font-size:22px;line-height:1}
.hr-btn:disabled{opacity:.5}
.hr-btn.wide{width:100%;margin-top:10px}
@media(min-width:700px){.hr-main{grid-template-columns:auto 1fr auto;padding:20px 24px}.hr-main .em{width:104px}.hr-main .hr-btn{grid-column:auto;min-width:210px}}
.hr-road{position:relative;margin-top:10px;padding:26px 6px 10px;background:rgba(255,255,255,.72);border:2px solid rgba(230,207,143,.9);border-radius:22px}
.hr-ribbon{position:absolute;left:50%;top:-14px;transform:translateX(-50%);background:linear-gradient(180deg,#4285E8,#2455B8);border:2px solid #F5DC91;color:#fff;font-weight:900;font-size:13.5px;padding:4px 22px;border-radius:999px;white-space:nowrap;letter-spacing:.08em;box-shadow:0 3px 0 rgba(20,40,94,.25)}
.hr-road .st{position:relative;display:grid;grid-template-columns:repeat(4,1fr)}
.hr-road .st::before{content:"";position:absolute;left:12.5%;right:12.5%;top:27px;height:8px;border-radius:8px;background:linear-gradient(180deg,#fff,#f1e6c4);border:1.5px solid #D4A63C}
.hr-road .s{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;min-width:0;text-align:center}
.hr-road .pad{width:60px;height:60px;border-radius:50%;background:radial-gradient(circle at 35% 28%,#fff,#eef1f7 70%);border:3px solid #D4A63C;box-shadow:0 4px 0 rgba(160,125,45,.3),inset 0 0 0 2px #fff;display:grid;place-items:center}
.hr-road .pad img{width:40px;height:40px;object-fit:contain}
.hr-road .s b{font-size:13px;font-weight:900;margin-top:4px}
.hr-road .s span{font-size:19px;font-weight:900;color:#2455B8;line-height:1.1}
.hr-road .s i{font-style:normal;font-size:11px;margin-left:1px}
.hr-road .s small{font-size:9.5px;font-weight:800;color:#66728e}
.hr-others{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.hr-o{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px;cursor:pointer;text-align:center}
.hr-o img{width:42px;height:42px;object-fit:contain}
.hr-o b{font-size:clamp(11.5px,3.2vw,15px);font-weight:900;white-space:nowrap}
@media(min-width:700px){.hr-o{flex-direction:row;justify-content:center;gap:12px;padding:14px}}
.hr-two{display:grid;gap:12px}
@media(min-width:900px){.hr-two{grid-template-columns:1fr 1fr;align-items:start}}
.hr-rank{padding:14px}
.hr-rank h3{margin:0 0 8px;display:flex;align-items:center;gap:8px;font-size:16px;font-weight:900}
.hr-rank h3 img{width:30px}
.hr-rank h3 em{font-style:normal;color:#a8700a}
.hr-rank .list.all{max-height:330px;overflow:auto}
.hr-rank .row{display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid #efe6cc;font-size:14.5px;font-weight:900}
.hr-rank .row.me{background:#eaf2ff;border-radius:10px}
.hr-rank .row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hr-rank .row b{font-size:16px}
.hr-rank .row b small{font-size:11px;margin-left:2px}
.hr-rank .n{font-style:normal;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:14px;font-weight:900;color:#19356A;flex:none}
.hr-rank .n1{background:radial-gradient(circle at 35% 30%,#fff3c4,#D4A63C);border:2px solid #a8700a;color:#4a3000}
.hr-rank .n2{background:radial-gradient(circle at 35% 30%,#fff,#b9c2d0);border:2px solid #8b95a6}
.hr-rank .n3{background:radial-gradient(circle at 35% 30%,#ffe3c8,#c98a4e);border:2px solid #9a5f28;color:#4a2a08}
.hr-rank .more{display:block;margin:8px auto 0;border:none;background:none;color:#2455B8;font-weight:900;font-size:13px;cursor:pointer;font-family:inherit}
.hr-side{display:grid;gap:10px}
.hr-link{display:flex;align-items:center;gap:12px;padding:12px 14px;cursor:pointer;text-align:left;width:100%}
.hr-link img{width:44px;height:44px;object-fit:contain;flex:none}
.hr-link div{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;align-items:flex-start}
.hr-link b{font-size:15.5px;font-weight:900}
.hr-link small{font-size:11.5px;font-weight:700;color:#5a6684}
.hr-link>i{font-style:normal;font-size:24px;font-weight:900;color:#D4A63C}
.hr-note{font-size:12.5px;line-height:1.7;color:#4a5774;margin:6px 0}
.hr-ov{position:fixed;inset:0;z-index:80;background:rgba(15,30,70,.45);display:flex;align-items:flex-end;justify-content:center}
.hr-sheet{position:relative;width:100%;max-width:480px;max-height:86vh;overflow:auto;box-sizing:border-box;background:linear-gradient(180deg,#fffefa,#FFFCF2);border:3px solid #D4A63C;border-bottom:none;border-radius:24px 24px 0 0;padding:20px 16px calc(24px + env(safe-area-inset-bottom));color:#19356A}
@media(min-width:700px){.hr-ov{align-items:center}.hr-sheet{border-bottom:3px solid #D4A63C;border-radius:24px}}
.hr-sheet h3{margin:0 30px 6px 0;font-size:19px;font-weight:900;color:#2455B8}
.hr-sheet .x{position:absolute;right:10px;top:10px;width:36px;height:36px;border-radius:50%;border:2px solid #e6cf8f;background:#fff;color:#19356A;font-size:18px;font-weight:900;cursor:pointer}
.hr-pick{display:flex;align-items:center;gap:12px;width:100%;margin-top:10px;padding:12px;border-radius:16px;border:2.5px solid #c9d6ee;background:#fff;cursor:pointer;text-align:left;font-family:inherit;color:inherit}
.hr-pick.gold{border-color:#D4A63C;background:linear-gradient(180deg,#fffaf0,#fdf0cf)}
.hr-pick img{width:52px;flex:none}
.hr-pick div{flex:1;min-width:0}
.hr-pick b{display:block;font-size:15.5px;font-weight:900}
.hr-pick small{display:block;font-size:11.5px;font-weight:700;color:#5a6684;line-height:1.5;margin-top:2px}
.hr-conf{display:flex;align-items:center;justify-content:center;gap:14px;margin:12px 0}
.hr-conf img{width:64px}
.hr-dm{display:flex;align-items:center;justify-content:center;gap:8px;margin:12px 0;font-weight:900;font-size:16px}
.hr-dm input{width:110px;padding:10px;border-radius:12px;border:2px solid #c9d6ee;background:#fff;color:#19356A;font-size:20px;text-align:center;font-weight:900;font-family:inherit}
.hr-body{font-size:14px;line-height:1.9;margin:10px 0}
.hr-body .gd{color:#a8700a}
.hr-mine{display:grid;gap:8px;margin-top:8px}
.hr-mine .m{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#fff;border:1.5px solid #e4e9f3}
.hr-mine .m img{width:30px;flex:none}
.hr-mine .m div{flex:1;min-width:0}
.hr-mine b{display:block;font-size:14px;font-weight:900}
.hr-mine small{font-size:11px;color:#66728e;font-weight:700}
.hr-mine .tag{font-size:11.5px;font-weight:900;border-radius:999px;padding:2px 10px;background:#eef1f7;color:#66728e;white-space:nowrap}
.hr-mine .tag.pending{background:#e3edff;color:#2455B8}
.hr-mine .tag.approved{background:#fff3d1;color:#7a5200}
.hr-mine .tag.rejected{background:#fde8ee;color:#b3264f}
.hr-nav{position:fixed;left:0;bottom:0;width:100%;max-width:100vw;box-sizing:border-box;z-index:50;display:flex;height:calc(86px + env(safe-area-inset-bottom));padding:0 10px calc(10px + env(safe-area-inset-bottom));overflow:hidden}
.hr-nav .band{position:absolute;inset:6px 8px calc(8px + env(safe-area-inset-bottom));background:url(/home/nav_bar.webp);background-size:100% 100%;pointer-events:none}
.hr-nav button{position:relative;z-index:1;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;padding-bottom:calc(17px + env(safe-area-inset-bottom));background:transparent;border:none;cursor:pointer;color:#fff;text-shadow:0 1px 2px rgba(70,40,10,.7);-webkit-tap-highlight-color:transparent}
.hr-nav .lbl{font-size:10.5px;font-weight:800}
.hr-toast{position:fixed;bottom:104px;left:50%;transform:translateX(-50%);background:#19356A;color:#fff;padding:12px 24px;border-radius:999px;font-size:14px;font-weight:800;z-index:100;box-shadow:0 8px 24px rgba(0,0,0,.25);white-space:nowrap}
`;
