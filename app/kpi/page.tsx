"use client";
// 月次KPI「冒険者の月間成績表」。
// ・データ構造と保存先（monthly_kpi）、達成率とポイントの計算、事業部・役割による項目名は旧画面のまま。
// ・ポイントはここでは付与しない（保存するのは「獲得予定」。付与は管理者の承認時に管理画面でおこなう）。
// ・承認ずみの月は書き換えない（承認後に数字が変わると、付与したポイントと合わなくなるため）。
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid } from "recharts";

type Department = { id: string; name: string; code: string };
type Row = { department_id: string; year_month: string; target: number | null; result: number | null; approved: boolean | null };
type Num = number | null;

function ymOf(d: Date): string { const j = new Date(d.getTime() + 9 * 3600 * 1000); return `${j.getUTCFullYear()}-${String(j.getUTCMonth() + 1).padStart(2, "0")}`; }
function addMonth(ym: string, n: number): string { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; }
const ymLabel = (ym: string) => `${ym.slice(0, 4)}年${Number(ym.slice(5))}月`;
/** 達成率（旧画面と同じ四捨五入）。目標が未入力または0なら算出しない */
function rateOf(target: Num, result: Num): Num { if (target == null || target <= 0 || result == null) return null; return Math.round((result / target) * 100); }
function pointsOf(rate: Num): number { if (rate == null) return 0; if (rate >= 120) return 50; if (rate >= 100) return 30; if (rate >= 80) return 20; if (rate >= 60) return 10; return 0; }
function kpiName(code: string, position: string): string {
    if (code === "IP") return "解除数";
    if (code === "HR") return "面談数";
    if ((code === "CB" || code === "SP") && position === "appointer") return "商談数";
    if ((code === "CB" || code === "SP") && position === "closer") return "受注数";
    return "未設定";
}
/** 次の報酬まであと何件か（いまの目標のまま、実績を何件足せばポイントが上がるか） */
function nextReward(target: Num, result: Num): { more: number; pts: number } | null {
    if (target == null || target <= 0) return null;
    const cur = pointsOf(rateOf(target, result ?? 0)); if (cur >= 50) return null;
    for (let add = 1; add <= target * 2 + 5; add++) { const p = pointsOf(rateOf(target, (result ?? 0) + add)); if (p > cur) return { more: add, pts: p }; }
    return null;
}

const BLUE = "#1454B8", SKY = "#3BA7E8", GOLD = "#C9952B", NAVY = "#102F70";

function RateBox({ title, sub, rate, d }: { title: string; sub?: string; rate: Num; d: Num }) {
    return (
        <div className={"kp-rate" + (rate != null && rate >= 100 ? " gold" : "")}>
            <div className="kp-rate-t">{title}</div>
            <div className="kp-rate-n">{rate == null ? <span className="none">—</span> : <>{rate}<small>%</small></>}</div>
            {sub && <div className="kp-rate-s">（{sub}）</div>}
            {rate != null && rate >= 100 && <div className="kp-badge">{rate >= 120 ? "最高報酬を達成！" : "目標達成！"}</div>}
            <div className="kp-rate-d">先月比 {d == null ? "—" : `${d > 0 ? "＋" : d < 0 ? "−" : "±"}${Math.abs(d)}ポイント`}</div>
        </div>
    );
}
/** 「−」「数値」「＋」の入力。空欄＝未入力（null）、0 は 0件 */
function Stepper({ label, value, onChange, locked, hot }: { label: string; value: Num; onChange: (v: Num) => void; locked: boolean; hot: boolean }) {
    return (
        <label className={"kp-step" + (hot ? " hot" : "")}>
            <span className="kp-step-l">{label}（件）</span>
            <span className="kp-step-b">
                <button type="button" disabled={locked} aria-label={`${label}を1減らす`} onClick={() => onChange(Math.max(0, (value ?? 0) - 1))}>−</button>
                <input inputMode="numeric" pattern="[0-9]*" disabled={locked} value={value ?? ""} placeholder="—" aria-label={`${label}（件）`}
                    onChange={(e) => { const s = e.target.value.replace(/[^0-9]/g, "").slice(0, 4); onChange(s === "" ? null : Number(s)); }} />
                <button type="button" disabled={locked} aria-label={`${label}を1増やす`} onClick={() => onChange(Math.min(9999, (value ?? 0) + 1))}>＋</button>
            </span>
        </label>
    );
}

export default function KpiPage() {
    const router = useRouter();
    const nowYm = ymOf(new Date());
    const [uid, setUid] = useState("");
    const [mainDept, setMainDept] = useState<Department | null>(null);
    const [hrDept, setHrDept] = useState<Department | null>(null);
    const [position, setPosition] = useState("");
    const [rows, setRows] = useState<Row[]>([]);
    const [ym, setYm] = useState(nowYm);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const [f, setF] = useState<{ mt: Num; mr: Num; ht: Num; hr: Num }>({ mt: null, mr: null, ht: null, hr: null });
    const [dirty, setDirty] = useState(false);

    async function load(userId?: string) {
        let id = userId;
        if (!id) { const { data: { user } } = await supabase.auth.getUser(); if (!user) { router.push("/login"); return; } id = user.id; setUid(user.id); }
        const [d, p, k] = await Promise.all([
            supabase.from("departments").select("id, name, code"),
            supabase.from("profiles").select("department_id, position").eq("id", id).single(),
            supabase.from("monthly_kpi").select("department_id, year_month, target, result, approved").eq("user_id", id).order("year_month", { ascending: true }),
        ]);
        if (d.error || k.error) { setFailed(true); setLoading(false); return; }
        const depts = (d.data ?? []) as Department[];
        setMainDept(depts.find((x) => x.id === (p.data as any)?.department_id) ?? null);
        setHrDept(depts.find((x) => x.code === "HR") ?? null);
        setPosition((p.data as any)?.position || "");
        setRows((k.data ?? []) as Row[]);
        setLoading(false);
    }
    useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

    // 人事の人は、メインKPI（面談数）と「人事面談数」が同じ1件になるので、入力は1つだけ出す
    const showHr = !!hrDept && hrDept.id !== mainDept?.id;
    const rowOf = (deptId: string | undefined, m: string) => rows.find((r) => r.department_id === deptId && r.year_month === m) ?? null;
    const mainRow = rowOf(mainDept?.id, ym), hrRow = showHr ? rowOf(hrDept?.id, ym) : null;
    const mainLocked = !!mainRow?.approved, hrLocked = !!hrRow?.approved;

    // 月を切り替えたら、その月の保存ずみの値を入力欄へ
    useEffect(() => {
        setF({ mt: mainRow?.target ?? null, mr: mainRow ? mainRow.result ?? 0 : null, ht: hrRow?.target ?? null, hr: hrRow ? hrRow.result ?? 0 : null });
        setDirty(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ym, rows]);
    useEffect(() => { setMsg(null); }, [ym]);

    const mainRate = rateOf(f.mt, f.mr), hrRate = showHr ? rateOf(f.ht, f.hr) : null;
    const mainPts = pointsOf(mainRate), hrPts = pointsOf(hrRate);
    const prev = addMonth(ym, -1);
    const prevMain = (() => { const r = rowOf(mainDept?.id, prev); return r ? rateOf(r.target, r.result) : null; })();
    const prevHr = (() => { const r = showHr ? rowOf(hrDept?.id, prev) : null; return r ? rateOf(r.target, r.result) : null; })();
    const diff = (a: Num, b: Num) => (a == null || b == null ? null : a - b);

    // グラフ：選んでいる月までの直近6か月。未入力の月は線を引かない（0%にしない）
    const chart = useMemo(() => Array.from({ length: 6 }, (_, i) => {
        const m = addMonth(ym, i - 5); const cur = m === ym;
        const a = cur ? { target: f.mt, result: f.mr } : rowOf(mainDept?.id, m); const b = !showHr ? null : cur ? { target: f.ht, result: f.hr } : rowOf(hrDept?.id, m);
        return { m, label: `${Number(m.slice(5))}月`, main: a ? rateOf(a.target, a.result) : null, hr: b ? rateOf(b.target, b.result) : null, mt: a?.target ?? null, mr: a?.result ?? null, ht: b?.target ?? null, hrr: b?.result ?? null };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [ym, rows, f, mainDept, hrDept, showHr]);
    const hasAny = chart.some((c) => c.main != null || c.hr != null);
    const top = Math.max(120, ...chart.map((c) => Math.max(c.main ?? 0, c.hr ?? 0)));
    const yMax = Math.ceil((top + 10) / 20) * 20;

    // 案内：何をすればいいかを1行で
    const guide = (() => {
        const need = (t: Num) => t == null || t <= 0;
        if (need(f.mt) || (showHr && need(f.ht))) return "今月の目標を設定しよう";
        if ((f.mr ?? 0) === 0 && (!showHr || (f.hr ?? 0) === 0)) return "今月の成果を記録しよう";
        return "今月の成績を確認しよう";
    })();
    const day = new Date(Date.now() + 9 * 3600 * 1000).getUTCDate();
    const focus: "target" | "result" | null = ym !== nowYm ? null : (f.mt == null || day <= 10) && guide === "今月の目標を設定しよう" ? "target" : day >= 21 || guide === "今月の成果を記録しよう" ? "result" : null;

    const set = (k: keyof typeof f, v: Num) => { setF((o) => ({ ...o, [k]: v })); setDirty(true); setMsg(null); };

    async function save() {
        if (saving) return;
        if (!uid) return;
        const jobs: { dept: Department; t: Num; r: Num }[] = [];
        if (mainDept && !mainLocked && f.mt != null) jobs.push({ dept: mainDept, t: f.mt, r: f.mr });
        if (showHr && hrDept && !hrLocked && f.ht != null) jobs.push({ dept: hrDept, t: f.ht, r: f.hr });
        if (!mainDept && !showHr) { setMsg({ ok: false, text: "事業部が設定されていません。マイページで設定してください。" }); return; }
        if (jobs.length === 0) { setMsg({ ok: false, text: mainLocked || hrLocked ? "この月は承認ずみのため変更できません。" : "先に目標を入力してください。" }); return; }
        setSaving(true); setMsg(null);
        for (const j of jobs) {
            const { error } = await supabase.from("monthly_kpi").upsert({ user_id: uid, department_id: j.dept.id, year_month: ym, target: j.t, result: j.r ?? 0, points_awarded: pointsOf(rateOf(j.t, j.r ?? 0)) }, { onConflict: "user_id,department_id,year_month" });
            if (error) { setSaving(false); setMsg({ ok: false, text: "保存できませんでした。通信を確認して、もう一度お試しください。" }); return; }
        }
        await load(uid);
        setSaving(false); setDirty(false); setMsg({ ok: true, text: "保存しました。成績とグラフを更新しました。" });
    }

    if (loading) return <main className="kp-root"><style>{CSS}</style><div className="kp-center">読み込み中…</div></main>;
    if (failed) return <main className="kp-root"><style>{CSS}</style><div className="kp-center">KPIを読み込めませんでした。時間をおいて開き直してください。</div></main>;

    const mainLabel = mainDept ? kpiName(mainDept.code, position) : "未設定";
    const canNext = ym < addMonth(nowYm, 1);
    const allDone = (mainRate ?? 0) >= 100 && (!showHr || (hrRate ?? 0) >= 100);
    const nr = nextReward(f.mt, f.mr), nrHr = showHr ? nextReward(f.ht, f.hr) : null;

    // グラフの点：メインは丸、人事面談はひし形。100%以上は金色
    const Dot = (shape: "circle" | "diamond", color: string) => (p: any) => {
        if (p.cx == null || p.cy == null || p.value == null) return <g key={p.index} />;
        const last = p.index === chart.length - 1; const c = p.value >= 100 ? GOLD : color; const r = last ? 7 : 5.5;
        return (
            <g key={p.index}>
                {shape === "circle" ? <circle cx={p.cx} cy={p.cy} r={r} fill="#fff" stroke={c} strokeWidth={3} /> : <rect x={p.cx - r} y={p.cy - r} width={r * 2} height={r * 2} fill="#fff" stroke={c} strokeWidth={3} transform={`rotate(45 ${p.cx} ${p.cy})`} />}
                {last && (() => { const o = shape === "circle" ? p.payload?.hr : p.payload?.main; const close = o != null && Math.abs(o - p.value) < 14; const up = shape === "circle" ? o != null && p.value > o : !(o != null && o > p.value);
                    return <text x={p.cx + 11} y={p.cy + 5 + (close ? (up ? -9 : 9) : 0)} textAnchor="start" fontSize={13} fontWeight={900} fill={c}>{p.value}%</text>; })()}
            </g>
        );
    };
    const Tip = ({ active, payload }: any) => {
        if (!active || !payload?.length) return null; const c = payload[0].payload;
        const line = (name: string, t: Num, r: Num, rate: Num) => rate == null && t == null ? null : <div>{name}：目標 {t ?? "—"}件／実績 {r ?? "—"}件／達成率 {rate == null ? "—" : rate + "%"}</div>;
        return <div className="kp-tip"><b>{ymLabel(c.m)}</b>{line(`メインKPI（${mainLabel}）`, c.mt, c.mr, c.main)}{showHr && line("人事面談数", c.ht, c.hrr, c.hr)}</div>;
    };

    return (
        <main className="kp-root">
            <style>{CSS}</style>
            <div className="kp-wrap">
                <header className="kp-head">
                    <button className="kp-back" onClick={() => router.back()} aria-label="戻る">←</button>
                    <h1 className="kp-title">月次KPI</h1>
                    <div className="kp-month">
                        <button onClick={() => setYm(addMonth(ym, -1))} aria-label="前の月">‹</button>
                        <b>{ymLabel(ym)}</b>
                        <button onClick={() => canNext && setYm(addMonth(ym, 1))} disabled={!canNext} aria-label="次の月">›</button>
                    </div>
                </header>

                <div className="kp-grid">
                    <section className={"kp-card kp-score" + (allDone ? " done" : "")}>
                        <h2 className="kp-ribbon">{ym === nowYm ? "今月の冒険成績" : `${Number(ym.slice(5))}月の冒険成績`}</h2>
                        <div className="kp-score-in">
                            <img className="kp-emblem" src="/guild/guild_emblem.webp" alt="" />
                            <RateBox title="メインKPI達成率" sub={mainLabel} rate={mainRate} d={diff(mainRate, prevMain)} />
                            {showHr && <RateBox title="人事面談達成率" rate={hrRate} d={diff(hrRate, prevHr)} />}
                        </div>
                        <p className="kp-guide">{mainLocked && (!showHr || hrLocked) ? "この月の成績は承認ずみです" : guide}</p>
                    </section>

                    <section className="kp-card kp-chart">
                        <h2 className="kp-ribbon">達成率の推移（直近6か月）</h2>
                        {hasAny ? (
                            <>
                                <div className="kp-chart-box">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={chart} margin={{ top: 22, right: 46, left: -14, bottom: 0 }}>
                                            <CartesianGrid stroke="#e8dfc8" vertical={false} />
                                            <XAxis dataKey="label" tick={{ fontSize: 13, fill: NAVY, fontWeight: 700 }} tickLine={false} axisLine={{ stroke: "#cbb98a" }} />
                                            <YAxis domain={[0, yMax]} tickCount={yMax / 20 + 1} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 12, fill: "#44557a" }} tickLine={false} axisLine={false} />
                                            <ReferenceLine y={100} stroke={GOLD} strokeDasharray="6 5" strokeWidth={2} />
                                            <Tooltip content={<Tip />} cursor={{ stroke: "#cbb98a", strokeDasharray: "3 3" }} />
                                            {showHr && <Line type="linear" dataKey="hr" stroke={SKY} strokeWidth={3} dot={Dot("diamond", SKY)} activeDot={false} isAnimationActive={false} connectNulls={false} />}
                                            <Line type="linear" dataKey="main" stroke={BLUE} strokeWidth={3.5} dot={Dot("circle", BLUE)} activeDot={false} isAnimationActive={false} connectNulls={false} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                                <div className="kp-legend">
                                    <span><i className="c" />メインKPI</span>
                                    {showHr && <span><i className="d" />人事面談</span>}
                                    <span><i className="l" />目標（100%）</span>
                                </div>
                                <div className="kp-note">点を押すと、その月の目標・実績・達成率が出ます。</div>
                            </>
                        ) : <div className="kp-empty">まだ記録がありません。目標と実績を入れると、ここに成長の線が描かれます。</div>}
                    </section>

                    <section className="kp-card kp-input">
                        <h2 className="kp-ribbon">{ym === nowYm ? "今月の目標・実績を入力" : "目標・実績を入力"}</h2>
                        {!mainDept && <p className="kp-warn">事業部が設定されていません。マイページで設定すると、メインKPIを入力できます。</p>}
                        {mainDept && (
                            <div className="kp-item">
                                <div className="kp-item-h"><img src="/guild/target.webp" alt="" /><div><b>メインKPI</b><span>（{mainLabel}）</span></div>{mainLocked && <em>承認ずみ</em>}</div>
                                <div className="kp-item-b">
                                    <Stepper label="目標" value={f.mt} onChange={(v) => set("mt", v)} locked={mainLocked} hot={focus === "target" && !mainLocked} />
                                    <Stepper label="実績" value={f.mr} onChange={(v) => set("mr", v)} locked={mainLocked} hot={focus === "result" && !mainLocked} />
                                </div>
                                {nr && <div className="kp-next">あと <b>{nr.more}件</b> で {nr.pts}pt</div>}
                            </div>
                        )}
                        {showHr && (
                            <div className="kp-item">
                                <div className="kp-item-h"><img src="/report/icon_pingpong.webp" alt="" /><div><b>人事面談数</b></div>{hrLocked && <em>承認ずみ</em>}</div>
                                <div className="kp-item-b">
                                    <Stepper label="目標" value={f.ht} onChange={(v) => set("ht", v)} locked={hrLocked} hot={focus === "target" && !hrLocked} />
                                    <Stepper label="実績" value={f.hr} onChange={(v) => set("hr", v)} locked={hrLocked} hot={focus === "result" && !hrLocked} />
                                </div>
                                {nrHr && <div className="kp-next">あと <b>{nrHr.more}件</b> で {nrHr.pts}pt</div>}
                            </div>
                        )}
                    </section>

                    <section className="kp-card kp-reward">
                        <img src="/kpi/chest.webp" alt="" />
                        <div className="kp-reward-m">
                            <div className="kp-reward-t">獲得予定ポイント</div>
                            <div className="kp-reward-n">{mainRate == null && hrRate == null ? <span className="none">未確定</span> : <>＋{mainPts + hrPts}<small>pt</small></>}</div>
                            <div className="kp-reward-s">
                                <span>メインKPI：{mainRate == null ? "—" : `＋${mainPts}pt`}</span>
                                {showHr && <span>人事面談：{hrRate == null ? "—" : `＋${hrPts}pt`}</span>}
                            </div>
                            <div className="kp-reward-x">ポイントは、管理者の承認後に付与されます。</div>
                        </div>
                    </section>
                </div>

                {msg && <div role={msg.ok ? "status" : "alert"} className={"kp-msg " + (msg.ok ? "ok" : "ng")}>{msg.text}</div>}
                <button className="kp-save" onClick={save} disabled={saving || (mainLocked && (!showHr || hrLocked))}>{saving ? "保存中…" : dirty ? "この内容で保存する" : "この内容で保存する"}</button>
            </div>
        </main>
    );
}

const CSS = `
body{margin:0}
.kp-root{min-height:100vh;background:#dff0ff url(/growth/bg_mobile.webp) center top / cover fixed;color:#172B50;font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif}
@media(min-width:900px){.kp-root{background-image:url(/growth/bg_pc.webp)}}
.kp-center{min-height:100vh;display:grid;place-items:center;font-weight:800;color:${NAVY};padding:24px;text-align:center}
.kp-wrap{max-width:560px;margin:0 auto;padding:14px 14px 120px;box-sizing:border-box}
.kp-head{position:relative;text-align:center;margin-bottom:10px}
.kp-back{position:absolute;left:0;top:6px;width:46px;height:46px;border-radius:50%;border:3px solid ${GOLD};background:linear-gradient(180deg,#fff,#fbf3df);color:${NAVY};font-size:22px;font-weight:900;cursor:pointer;box-shadow:0 3px 8px rgba(16,47,112,.25)}
.kp-title{margin:0 auto;width:min(300px,68%);aspect-ratio:1200/321;background:url(/home/title_plate.webp) center / contain no-repeat;display:grid;place-items:center;color:#fff;font-size:24px;font-weight:900;letter-spacing:4px;text-shadow:0 2px 3px rgba(0,0,0,.35)}
.kp-month{display:inline-flex;align-items:center;gap:6px;margin-top:6px;background:linear-gradient(180deg,#fff,#fbf3df);border:2.5px solid ${GOLD};border-radius:999px;padding:3px 6px;box-shadow:0 3px 8px rgba(16,47,112,.2)}
.kp-month b{min-width:130px;font-size:17px;color:${NAVY}}
.kp-month button{width:44px;height:44px;border:0;background:none;font-size:26px;font-weight:900;color:${NAVY};cursor:pointer;border-radius:50%}
.kp-month button:disabled{opacity:.25;cursor:default}
.kp-grid{display:flex;flex-direction:column;gap:22px;margin-top:22px}
.kp-card{position:relative;background:linear-gradient(180deg,#fffdf7,#fbf4e3);border:3px solid ${GOLD};border-radius:20px;padding:26px 14px 16px;box-shadow:0 0 0 4px rgba(255,255,255,.75),0 10px 22px rgba(16,47,112,.22)}
.kp-ribbon{position:absolute;left:50%;top:-18px;transform:translateX(-50%);margin:0;white-space:nowrap;background:linear-gradient(180deg,#2a6fd6,#123f96);color:#fff;font-size:15px;font-weight:900;letter-spacing:1px;padding:7px 22px;border-radius:10px;border:2px solid ${GOLD};box-shadow:0 3px 6px rgba(16,47,112,.3)}
.kp-score-in{display:flex;align-items:flex-start;justify-content:space-around;gap:6px}
.kp-emblem{width:70px;height:70px;object-fit:contain;flex:0 0 auto;align-self:center}
.kp-rate{flex:1;text-align:center;min-width:0}
.kp-rate-t{font-size:14px;font-weight:800;color:${NAVY}}
.kp-rate-n{font-size:50px;line-height:1.05;font-weight:900;color:${BLUE};font-variant-numeric:tabular-nums}
.kp-rate-n small{font-size:26px}
.kp-rate-n .none{font-size:34px;color:#8b98b5;font-weight:700}
.kp-rate.gold .kp-rate-n{color:${GOLD};text-shadow:0 0 14px rgba(255,214,102,.9)}
.kp-rate-s{font-size:13px;color:#44557a}
.kp-badge{display:inline-block;white-space:nowrap;margin-top:3px;font-size:12px;font-weight:900;color:#fff;background:linear-gradient(180deg,#e3b74f,#b98a1e);border-radius:999px;padding:2px 12px;animation:kpPop .5s ease-out}
.kp-rate-d{font-size:13px;font-weight:700;color:#44557a;margin-top:4px}
.kp-score.done{box-shadow:0 0 0 4px rgba(255,255,255,.75),0 0 26px rgba(255,208,90,.75),0 10px 22px rgba(16,47,112,.22)}
.kp-guide{margin:12px 0 0;text-align:center;font-size:15px;font-weight:900;color:${NAVY};background:#eef5ff;border-radius:999px;padding:8px 10px}
.kp-chart-box{height:260px}
.kp-legend{display:flex;justify-content:center;flex-wrap:wrap;gap:6px 16px;font-size:13px;font-weight:700;color:${NAVY};margin-top:6px}
.kp-legend span{display:inline-flex;align-items:center;gap:6px}
.kp-legend i{display:inline-block}
.kp-legend i.c{width:12px;height:12px;border-radius:50%;border:3px solid ${BLUE};background:#fff}
.kp-legend i.d{width:10px;height:10px;border:3px solid ${SKY};background:#fff;transform:rotate(45deg)}
.kp-legend i.l{width:22px;border-top:3px dashed ${GOLD}}
.kp-note{text-align:center;font-size:12px;color:#5b6b8c;margin-top:6px}
.kp-empty{padding:34px 10px;text-align:center;font-size:14px;line-height:1.8;color:#44557a}
.kp-tip{background:#fff;border:2px solid ${GOLD};border-radius:12px;padding:8px 10px;font-size:13px;line-height:1.7;color:${NAVY};box-shadow:0 4px 12px rgba(16,47,112,.2);max-width:260px}
.kp-tip b{display:block}
.kp-item{padding:10px 0}
.kp-item + .kp-item{border-top:1.5px dashed #e3d3a6}
.kp-item-h{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.kp-item-h img{width:40px;height:40px;object-fit:contain}
.kp-item-h b{font-size:16px;color:${NAVY}}
.kp-item-h span{font-size:14px;color:#44557a}
.kp-item-h em{margin-left:auto;font-style:normal;font-size:12px;font-weight:900;color:#8a5a00;background:#fff3d1;border-radius:999px;padding:3px 10px}
.kp-item-b{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.kp-step{display:block;border-radius:14px;padding:6px;border:2px solid transparent}
.kp-step.hot{border-color:${BLUE};background:#eef5ff}
.kp-step-l{display:block;text-align:center;font-size:14px;font-weight:800;color:${NAVY};margin-bottom:4px}
.kp-step-b{display:flex;align-items:stretch;background:#fff;border:2px solid #cfc3a0;border-radius:12px;overflow:hidden}
.kp-step-b button{flex:0 0 44px;height:48px;border:0;background:linear-gradient(180deg,#f7f1e0,#ece2c6);font-size:22px;font-weight:900;color:${NAVY};cursor:pointer}
.kp-step-b button:disabled{opacity:.4;cursor:default}
.kp-step-b input{flex:1;min-width:0;width:100%;border:0;text-align:center;font-size:24px;font-weight:900;color:${NAVY};background:none;font-variant-numeric:tabular-nums}
.kp-step-b input:focus{outline:3px solid ${BLUE};outline-offset:-3px}
.kp-step-b input:disabled{color:#6b7a99}
.kp-step-b input::placeholder{color:#b3bccf;font-weight:700}
.kp-next{text-align:right;font-size:13px;color:#44557a;margin-top:6px}
.kp-next b{color:${BLUE}}
.kp-warn{font-size:14px;line-height:1.7;color:#8a5a00;background:#fff3d1;border-radius:12px;padding:10px 12px;margin:0 0 6px}
.kp-reward{display:flex;align-items:center;gap:12px;padding:16px 14px}
.kp-reward>img{width:84px;height:84px;object-fit:contain;flex:0 0 auto}
.kp-reward-m{flex:1;min-width:0}
.kp-reward-t{font-size:15px;font-weight:900;color:${NAVY}}
.kp-reward-n{font-size:40px;line-height:1.1;font-weight:900;color:${GOLD};font-variant-numeric:tabular-nums}
.kp-reward-n small{font-size:20px;margin-left:2px}
.kp-reward-n .none{font-size:22px;color:#6b7a99}
.kp-reward-s{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.kp-reward-s span{font-size:13px;font-weight:800;color:${BLUE};background:#fff;border:1.5px solid #e3d3a6;border-radius:999px;padding:3px 10px}
.kp-reward-x{font-size:12px;color:#5b6b8c;margin-top:6px}
.kp-msg{margin:16px 0 0;border-radius:12px;padding:10px 12px;font-size:14px;font-weight:800;text-align:center}
.kp-msg.ok{background:#e9f8ee;color:#176b3a;border:1.5px solid #9ed8b4}
.kp-msg.ng{background:#fff0f0;color:#a12626;border:1.5px solid #f0b4b4}
.kp-save{display:block;width:100%;margin:16px auto 0;aspect-ratio:1200/368;max-width:440px;border:0;background:url(/report/submit_bar.webp) center / contain no-repeat;color:#fff;font-size:19px;font-weight:900;letter-spacing:2px;text-shadow:0 2px 3px rgba(0,0,0,.4);cursor:pointer}
.kp-save:disabled{filter:grayscale(.6);opacity:.7;cursor:default}
@keyframes kpPop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
@media(prefers-reduced-motion:reduce){.kp-badge{animation:none}}
@media(min-width:900px){
  .kp-wrap{max-width:1040px}
  .kp-grid{display:grid;grid-template-columns:1fr 1fr;gap:28px 22px}
  .kp-chart{grid-column:1 / -1;order:2}.kp-score{order:1;grid-column:1 / -1}.kp-input{order:3}.kp-reward{order:4;align-self:start}
  .kp-chart-box{height:320px}
}
`;
