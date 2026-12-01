"use client";
// SKILL WORLD の進捗を全員ぶん見る（読み取り専用）。
// 元データは user_skills（本人がスキルワールドを開いたとき、または「スキル認定」の全員再評価で保存される解除記録）。
// この画面はデータを一切書き換えない。
import { Fragment, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { CATEGORIES } from "../lib/skills";

type Node = { id: string; name: string; category: string; order_no: number };
type Person = { id: string; name: string; dept: string; got: Record<string, string>; byCat: Record<string, number>; total: number; last: string | null };

const PAGE = 1000;
/** 1,000件の上限を超えても全件読む */
async function fetchAll(table: string, cols: string, orderCol: string): Promise<any[]> {
    const out: any[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase.from(table).select(cols).order(orderCol).range(from, from + PAGE - 1);
        if (error || !data) break;
        out.push(...data);
        if (data.length < PAGE) break;
    }
    return out;
}
const day = (iso: string | null) => iso ? new Date(iso).toLocaleDateString("ja-JP", { year: "2-digit", month: "numeric", day: "numeric" }) : "—";
const DAY_MS = 86400000;

export default function SkillProgressTab() {
    const [nodes, setNodes] = useState<Node[]>([]);
    const [people, setPeople] = useState<Person[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [view, setView] = useState<"people" | "skills">("people");
    const [filter, setFilter] = useState<"all" | "stalled" | "zero">("all");
    const [sort, setSort] = useState<"total_desc" | "total_asc" | "last" | "name">("total_desc");
    const [dept, setDept] = useState("");
    const [q, setQ] = useState("");
    const [openUser, setOpenUser] = useState<string | null>(null);
    const [openNode, setOpenNode] = useState<string | null>(null);

    useEffect(() => {
        (async () => {
            const [{ data: profs, error: e1 }, { data: depts }, { data: ns, error: e2 }, us] = await Promise.all([
                supabase.from("profiles").select("id, name, department_id").eq("is_active", true).order("name"),
                supabase.from("departments").select("id, name"),
                supabase.from("skill_nodes").select("id, name, category, order_no").eq("is_active", true).order("category").order("order_no"),
                fetchAll("user_skills", "user_id, node_id, unlocked_at", "unlocked_at"),
            ]);
            if (e1 || e2) { setFailed(true); setLoading(false); return; }
            const nodeList = (ns || []) as Node[];
            const active = new Set(nodeList.map((n) => n.id));
            const catOf: Record<string, string> = {}; nodeList.forEach((n) => { catOf[n.id] = n.category; });
            const dn: Record<string, string> = {}; (depts || []).forEach((d: any) => { dn[d.id] = d.name; });
            const got: Record<string, Record<string, string>> = {};
            us.forEach((u: any) => { if (!active.has(u.node_id)) return; (got[u.user_id] ||= {})[u.node_id] = u.unlocked_at || ""; });
            setNodes(nodeList);
            setPeople(((profs || []) as any[]).map((p) => {
                const g = got[p.id] || {}; const byCat: Record<string, number> = {}; let last: string | null = null;
                Object.entries(g).forEach(([nid, at]) => { byCat[catOf[nid]] = (byCat[catOf[nid]] || 0) + 1; if (at && (!last || at > last)) last = at; });
                return { id: p.id, name: p.name || "名前未設定", dept: dn[p.department_id] || "", got: g, byCat, total: Object.keys(g).length, last };
            }));
            setLoading(false);
        })();
    }, []);

    const cats = useMemo(() => CATEGORIES.filter((c) => nodes.some((n) => n.category === c.key)), [nodes]);
    const catTotal = useMemo(() => { const m: Record<string, number> = {}; nodes.forEach((n) => { m[n.category] = (m[n.category] || 0) + 1; }); return m; }, [nodes]);
    const depts = useMemo(() => Array.from(new Set(people.map((p) => p.dept).filter(Boolean))).sort(), [people]);
    const isStalled = (p: Person) => !p.last || Date.now() - new Date(p.last).getTime() > 30 * DAY_MS;

    const scoped = useMemo(() => people.filter((p) => (!dept || p.dept === dept)), [people, dept]);
    const list = useMemo(() => {
        const s = q.trim();
        const l = scoped.filter((p) => {
            if (s && !p.name.includes(s) && !p.dept.includes(s)) return false;
            if (filter === "stalled") return isStalled(p);
            if (filter === "zero") return p.total === 0;
            return true;
        });
        const cmp: Record<typeof sort, (a: Person, b: Person) => number> = {
            total_desc: (a, b) => b.total - a.total || a.name.localeCompare(b.name, "ja"),
            total_asc: (a, b) => a.total - b.total || a.name.localeCompare(b.name, "ja"),
            last: (a, b) => (b.last || "").localeCompare(a.last || ""),
            name: (a, b) => a.name.localeCompare(b.name, "ja"),
        };
        return [...l].sort(cmp[sort]);
    }, [scoped, q, filter, sort]);

    const box: React.CSSProperties = { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 14, marginBottom: 12 };
    const btn = (on: boolean): React.CSSProperties => ({ padding: "6px 12px", borderRadius: 999, border: "1px solid " + (on ? "#818cf8" : "rgba(255,255,255,.15)"), background: on ? "rgba(129,140,248,.2)" : "transparent", color: on ? "#c7d2fe" : "rgba(255,255,255,.6)", fontSize: 12, fontWeight: 700, cursor: "pointer" });
    const sel: React.CSSProperties = { padding: "7px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,.15)", background: "#1b1f3a", color: "#fff", fontSize: 12.5 };
    const th: React.CSSProperties = { padding: "10px 8px", whiteSpace: "nowrap" };
    const bar = (v: number, max: number, color: string) => (
        <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,.1)", overflow: "hidden", minWidth: 48 }}>
            <div style={{ width: `${max ? Math.round((v / max) * 100) : 0}%`, height: "100%", background: color }} />
        </div>
    );

    if (loading) return <div style={{ color: "rgba(255,255,255,.5)", padding: 20 }}>読み込み中…</div>;
    if (failed) return <div style={{ ...box, color: "#fca5a5", fontSize: 13 }}>スキルの進捗を読み込めませんでした。時間をおいて開き直してください。</div>;

    const avg = scoped.length ? (scoped.reduce((s, p) => s + p.total, 0) / scoped.length) : 0;
    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: "#fff", marginBottom: 4 }}>スキルの進捗（全員）</h2>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,.5)", marginBottom: 12, lineHeight: 1.7 }}>
                在籍中の {people.length}人・{nodes.length}スキルが対象です。解除の記録は、本人がスキルワールドを開いたときに保存されます。最新にそろえたいときは、先に「スキル認定」の「全メンバーを再評価」を実行してください。
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
                <div style={box}><div style={{ fontSize: 11, color: "rgba(255,255,255,.5)" }}>1人あたりの平均</div><div style={{ fontSize: 22, fontWeight: 800, color: "#fff" }}>{avg.toFixed(1)}<span style={{ fontSize: 12, color: "rgba(255,255,255,.5)" }}> / {nodes.length}</span></div></div>
                <div style={box}><div style={{ fontSize: 11, color: "rgba(255,255,255,.5)" }}>まだ0個の人</div><div style={{ fontSize: 22, fontWeight: 800, color: "#f87171" }}>{scoped.filter((p) => p.total === 0).length}<span style={{ fontSize: 12, color: "rgba(255,255,255,.5)" }}> 人</span></div></div>
                <div style={box}><div style={{ fontSize: 11, color: "rgba(255,255,255,.5)" }}>30日間解除なし</div><div style={{ fontSize: 22, fontWeight: 800, color: "#fbbf24" }}>{scoped.filter(isStalled).length}<span style={{ fontSize: 12, color: "rgba(255,255,255,.5)" }}> 人</span></div></div>
                <div style={box}><div style={{ fontSize: 11, color: "rgba(255,255,255,.5)" }}>全部解除した人</div><div style={{ fontSize: 22, fontWeight: 800, color: "#34d399" }}>{nodes.length ? scoped.filter((p) => p.total === nodes.length).length : 0}<span style={{ fontSize: 12, color: "rgba(255,255,255,.5)" }}> 人</span></div></div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
                <button style={btn(view === "people")} onClick={() => setView("people")}>人ごと</button>
                <button style={btn(view === "skills")} onClick={() => setView("skills")}>スキルごと</button>
                <select value={dept} onChange={(e) => setDept(e.target.value)} style={{ ...sel, marginLeft: "auto" }} aria-label="事業部で絞り込み">
                    <option value="">全事業部</option>
                    {depts.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
            </div>

            {view === "people" && (
                <>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
                        <button style={btn(filter === "all")} onClick={() => setFilter("all")}>全員</button>
                        <button style={btn(filter === "stalled")} onClick={() => setFilter("stalled")}>30日間解除なし</button>
                        <button style={btn(filter === "zero")} onClick={() => setFilter("zero")}>まだ0個</button>
                        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} style={sel} aria-label="並べ替え">
                            <option value="total_desc">解除数が多い順</option>
                            <option value="total_asc">解除数が少ない順</option>
                            <option value="last">最近解除した順</option>
                            <option value="name">名前順</option>
                        </select>
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="名前・事業部で検索" style={{ marginLeft: "auto", minWidth: 160, padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,.15)", background: "rgba(255,255,255,.05)", color: "#fff", fontSize: 13 }} />
                    </div>
                    <div style={{ ...box, padding: 0, maxHeight: "62vh", overflow: "auto", overscrollBehavior: "contain" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, color: "rgba(255,255,255,.85)" }}>
                            <thead>
                                <tr style={{ position: "sticky", top: 0, background: "#1b1f3a", textAlign: "left", fontSize: 11, color: "rgba(255,255,255,.5)", zIndex: 1 }}>
                                    <th style={{ ...th, paddingLeft: 12 }}>名前（{list.length}人）</th>
                                    <th style={th}>合計</th>
                                    {cats.map((c) => <th key={c.key} style={th}><span style={{ color: c.color }}>●</span> {c.label}</th>)}
                                    <th style={th}>最後に解除した日</th>
                                </tr>
                            </thead>
                            <tbody>
                                {list.length === 0 && <tr><td colSpan={cats.length + 3} style={{ padding: 20, textAlign: "center", color: "rgba(255,255,255,.4)" }}>該当する人はいません</td></tr>}
                                {list.map((p) => (
                                    <Fragment key={p.id}>
                                        <tr onClick={() => setOpenUser(openUser === p.id ? null : p.id)} style={{ borderTop: "1px solid rgba(255,255,255,.06)", cursor: "pointer", background: openUser === p.id ? "rgba(129,140,248,.08)" : undefined }}>
                                            <td style={{ padding: "9px 12px" }}><div style={{ fontWeight: 700 }}>{p.name}</div><div style={{ fontSize: 10.5, color: "rgba(255,255,255,.4)" }}>{p.dept}</div></td>
                                            <td style={{ padding: "9px 8px", minWidth: 90 }}><div style={{ fontWeight: 800, color: "#fff", marginBottom: 4 }}>{p.total}<span style={{ fontWeight: 400, color: "rgba(255,255,255,.4)" }}> / {nodes.length}</span></div>{bar(p.total, nodes.length, "#818cf8")}</td>
                                            {cats.map((c) => <td key={c.key} style={{ padding: "9px 8px", whiteSpace: "nowrap", color: (p.byCat[c.key] || 0) === 0 ? "rgba(255,255,255,.3)" : undefined }}>{p.byCat[c.key] || 0}<span style={{ color: "rgba(255,255,255,.35)" }}> / {catTotal[c.key]}</span></td>)}
                                            <td style={{ padding: "9px 8px", whiteSpace: "nowrap", color: isStalled(p) ? "#fbbf24" : undefined }}>{day(p.last)}</td>
                                        </tr>
                                        {openUser === p.id && (
                                            <tr>
                                                <td colSpan={cats.length + 3} style={{ padding: "4px 12px 14px", background: "rgba(129,140,248,.05)" }}>
                                                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 10 }}>
                                                        {cats.map((c) => (
                                                            <div key={c.key}>
                                                                <div style={{ fontSize: 11, fontWeight: 800, color: c.color, margin: "8px 0 4px" }}>{c.label}</div>
                                                                {nodes.filter((n) => n.category === c.key).map((n) => {
                                                                    const at = p.got[n.id];
                                                                    return (
                                                                        <div key={n.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, padding: "3px 0", color: at !== undefined ? "#fff" : "rgba(255,255,255,.35)" }}>
                                                                            <span>{at !== undefined ? "解除 " : "未解除 "}{n.name}</span>
                                                                            {at !== undefined && <span style={{ fontSize: 10.5, color: "rgba(255,255,255,.45)", whiteSpace: "nowrap" }}>{day(at || null)}</span>}
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,.4)" }}>行を押すと、その人のスキルを1つずつ確認できます。</div>
                </>
            )}

            {view === "skills" && (
                <>
                    <div style={{ ...box, padding: 0, maxHeight: "62vh", overflow: "auto", overscrollBehavior: "contain" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, color: "rgba(255,255,255,.85)" }}>
                            <thead>
                                <tr style={{ position: "sticky", top: 0, background: "#1b1f3a", textAlign: "left", fontSize: 11, color: "rgba(255,255,255,.5)", zIndex: 1 }}>
                                    <th style={{ ...th, paddingLeft: 12 }}>スキル</th><th style={th}>部門</th><th style={th}>解除した人（{scoped.length}人中）</th>
                                </tr>
                            </thead>
                            <tbody>
                                {nodes.map((n) => {
                                    const c = CATEGORIES.find((x) => x.key === n.category);
                                    const have = scoped.filter((p) => p.got[n.id] !== undefined);
                                    const open = openNode === n.id;
                                    return (
                                        <Fragment key={n.id}>
                                            <tr onClick={() => setOpenNode(open ? null : n.id)} style={{ borderTop: "1px solid rgba(255,255,255,.06)", cursor: "pointer", background: open ? "rgba(129,140,248,.08)" : undefined }}>
                                                <td style={{ padding: "9px 12px", fontWeight: 700 }}>{n.name}</td>
                                                <td style={{ padding: "9px 8px", whiteSpace: "nowrap", color: c?.color }}>{c?.label || n.category}</td>
                                                <td style={{ padding: "9px 8px", minWidth: 160 }}>
                                                    <div style={{ marginBottom: 4 }}><b style={{ color: "#fff" }}>{have.length}</b><span style={{ color: "rgba(255,255,255,.4)" }}> 人（{scoped.length ? Math.round((have.length / scoped.length) * 100) : 0}%）</span></div>
                                                    {bar(have.length, scoped.length, c?.color || "#818cf8")}
                                                </td>
                                            </tr>
                                            {open && (
                                                <tr>
                                                    <td colSpan={3} style={{ padding: "8px 12px 14px", background: "rgba(129,140,248,.05)", fontSize: 12, lineHeight: 1.9 }}>
                                                        <div style={{ color: "#34d399", fontWeight: 800 }}>解除した人（{have.length}）</div>
                                                        <div style={{ color: "rgba(255,255,255,.8)", marginBottom: 8 }}>{have.length ? have.map((p) => p.name).join("、") : "まだいません"}</div>
                                                        <div style={{ color: "#f87171", fontWeight: 800 }}>まだの人（{scoped.length - have.length}）</div>
                                                        <div style={{ color: "rgba(255,255,255,.6)" }}>{scoped.length - have.length ? scoped.filter((p) => p.got[n.id] === undefined).map((p) => p.name).join("、") : "全員が解除しています"}</div>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,.4)" }}>行を押すと、解除した人・まだの人の名前が出ます。</div>
                </>
            )}
        </div>
    );
}
