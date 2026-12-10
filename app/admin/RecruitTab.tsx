"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { MT_GOAL, MT_STRAY, mergedTeamName, monthStartJST, teamKey } from "../lib/mentsunaTeam";

const ACTION_LABEL: Record<string, string> = {
  dm: "DM",
  mentsuna: "メンツナ",
  interview: "面談",
  saiyo_interview: "採用面談",
  hire: "入社",
};

// 承認で入るポイントは、申請の中の数字ではなく、ここで種類から決める（学生側の画面が送った数字は信用しない）。
// メンツナは2種類：普通15pt／リファラル30pt。リファラルは、メモの先頭が「リファラル」の申請。DMはこの画面を通らない。
const REFERRAL_TAG = "リファラル";
const FIXED_PT: Record<string, number> = { mentsuna: 15, interview: 30, saiyo_interview: 50, hire: 100 };
const isReferral = (r: { action_type: string; note: string | null }) => r.action_type === "mentsuna" && (r.note ?? "").startsWith(REFERRAL_TAG);
const labelOf = (r: { action_type: string; note: string | null }) => isReferral(r) ? "リファラルのメンツナ" : (ACTION_LABEL[r.action_type] || r.action_type);
/** 承認ずみ・却下ずみは記録どおり。承認待ちは、種類から決めた点数（1件ぶん）。一覧にない種類だけ、申請の数字を使う */
const ptOf = (r: { action_type: string; note: string | null; points: number; status: string }) =>
  r.status !== "pending" ? r.points : isReferral(r) ? 30 : (FIXED_PT[r.action_type] ?? r.points);

type Row = {
  id: string;
  user_id: string;
  action_type: string;
  count: number;
  points: number;
  note: string | null;
  status: string;
  created_at: string;
  approved_at: string | null;
  name?: string;
};

export default function RecruitTab() {
  const [tab, setTab] = useState<"pending" | "history" | "add" | "team">("pending");
  // チーム別メンツナ数（ランキングに出す数字。管理者が入力する）
  const [tRows, setTRows] = useState<{ key: string; label: string; val: string }[]>([]);
  const [tMsg, setTMsg] = useState("");
  const tMonth = monthStartJST();
  const loadTeams = async () => {
    const [{ data: teams }, { data: cur, error }] = await Promise.all([
      supabase.from("teams").select("name"),
      supabase.from("mentsuna_team_counts").select("team_key, count").eq("month", tMonth),
    ]);
    if (error) { setTMsg("表がまだありません。mentsuna_team_20261210.sql を実行してください。"); return; }
    const have: Record<string, number> = {}; (cur || []).forEach((r: { team_key: string; count: number }) => { have[r.team_key] = r.count; });
    const seen = new Set<string>(); const list: { key: string; label: string; val: string }[] = [];
    [...(teams || [])].map((t: { name: string }) => mergedTeamName(t.name) ?? t.name).sort((a, b) => a.localeCompare(b, "ja")).forEach((nm) => {
      const k = teamKey(nm); if (!k || seen.has(k)) return; seen.add(k); list.push({ key: k, label: nm, val: String(have[k] ?? 0) });
    });
    list.push({ key: MT_STRAY, label: "流れ弾（チームなし）", val: String(have[MT_STRAY] ?? 0) }, { key: MT_GOAL, label: "今月の目標", val: String(have[MT_GOAL] ?? 0) });
    setTRows(list);
  };
  // 個人別メンツナ数（ランキングの「メンツナ 個人(今月)」に出す数字）
  const [mRows, setMRows] = useState<{ id: string; name: string; val: string; ref: string }[]>([]);
  const [mAdd, setMAdd] = useState("");
  const [hasRef, setHasRef] = useState(true);   // 「うちリファラル」の列があるか（newyear_cup_20261210.sql で足す）
  const loadMembers = async () => {
    const { data: cur, error } = await supabase.from("mentsuna_member_counts").select("*").eq("month", tMonth);
    if (error) { setMRows([]); return; }
    const ids = (cur || []).map((r: { user_id: string }) => r.user_id);
    const nm: Record<string, string> = {};
    if (ids.length) { const { data: ps } = await supabase.from("profiles").select("id, name").in("id", ids); (ps || []).forEach((p2: { id: string; name: string }) => { nm[p2.id] = p2.name; }); }
    setHasRef((cur || []).length === 0 || "referral_count" in ((cur || [])[0] ?? {}));
    setMRows((cur || []).map((r: { user_id: string; count: number; referral_count?: number }) => ({ id: r.user_id, name: nm[r.user_id] || "不明", val: String(r.count), ref: String(r.referral_count ?? 0) })).sort((a, b) => Number(b.val) - Number(a.val)));
  };
  const saveMembers = async () => {
    if (busy) return;
    setBusy("member"); setTMsg("");
    const rows = mRows.map((r) => { const c = Math.max(0, Math.floor(Number(r.val) || 0)); const base = { month: tMonth, user_id: r.id, count: c, updated_at: new Date().toISOString() }; return hasRef ? { ...base, referral_count: Math.min(c, Math.max(0, Math.floor(Number(r.ref) || 0))) } : base; });
    const { error } = rows.length ? await supabase.from("mentsuna_member_counts").upsert(rows, { onConflict: "month,user_id" }) : { error: null };
    setBusy(null); setTMsg(error ? "個人の数字を保存できませんでした（mentsuna_member_20261210.sql の実行と、管理者の登録を確認してください）。" : "個人の数字を保存しました。0件にした人は、ランキングに出ません。");
    if (!error) loadMembers();
  };
  const saveTeams = async () => {
    if (busy) return;
    const rows = tRows.map((r) => ({ month: tMonth, team_key: r.key, count: Math.max(0, Math.floor(Number(r.val) || 0)), updated_at: new Date().toISOString() }));
    setBusy("team"); setTMsg("");
    const { error } = await supabase.from("mentsuna_team_counts").upsert(rows, { onConflict: "month,team_key" });
    setBusy(null); setTMsg(error ? "保存できませんでした（管理者として登録されているか確認してください）。" : "保存しました。ランキングの「メンツナ(今月)」に反映されます。");
    if (!error) loadTeams();
  };
  // 管理者から追加する（学生の申請を待たずに、承認ずみの記録として入れる）
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [addUser, setAddUser] = useState("");
  const [addKind, setAddKind] = useState("mentsuna");
  const [addMemo, setAddMemo] = useState("");
  const [addMsg, setAddMsg] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("recruit_progress")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    const list = data || [];
    const ids = [...new Set(list.map((r: Row) => r.user_id))];
    const names: Record<string, string> = {};
    if (ids.length > 0) {
      const { data: profs } = await supabase.from("profiles").select("id,name").in("id", ids);
      (profs || []).forEach((p: { id: string; name: string }) => { names[p.id] = p.name; });
    }
    setRows(list.map((r: Row) => ({ ...r, name: names[r.user_id] || "不明" })));
    setLoading(false);
  };

  useEffect(() => {
    load();
    supabase.from("profiles").select("id, name").eq("is_active", true).order("name").then(({ data }) => setPeople((data as { id: string; name: string }[]) || []));
  }, []);

  /** 追加できる種類。点数は承認のときと同じ決まり（メンツナ15／リファラル30／面談30／採用面談50／入社100） */
  const ADD_KINDS = [
    { key: "mentsuna", action: "mentsuna", label: "メンツナ（面談設定）", pt: 15, tag: "" },
    { key: "mentsuna_referral", action: "mentsuna", label: "リファラルのメンツナ", pt: 30, tag: REFERRAL_TAG },
    { key: "interview", action: "interview", label: "面談", pt: 30, tag: "" },
    { key: "saiyo_interview", action: "saiyo_interview", label: "採用面談", pt: 50, tag: "" },
    { key: "hire", action: "hire", label: "入社", pt: 100, tag: "" },
  ];
  const addRecord = async () => {
    const k = ADD_KINDS.find((x) => x.key === addKind);
    const who = people.find((x) => x.id === addUser);
    if (!k || !who || busy) { setAddMsg("対象の人と種類を選んでください。"); return; }
    if (!window.confirm(`${who.name} さんに「${k.label}」を1件追加し、${k.pt}pt を付けます。よろしいですか？`)) return;
    setBusy("add"); setAddMsg("");
    const note = [k.tag, "管理者が追加", addMemo.trim()].filter(Boolean).join("／");
    // 先に記録を入れ、入ったときだけポイントを付ける（記録なしでポイントだけ入るのを防ぐ）
    const { error } = await supabase.from("recruit_progress").insert([{ user_id: who.id, action_type: k.action, count: 1, points: k.pt, note, status: "approved", approved_at: new Date().toISOString() }]);
    if (error) { setBusy(null); setAddMsg("追加できませんでした（記録を入れる権限がない可能性があります）。ポイントは付けていません。"); return; }
    const { data: up } = await supabase.from("user_points").select("points").eq("id", who.id).single();
    if (up) await supabase.from("user_points").update({ points: (up.points || 0) + k.pt }).eq("id", who.id);
    await supabase.from("points_history").insert({ user_id: who.id, change: k.pt, reason: "HRキャンペーン承認: " + k.label.replace("（面談設定）", "") });
    setBusy(null); setAddMemo(""); setAddMsg(`${who.name} さんに「${k.label}」を追加しました（+${k.pt}pt）。`);
    load();
  };

  const approve = async (r: Row) => {
    if (busy) return;
    setBusy(r.id);
    const pt = ptOf(r);
    const { data: up } = await supabase.from("user_points").select("points").eq("id", r.user_id).single();
    if (up) {
      await supabase.from("user_points").update({ points: (up.points || 0) + pt }).eq("id", r.user_id);
    }
    await supabase.from("points_history").insert({
      user_id: r.user_id,
      change: pt,
      reason: "HRキャンペーン承認: " + labelOf(r),
    });
    await supabase.from("recruit_progress").update({ status: "approved", approved_at: new Date().toISOString(), points: pt }).eq("id", r.id);
    setBusy(null);
    load();
  };

  const reject = async (r: Row) => {
    if (busy) return;
    setBusy(r.id);
    await supabase.from("recruit_progress").update({ status: "rejected", approved_at: new Date().toISOString() }).eq("id", r.id);
    setBusy(null);
    load();
  };

  const pending = rows.filter((r) => r.status === "pending");
  const history = rows.filter((r) => r.status !== "pending");
  const shown = tab === "pending" ? pending : history;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ fontSize: 20, fontWeight: 800, color: "#fff", margin: 0 }}>🎯 HRキャンペーン承認</h2>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={() => setTab("pending")} style={{ padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, background: tab === "pending" ? "linear-gradient(135deg, #8b5cf6, #6366f1)" : "rgba(255,255,255,0.06)", color: tab === "pending" ? "#fff" : "#9ca3af" }}>
          承認待ち{pending.length > 0 ? ` (${pending.length})` : ""}
        </button>
        <button onClick={() => setTab("history")} style={{ padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, background: tab === "history" ? "linear-gradient(135deg, #8b5cf6, #6366f1)" : "rgba(255,255,255,0.06)", color: tab === "history" ? "#fff" : "#9ca3af" }}>
          履歴
        </button>
        <button onClick={() => { setTab("team"); loadTeams(); loadMembers(); }} style={{ padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, background: tab === "team" ? "linear-gradient(135deg, #8b5cf6, #6366f1)" : "rgba(255,255,255,0.06)", color: tab === "team" ? "#fff" : "#9ca3af" }}>
          メンツナ数（ランキング）
        </button>
        <button onClick={() => setTab("add")} style={{ padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, background: tab === "add" ? "linear-gradient(135deg, #8b5cf6, #6366f1)" : "rgba(255,255,255,0.06)", color: tab === "add" ? "#fff" : "#9ca3af" }}>
          ＋ 追加する
        </button>
      </div>
      {tab === "team" ? (
        <div style={{ background: "rgba(30,30,50,0.8)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "18px", display: "grid", gap: 10, maxWidth: 460 }}>
          <div style={{ color: "#d1d5db", fontSize: 13, lineHeight: 1.7 }}>{tMonth.slice(0, 7).replace("-", "年")}月の、チームごとのメンツナ数です。ここの数字が、ランキングの「メンツナ(今月)」にそのまま出ます。月が変わると、0から入力し直します。</div>
          {tRows.map((r, i) => (
            <label key={r.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, color: i >= tRows.length - 2 ? "#fbbf24" : "#fff", fontSize: 14, fontWeight: 800 }}>
              {r.label}
              <input type="number" min={0} value={r.val} onChange={(e) => setTRows((p) => p.map((x) => x.key === r.key ? { ...x, val: e.target.value } : x))} style={{ width: 90, padding: "8px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.2)", background: "#1f2037", color: "#fff", fontSize: 16, textAlign: "center", fontWeight: 800 }} />
            </label>
          ))}
          {tRows.length > 0 && <div style={{ color: "#9ca3af", fontSize: 12 }}>チームの合計：{tRows.slice(0, -2).reduce((n, r) => n + (Number(r.val) || 0), 0)}件</div>}
          <button onClick={saveTeams} disabled={busy === "team" || tRows.length === 0} style={{ padding: "11px 16px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 14, fontWeight: 800, background: "linear-gradient(135deg, #10b981, #059669)", color: "#fff", opacity: busy === "team" || tRows.length === 0 ? 0.5 : 1 }}>{busy === "team" ? "保存中…" : "チームの数字を保存する"}</button>
          <div style={{ borderTop: "1px solid rgba(255,255,255,0.12)", marginTop: 8, paddingTop: 12, color: "#d1d5db", fontSize: 13, lineHeight: 1.7 }}>個人ごとのメンツナ数です。ランキングの「メンツナ 個人(今月)」に出ます。ポイントは付きません。</div>
          {mRows.map((r) => (
            <label key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, color: "#fff", fontSize: 14, fontWeight: 800 }}>
              <span style={{ flex: 1, minWidth: 0 }}>{r.name}</span>
              {hasRef && <span style={{ fontSize: 11, color: "#9ca3af", display: "flex", alignItems: "center", gap: 4 }}>うちリファラル<input type="number" min={0} value={r.ref} onChange={(e) => setMRows((p2) => p2.map((x) => x.id === r.id ? { ...x, ref: e.target.value } : x))} style={{ width: 56, padding: "8px 4px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.2)", background: "#1f2037", color: "#fbbf24", fontSize: 15, textAlign: "center", fontWeight: 800 }} /></span>}
              <input type="number" min={0} value={r.val} onChange={(e) => setMRows((p2) => p2.map((x) => x.id === r.id ? { ...x, val: e.target.value } : x))} style={{ width: 90, padding: "8px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.2)", background: "#1f2037", color: "#fff", fontSize: 16, textAlign: "center", fontWeight: 800 }} />
            </label>
          ))}
          <div style={{ display: "flex", gap: 8 }}>
            <select value={mAdd} onChange={(e) => setMAdd(e.target.value)} style={{ flex: 1, minWidth: 0, padding: "9px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.2)", background: "#1f2037", color: "#fff", fontSize: 14 }}>
              <option value="">人を足す…</option>
              {people.filter((u) => !mRows.some((r) => r.id === u.id)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            <button onClick={() => { const u = people.find((x) => x.id === mAdd); if (u) { setMRows((p2) => [...p2, { id: u.id, name: u.name, val: "1", ref: "0" }]); setMAdd(""); } }} disabled={!mAdd} style={{ padding: "9px 14px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.08)", color: "#fff", fontWeight: 800, fontSize: 13, cursor: "pointer", opacity: mAdd ? 1 : 0.5 }}>足す</button>
          </div>
          {mRows.length > 0 && <div style={{ color: "#9ca3af", fontSize: 12 }}>個人の合計：{mRows.reduce((n, r) => n + (Number(r.val) || 0), 0)}件</div>}
          <button onClick={saveMembers} disabled={busy === "member"} style={{ padding: "11px 16px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 14, fontWeight: 800, background: "linear-gradient(135deg, #10b981, #059669)", color: "#fff", opacity: busy === "member" ? 0.5 : 1 }}>{busy === "member" ? "保存中…" : "個人の数字を保存する"}</button>
          {tMsg && <div style={{ color: "#fbbf24", fontSize: 13, fontWeight: 800, lineHeight: 1.6 }}>{tMsg}</div>}
        </div>
      ) : tab === "add" ? (
        <div style={{ background: "rgba(30,30,50,0.8)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "18px", display: "grid", gap: 12, maxWidth: 560 }}>
          <div style={{ color: "#d1d5db", fontSize: 13, lineHeight: 1.7 }}>学生の申請を待たずに、管理者が記録を入れます。入れた時点で承認ずみになり、ポイントが付きます。</div>
          <label style={{ color: "#9ca3af", fontSize: 12, fontWeight: 800 }}>対象の人
            <select value={addUser} onChange={(e) => setAddUser(e.target.value)} style={{ display: "block", width: "100%", marginTop: 4, padding: "10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.2)", background: "#1f2037", color: "#fff", fontSize: 14 }}>
              <option value="">選んでください</option>
              {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label style={{ color: "#9ca3af", fontSize: 12, fontWeight: 800 }}>種類
            <select value={addKind} onChange={(e) => setAddKind(e.target.value)} style={{ display: "block", width: "100%", marginTop: 4, padding: "10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.2)", background: "#1f2037", color: "#fff", fontSize: 14 }}>
              {ADD_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}（+{k.pt}pt）</option>)}
            </select>
          </label>
          <label style={{ color: "#9ca3af", fontSize: 12, fontWeight: 800 }}>メモ（任意）
            <input value={addMemo} onChange={(e) => setAddMemo(e.target.value)} maxLength={200} placeholder="例：12/9 に面談を設定" style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, padding: "10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.2)", background: "#1f2037", color: "#fff", fontSize: 14 }} />
          </label>
          <button onClick={addRecord} disabled={busy === "add" || !addUser} style={{ padding: "11px 16px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 14, fontWeight: 800, background: "linear-gradient(135deg, #10b981, #059669)", color: "#fff", opacity: busy === "add" || !addUser ? 0.5 : 1 }}>{busy === "add" ? "追加中…" : "1件追加する"}</button>
          {addMsg && <div style={{ color: "#fbbf24", fontSize: 13, fontWeight: 800, lineHeight: 1.6 }}>{addMsg}</div>}
        </div>
      ) : loading ? (
        <p style={{ color: "#9ca3af", fontSize: 13 }}>読み込み中...</p>
      ) : shown.length === 0 ? (
        <p style={{ color: "#6b7280", fontSize: 13 }}>{tab === "pending" ? "承認待ちの申請はありません" : "履歴はありません"}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {shown.map((r) => (
            <div key={r.id} style={{ background: "rgba(30,30,50,0.8)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "16px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ color: "#fff", fontWeight: 800, fontSize: 14 }}>
                  {r.name} <span style={{ color: "#a78bfa" }}>／ {labelOf(r)} ×{r.count}</span> <span style={{ color: "#fbbf24" }}>+{ptOf(r)}pt</span>
                </div>
                {r.note && <div style={{ color: "#9ca3af", fontSize: 12, marginTop: 4 }}>📝 {r.note}</div>}
                <div style={{ color: "#6b7280", fontSize: 11, marginTop: 4 }}>{new Date(r.created_at).toLocaleString("ja-JP")}</div>
              </div>
              {tab === "pending" ? (
                <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                  <button onClick={() => approve(r)} disabled={busy === r.id} style={{ padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, background: "linear-gradient(135deg, #10b981, #059669)", color: "#fff", opacity: busy === r.id ? 0.5 : 1 }}>✅ 承認</button>
                  <button onClick={() => reject(r)} disabled={busy === r.id} style={{ padding: "9px 16px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.15)", cursor: "pointer", fontSize: 13, fontWeight: 800, background: "rgba(255,255,255,0.05)", color: "#f87171", opacity: busy === r.id ? 0.5 : 1 }}>却下</button>
                </div>
              ) : (
                <span style={{ fontSize: 12, fontWeight: 800, flexShrink: 0, color: r.status === "approved" ? "#34d399" : "#f87171" }}>
                  {r.status === "approved" ? "承認済み" : "却下"}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
