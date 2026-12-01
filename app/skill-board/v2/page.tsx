"use client";
// SKILL WORLD 2.0 プレビュー：入社〜キャリアアドバイザーまでの1枚の地図（下から上へ進む）。
// ・読み取り専用。ポイント・スキル・視聴記録などのデータは一切書き換えない。
// ・自動で「クリア」になるのは、すでに記録がある 学習コース／テスト／チャレンジ だけ。
//   ロープレ・録音FB・CAの12段階・部門スキルは記録の仕組みがまだ無いので「準備中」と表示する。
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { TIERS, DEPTS, DEPT_SKILLS, type RouteNode, type TierKey, type DeptKey } from "./plan";

type St = { state: "done" | "doing" | "todo" | "soon"; done?: number; total?: number; href?: string };
type Placed = { n: RouteNode; tier: TierKey; x: number; y: number };

// ── 地図の組み立て ──
// GPT作の島の絵（4枚は1536×1024、CAの参道は1024×1536）を下から上へ積む。マスは絵の道の上に座標で置く。
const W = 1536;
const TOP_PAD = 400;                      // 塔が参道の山頂からはみ出すぶん
const ISLAND: Record<TierKey, { x: number; y: number; w: number; h: number }> = {
    ca: { x: 256, y: TOP_PAD, w: 1024, h: 1536 },
    admin: { x: 0, y: TOP_PAD + 1470, w: 1536, h: 1024 },
    manager: { x: 0, y: TOP_PAD + 1470 + 975, w: 1536, h: 1024 },
    player: { x: 0, y: TOP_PAD + 1470 + 975 * 2, w: 1536, h: 1024 },
    rookie: { x: 0, y: TOP_PAD + 1470 + 975 * 3, w: 1536, h: 1024 },
};
const TOTAL_H = TOP_PAD + 1470 + 975 * 3 + 1024 + 90;
/** 丸い島4枚に共通の、地区ごとのマス置き場（絵の道の上） */
const SLOTS: Record<DeptKey | "center", [number, number][]> = {
    center: [[765, 640]],
    sales: [[350, 390], [342, 510], [432, 438]],
    work: [[505, 305], [592, 283], [680, 240]],
    comm: [[765, 560], [655, 478], [878, 478], [765, 292]],
    human: [[1030, 305], [942, 283], [1110, 345], [852, 240]],
    think: [[590, 570], [560, 700], [660, 650]],
    mgmt: [[940, 570], [970, 700], [870, 650]],
    ai: [[1185, 390], [1192, 510], [1100, 438]],
};
/** 地区の目印（紋章）を置く位置。建物の屋根のあたり */
const MARK: Record<DeptKey, [number, number]> = { sales: [195, 400], work: [415, 205], comm: [770, 330], human: [1120, 210], think: [425, 545], mgmt: [1080, 545], ai: [1330, 395] };
/** CAの参道：下の入口から山頂の手前まで12か所の踊り場 */
const CA_SPOTS: [number, number][] = [[510, 1310], [545, 1190], [430, 1090], [660, 985], [335, 905], [620, 795], [380, 715], [635, 620], [425, 525], [655, 440], [485, 355], [635, 268]];
const CA_COURSE: [number, number] = [510, 1440];
const CA_SUMMIT: [number, number] = [560, 150];
const KIND: Record<string, { ch: string; color: string; label: string }> = {
    course: { ch: "学", color: "#1454B8", label: "学習" }, contents: { ch: "学", color: "#1454B8", label: "学習" },
    test: { ch: "試", color: "#B7791F", label: "テスト" }, challenge: { ch: "挑", color: "#D9486E", label: "チャレンジ" },
    practice: { ch: "練", color: "#1F9D6B", label: "練習" }, ca: { ch: "CA", color: "#7A5AD9", label: "CAの段階" },
};
export default function SkillWorldV2() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [st, setSt] = useState<Record<string, St>>({});
    const [sel, setSel] = useState<Placed | null>(null);
    const [dept, setDept] = useState<{ d: DeptKey; t: Exclude<TierKey, "ca"> } | null>(null);
    const [scale, setScale] = useState(1);
    const wrap = useRef<HTMLDivElement>(null);
    const jumped = useRef(false);

    // ── 配置：島ごとに、地区の置き場へ順に置く ──
    const layout = useMemo(() => {
        const placed: Placed[] = [];
        TIERS.forEach((t) => {
            const o = ISLAND[t.key];
            if (t.key === "ca") {
                let lv = 0;
                t.nodes.forEach((n) => { const p = n.kind === "ca" ? CA_SPOTS[lv++] : CA_COURSE; if (p) placed.push({ n, tier: t.key, x: o.x + p[0], y: o.y + p[1] }); });
                return;
            }
            const used: Record<string, number> = {};
            t.nodes.forEach((n) => { const d = n.dept || "center"; const i = used[d] || 0; used[d] = i + 1; const p = SLOTS[d][i] || SLOTS.center[0]; placed.push({ n, tier: t.key, x: o.x + p[0], y: o.y + p[1] }); });
        });
        return { total: TOTAL_H, placed };
    }, []);

    // ── 記録の読み込み ──
    useEffect(() => {
        (async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { router.push("/login"); return; }
            const [cs, cc, chs, sub, prof, scr] = await Promise.all([
                supabase.from("contents").select("id, title, course_code, course_no").eq("is_active", true),
                supabase.from("content_completions").select("content_id, status").eq("user_id", user.id),
                supabase.from("challenges").select("id, title"),
                supabase.from("challenge_submissions").select("challenge_id, status").eq("user_id", user.id),
                supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
                supabase.from("script_test_progress").select("*").eq("user_id", user.id).maybeSingle(),
            ]);
            if (cs.error || cc.error) { setFailed(true); setLoading(false); return; }
            const approved = new Set((cc.data || []).filter((r: any) => r.status === "approved").map((r: any) => r.content_id));
            const waiting = new Set((cc.data || []).filter((r: any) => r.status === "pending").map((r: any) => r.content_id));
            const chId: Record<string, string> = {}; (chs.data || []).forEach((c: any) => { chId[c.title] = c.id; });
            const chSt: Record<string, string> = {}; (sub.data || []).forEach((s: any) => { if (s.status === "approved" || !chSt[s.challenge_id]) chSt[s.challenge_id] = s.status; });
            const p: any = prof.data || {}; const sc: any = scr.data || {};
            const out: Record<string, St> = {};
            const fromContents = (rows: any[]): St => {
                const list = [...rows].sort((a, b) => (a.course_no ?? 999) - (b.course_no ?? 999));
                if (list.length === 0) return { state: "soon" };
                const d = list.filter((r) => approved.has(r.id)).length;
                const next = list.find((r) => !approved.has(r.id) && !waiting.has(r.id)) || list.find((r) => !approved.has(r.id));
                return { state: d === list.length ? "done" : d > 0 || list.some((r) => waiting.has(r.id)) ? "doing" : "todo", done: d, total: list.length, href: next ? `/learn?open=${next.id}` : "/learn" };
            };
            TIERS.forEach((t) => t.nodes.forEach((n) => {
                if (n.kind === "course") out[n.id] = fromContents((cs.data || []).filter((r: any) => r.course_code === n.course));
                else if (n.kind === "contents") out[n.id] = fromContents((cs.data || []).filter((r: any) => (n.contentTitles || []).includes(r.title)));
                else if (n.kind === "test") out[n.id] = { state: (n.flag && p[n.flag]) || (n.script && sc[n.script]) ? "done" : "todo", href: n.href };
                else if (n.kind === "challenge") { const id = n.challenge ? chId[n.challenge] : undefined; out[n.id] = !id ? { state: "soon" } : { state: chSt[id] === "approved" ? "done" : chSt[id] === "pending" ? "doing" : "todo", href: "/challenge" }; }
                else out[n.id] = { state: "soon" };
            }));
            setSt(out); setLoading(false);
        })();
    }, [router]);

    useEffect(() => {
        // 広い画面は幅いっぱい、スマホは小さくしすぎず横にも動かせるようにする
        const fit = () => setScale(Math.min(1, Math.max(0.62, window.innerWidth / W)));
        fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit);
    }, [loading]);

    /** 次にやるマス：下の島から順に見て、最初の「まだ」のマス（準備中は飛ばす） */
    const current = useMemo(() => layout.placed.find((pl) => { const x = st[pl.n.id]?.state; return x === "todo" || x === "doing"; }) || null, [layout, st]);
    const jumpTo = (x: number, y: number, smooth = true) => {
        const el = wrap.current; if (!el) return;
        el.scrollTo({ left: Math.max(0, x * scale - el.clientWidth / 2), behavior: smooth ? "smooth" : "auto" });
        window.scrollTo({ top: Math.max(0, el.offsetTop + y * scale - window.innerHeight / 2), behavior: smooth ? "smooth" : "auto" });
    };
    useEffect(() => {
        if (loading || jumped.current) return; jumped.current = true;
        const o = ISLAND.rookie; const t = current ? [current.x, current.y] : [o.x + 765, o.y + 745];
        setTimeout(() => jumpTo(t[0], t[1], false), 80);
    }, [loading, current, scale]); // eslint-disable-line react-hooks/exhaustive-deps

    const counted = layout.placed.filter((pl) => st[pl.n.id] && st[pl.n.id].state !== "soon");
    const doneCount = counted.filter((pl) => st[pl.n.id].state === "done").length;

    if (loading) return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#cfe6ff", color: "#1454B8", fontWeight: 800 }}>地図を読み込み中…</main>;
    if (failed) return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#cfe6ff", color: "#102F70", fontWeight: 700, padding: 24, textAlign: "center" }}>地図を読み込めませんでした。時間をおいて開き直してください。</main>;

    const stateLabel = (s?: St) => !s || s.state === "soon" ? "準備中" : s.state === "done" ? "クリア" : s.state === "doing" ? "進行中" : "まだ";
    const tierName = (k: TierKey) => TIERS.find((t) => t.key === k)!;

    return (
        <main style={{ minHeight: "100vh", paddingBottom: 70, background: "#bfe0ff url(/world/sw2/sky_tall.webp) center top / cover fixed" }}>
            <style>{CSS}</style>
            <header className="v2-top">
                <button className="v2-pill" onClick={() => router.push("/skill-board")}>← 今の地図へ</button>
                <div className="v2-pill v2-title">SKILL WORLD 2.0 <span>プレビュー</span></div>
                <div className="v2-pill">クリア {doneCount} / {counted.length}</div>
            </header>
            <nav className="v2-jump" aria-label="段階へ移動">
                {[...TIERS].reverse().map((t) => { const o = ISLAND[t.key]; return <button key={t.key} onClick={() => jumpTo(o.x + o.w / 2, o.y + o.h / 2)}>{t.name}</button>; })}
                {current && <button className="now" onClick={() => jumpTo(current.x, current.y)}>次のマス</button>}
            </nav>

            <div ref={wrap} className="v2-wrap">
                <div style={{ width: W * scale, height: TOTAL_H * scale, position: "relative", margin: "0 auto" }}>
                    {/* 島（下の島を先に描き、上の島の階段が重なるようにする） */}
                    {[...TIERS].map((t) => { const o = ISLAND[t.key]; return (
                        <img key={t.key} src={t.field} alt="" draggable={false} style={{ position: "absolute", left: o.x * scale, top: o.y * scale, width: o.w * scale, userSelect: "none" }} />
                    ); })}
                    {/* 塔（ゴール） */}
                    <img src="/world/sw2/ca_tower.webp" alt="キャリアアドバイザーの塔" draggable={false} style={{ position: "absolute", left: (ISLAND.ca.x + CA_SUMMIT[0] - 235) * scale, top: (ISLAND.ca.y + CA_SUMMIT[1] - 430) * scale, width: 470 * scale }} />
                    <div className="v2-plate goal" style={{ left: (ISLAND.ca.x + CA_SUMMIT[0]) * scale, top: (ISLAND.ca.y + CA_SUMMIT[1] + 40) * scale }}>キャリアアドバイザーの塔</div>

                    {/* 段階の名前 */}
                    {TIERS.map((t) => { const o = ISLAND[t.key]; const p = t.key === "ca" ? [215, 1440] : [765, 800]; return (
                        <div key={t.key} className="v2-plate" style={{ left: (o.x + p[0]) * scale, top: (o.y + p[1]) * scale }}><small>{t.en}</small>{t.name}</div>
                    ); })}

                    {/* 地区の目印（部門のスキル一覧を開く） */}
                    {TIERS.filter((t) => t.key !== "ca").map((t) => DEPTS.map((d) => { const o = ISLAND[t.key]; const m = MARK[d.key]; const n = DEPT_SKILLS[d.key][t.key as Exclude<TierKey, "ca">].length; return (
                        <button key={t.key + d.key} className="v2-mark" style={{ left: (o.x + m[0]) * scale, top: (o.y + m[1]) * scale }} onClick={() => { setSel(null); setDept({ d: d.key, t: t.key as Exclude<TierKey, "ca"> }); }} aria-label={`${t.name}の${d.name}（${n}スキル）`}>
                            <img src={`/world/sw2/emblem_${d.key}.webp`} alt="" /><b>{d.name}</b>
                        </button>
                    ); }))}

                    {/* マス */}
                    {layout.placed.map((pl) => { const x = st[pl.n.id]; const k = KIND[pl.n.kind]; const isNow = current?.n.id === pl.n.id; return (
                        <button key={pl.n.id} className={`v2-node ${x?.state || "soon"}${isNow ? " now" : ""}`} style={{ left: pl.x * scale, top: pl.y * scale }} onClick={() => { setDept(null); setSel(pl); }}>
                            {isNow && <i className="v2-now">次はここ</i>}
                            <span className="v2-dot" style={{ borderColor: k.color, color: k.color }}>{x?.state === "done" ? <em /> : k.ch}</span>
                            <span className="v2-label">{pl.n.title}{x?.total ? <small> {x.done}/{x.total}</small> : null}</span>
                        </button>
                    ); })}
                </div>
            </div>

            {/* マスの詳細 */}
            {sel && (() => { const s = st[sel.n.id]; const k = KIND[sel.n.kind]; return (
                <div className="v2-sheet" role="dialog" aria-label={sel.n.title}>
                    <button className="v2-close" onClick={() => setSel(null)} aria-label="閉じる">×</button>
                    <div className="v2-kind" style={{ color: k.color }}>{k.label}・{tierName(sel.tier).name}</div>
                    <h3>{sel.n.title}</h3>
                    <p>{sel.n.note}</p>
                    <div className={`v2-state ${s?.state || "soon"}`}>{stateLabel(s)}{s?.total ? `（${s.done} / ${s.total}本）` : ""}</div>
                    {(!s || s.state === "soon") && <p className="v2-soon">このマスは準備中です。記録の仕組みができると、ここから挑戦できるようになります。</p>}
                    {s && s.state !== "soon" && s.href && s.state !== "done" && <button className="v2-go" onClick={() => router.push(s.href!)}>{sel.n.kind === "test" ? "テストを受ける" : sel.n.kind === "challenge" ? "チャレンジを開く" : "学習を開く"}</button>}
                </div>
            ); })()}

            {/* 部門スキルの一覧 */}
            {dept && (
                <div className="v2-sheet" role="dialog" aria-label="部門のスキル">
                    <button className="v2-close" onClick={() => setDept(null)} aria-label="閉じる">×</button>
                    <div className="v2-kind" style={{ color: "#1454B8" }}>{tierName(dept.t).name}の段階</div>
                    <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}><img src={`/world/sw2/emblem_${dept.d}.webp`} alt="" style={{ width: 34 }} />{DEPTS.find((d) => d.key === dept.d)!.name}</h3>
                    <div className="v2-list">
                        {DEPT_SKILLS[dept.d][dept.t].map(([name, todo]) => (
                            <div key={name}><b>{name}</b><span>{todo}</span></div>
                        ))}
                    </div>
                    <p className="v2-soon">部門スキルの判定は準備中です。今は「この段階で身につけること」の一覧として見てください。</p>
                </div>
            )}
        </main>
    );
}

const CSS = `
.v2-top{position:sticky;top:0;z-index:20;display:flex;gap:8px;align-items:center;justify-content:space-between;padding:10px 12px;flex-wrap:wrap}
.v2-pill{background:linear-gradient(180deg,#fff,#eef6ff);border:2px solid #fff;border-radius:999px;padding:8px 14px;font-weight:900;font-size:13px;color:#102F70;box-shadow:0 4px 12px rgba(16,47,112,.18);cursor:default}
button.v2-pill{cursor:pointer}
.v2-title span{font-size:10px;background:#D9A441;color:#fff;border-radius:999px;padding:2px 8px;margin-left:6px}
.v2-jump{position:fixed;right:10px;bottom:16px;z-index:20;display:flex;flex-direction:column;gap:6px}
.v2-jump button{background:#fff;border:2px solid #1454B8;color:#1454B8;border-radius:999px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 3px 8px rgba(16,47,112,.2)}
.v2-jump button.now{background:#1454B8;color:#fff}
.v2-wrap{overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
.v2-plate{position:absolute;transform:translate(-50%,-50%);background:linear-gradient(180deg,#fff,#eef6ff);border:3px solid #D9A441;color:#102F70;font-weight:900;font-size:20px;border-radius:999px;padding:6px 22px 8px;text-align:center;white-space:nowrap;box-shadow:0 5px 0 rgba(16,47,112,.25);pointer-events:none;line-height:1.15}
.v2-plate small{display:block;font-size:9px;letter-spacing:3px;color:#B7791F}
.v2-plate.goal{font-size:15px;padding:6px 16px}
.v2-mark{position:absolute;transform:translate(-50%,-50%);background:none;border:0;padding:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 4px 4px rgba(16,47,112,.35))}
.v2-mark img{width:44px;height:58px;object-fit:contain}
.v2-mark b{font-size:11px;color:#102F70;background:rgba(255,255,255,.95);border:1.5px solid #D9A441;border-radius:999px;padding:1px 8px;margin-top:-4px;white-space:nowrap}
.v2-node{position:absolute;transform:translate(-50%,-26px);width:104px;background:none;border:0;padding:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;z-index:2}
.v2-dot{width:52px;height:52px;border-radius:50%;background:#fff;border:4px solid;display:grid;place-items:center;font-size:19px;font-weight:900;box-shadow:0 5px 0 rgba(16,47,112,.3)}
.v2-dot em{width:13px;height:25px;border:solid #fff;border-width:0 5px 5px 0;transform:rotate(45deg) translate(-2px,-3px)}
.v2-node.done .v2-dot{background:#D9A441;border-color:#fff !important}
.v2-node.doing .v2-dot{background:#fff7dc}
.v2-node.soon .v2-dot{background:#eef1f6;border-style:dashed;opacity:.9}
.v2-node.now{z-index:3}
.v2-node.now .v2-dot{box-shadow:0 0 0 6px rgba(20,84,184,.3),0 5px 0 rgba(16,47,112,.3)}
.v2-label{background:rgba(255,255,255,.96);color:#102F70;font-size:11px;font-weight:800;line-height:1.25;border-radius:8px;padding:2px 6px;box-shadow:0 2px 5px rgba(16,47,112,.2);max-width:104px}
.v2-label small{color:#1454B8;font-weight:900}
.v2-node.soon .v2-label{color:#6b7a99}
.v2-now{position:absolute;top:-24px;font-style:normal;background:#1454B8;color:#fff;font-size:11px;font-weight:900;border-radius:999px;padding:2px 9px;white-space:nowrap}
.v2-sheet{position:fixed;left:50%;bottom:0;transform:translateX(-50%);width:min(560px,100%);max-height:70vh;overflow-y:auto;overscroll-behavior:contain;z-index:30;background:#fff;border-radius:24px 24px 0 0;border:3px solid #D9A441;border-bottom:0;padding:20px 20px 26px;box-shadow:0 -10px 30px rgba(16,47,112,.3);color:#172B50}
.v2-sheet h3{font-size:20px;font-weight:900;margin:2px 0 6px}
.v2-sheet p{font-size:14px;line-height:1.7;margin:0 0 10px}
.v2-kind{font-size:12px;font-weight:900}
.v2-close{position:absolute;right:12px;top:10px;width:36px;height:36px;border-radius:50%;border:0;background:#eef2f8;font-size:20px;cursor:pointer;color:#102F70}
.v2-state{display:inline-block;font-size:13px;font-weight:900;border-radius:999px;padding:4px 12px;margin-bottom:10px;background:#eef2f8;color:#5b6b8c}
.v2-state.done{background:#fff3d1;color:#8a5a00}.v2-state.doing{background:#e3efff;color:#1454B8}.v2-state.todo{background:#ffe9ef;color:#b3264f}
.v2-soon{color:#6b7a99;font-size:13px !important}
.v2-go{display:block;width:100%;padding:13px;border-radius:14px;border:0;background:#1454B8;color:#fff;font-size:15px;font-weight:900;cursor:pointer}
.v2-list{display:flex;flex-direction:column;gap:8px;margin:8px 0 12px}
.v2-list div{background:#f4f8ff;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px}
.v2-list b{font-size:14px}.v2-list span{font-size:13px;color:#44557a}
@media (max-width:699px){.v2-node{width:86px;transform:translate(-50%,-21px)}.v2-dot{width:42px;height:42px;font-size:15px;border-width:3px}.v2-dot em{width:10px;height:20px;border-width:0 4px 4px 0}.v2-label{font-size:10px;max-width:86px}.v2-mark img{width:34px;height:45px}.v2-mark b{font-size:10px}.v2-plate{font-size:15px;padding:4px 14px 6px}.v2-jump{left:0;right:0;bottom:0;flex-direction:row;overflow-x:auto;background:rgba(255,255,255,.94);padding:8px 10px calc(8px + env(safe-area-inset-bottom));border-top:2px solid #D9A441}.v2-jump button{flex:0 0 auto;box-shadow:none}.v2-sheet{bottom:52px}}
@media (prefers-reduced-motion: reduce){*{scroll-behavior:auto !important}}
`;
