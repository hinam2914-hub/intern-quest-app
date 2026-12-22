"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Item = { id: string; image_id: string; name: string; description: string | null; price: number; rarity: string; sort_order: number; is_active: boolean };
type Purchase = { id: string; user_id: string; item_id: string; status: string; created_at: string; userName?: string; itemName?: string; price?: number; imageId?: string };

export default function AvatarShopTab() {
  const [tab, setTab] = useState<"pending" | "items" | "history">("pending");
  const [items, setItems] = useState<Item[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [nImageId, setNImageId] = useState("");
  const [nName, setNName] = useState("");
  const [nDesc, setNDesc] = useState("");
  const [nPrice, setNPrice] = useState(500);
  const [nRarity, setNRarity] = useState("normal");

  const load = async () => {
    setLoading(true);
    const { data: its } = await supabase.from("avatar_items").select("*").order("sort_order");
    const list = (its || []) as Item[];
    setItems(list);
    const { data: prs } = await supabase.from("avatar_purchases").select("*").order("created_at", { ascending: false }).limit(200);
    const rows = (prs || []) as Purchase[];
    const uids = [...new Set(rows.map(r => r.user_id))];
    const names: Record<string, string> = {};
    if (uids.length) {
      const { data: profs } = await supabase.from("profiles").select("id,name").in("id", uids);
      (profs || []).forEach((p: any) => { names[p.id] = p.name; });
    }
    const imap: Record<string, Item> = {};
    list.forEach(i => { imap[i.id] = i; });
    setPurchases(rows.map(r => ({ ...r, userName: names[r.user_id] || "不明", itemName: imap[r.item_id]?.name || "?", price: imap[r.item_id]?.price || 0, imageId: imap[r.item_id]?.image_id })));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const approve = async (p: Purchase) => {
    if (busy) return;
    setBusy(p.id);
    const cost = p.price || 0;
    const { data: up } = await supabase.from("user_points").select("points").eq("id", p.user_id).single();
    const cur = (up as any)?.points || 0;
    if (cur < cost) { setMsg("ポイント不足のため承認できません"); setBusy(null); setTimeout(() => setMsg(""), 3000); return; }
    await supabase.from("user_points").update({ points: cur - cost }).eq("id", p.user_id);
    await supabase.from("points_history").insert({ user_id: p.user_id, change: -cost, reason: `avatar_${p.itemName}` });
    await supabase.from("avatar_purchases").update({ status: "approved", approved_at: new Date().toISOString() }).eq("id", p.id);
    setBusy(null); load();
  };
  const reject = async (p: Purchase) => {
    if (busy) return;
    setBusy(p.id);
    await supabase.from("avatar_purchases").update({ status: "rejected", approved_at: new Date().toISOString() }).eq("id", p.id);
    setBusy(null); load();
  };
  const addItem = async () => {
    if (!nImageId.trim() || !nName.trim()) { setMsg("画像IDと名前は必須です"); setTimeout(() => setMsg(""), 3000); return; }
    await supabase.from("avatar_items").insert({ image_id: nImageId.trim(), name: nName.trim(), description: nDesc.trim() || null, price: nPrice, rarity: nRarity, sort_order: items.length + 1, is_active: true });
    setNImageId(""); setNName(""); setNDesc(""); setNPrice(500); setNRarity("normal");
    setMsg("✅ アイテムを追加しました");
    load();
  };
  const toggleActive = async (it: Item) => {
    await supabase.from("avatar_items").update({ is_active: !it.is_active }).eq("id", it.id);
    load();
  };

  const pending = purchases.filter(p => p.status === "pending");
  const history = purchases.filter(p => p.status !== "pending");
  const inp: React.CSSProperties = { width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #D6E0F0", background: "#EEF3FB", color: "#172B50", fontSize: 13, outline: "none", boxSizing: "border-box" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ fontSize: 20, fontWeight: 800, color: "#172B50", margin: 0 }}>🛍 アバターショップ管理</h2>
      <div style={{ display: "flex", gap: 8 }}>
        {[{ k: "pending", l: `承認待ち${pending.length > 0 ? ` (${pending.length})` : ""}` }, { k: "items", l: "アイテム管理" }, { k: "history", l: "履歴" }].map(t => (
          <button key={t.k} onClick={() => setTab(t.k as any)} style={{ padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, background: tab === t.k ? "linear-gradient(180deg,#2f6ad1,#1454B8)" : "#EEF3FB", color: tab === t.k ? "#fff" : "#64748b" }}>{t.l}</button>
        ))}
      </div>
      {msg && <div style={{ fontSize: 13, fontWeight: 700, color: "#059669" }}>{msg}</div>}

      {loading ? <p style={{ color: "#64748b", fontSize: 13 }}>読み込み中...</p> : tab === "items" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ padding: 20, borderRadius: 14, background: "rgba(20,84,184,0.06)", border: "1px solid rgba(20,84,184,0.25)" }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, color: "#1454B8", marginBottom: 6 }}>NEW ITEM</div>
            <div style={{ fontSize: 11.5, color: "#64748b", marginBottom: 14 }}>画像を public/avatars/ に置いてから、そのファイル名（拡張子なし）を画像IDに入力してください</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <input value={nImageId} onChange={e => setNImageId(e.target.value)} placeholder="画像ID（例: crown_gold）" style={inp} />
              <input value={nName} onChange={e => setNName(e.target.value)} placeholder="表示名（例: 王冠）" style={inp} />
            </div>
            <input value={nDesc} onChange={e => setNDesc(e.target.value)} placeholder="説明" style={{ ...inp, marginBottom: 10 }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
              <div><div style={{ fontSize: 11, color: "#64748b", marginBottom: 4 }}>価格(pt)</div><input type="number" value={nPrice} onChange={e => setNPrice(parseInt(e.target.value) || 0)} style={inp} /></div>
              <div><div style={{ fontSize: 11, color: "#64748b", marginBottom: 4 }}>レアリティ</div>
                <select value={nRarity} onChange={e => setNRarity(e.target.value)} style={{ ...inp, background: "#fff" }}>
                  <option value="normal">ノーマル</option><option value="rare">レア</option><option value="epic">エピック</option><option value="legend">レジェンド</option>
                </select>
              </div>
            </div>
            <button onClick={addItem} style={{ padding: "10px 24px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, color: "#fff", background: "linear-gradient(180deg,#2f6ad1,#1454B8)" }}>アイテムを追加</button>
          </div>
          {items.map(it => (
            <div key={it.id} style={{ padding: "12px 16px", borderRadius: 12, background: "#F4F7FC", border: "1px solid #D6E0F0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, opacity: it.is_active ? 1 : 0.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/avatars/${it.image_id}.png`} alt="" style={{ width: 44, height: 44, objectFit: "contain", borderRadius: 8, background: "#F4F7FC" }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#172B50" }}>{it.name}</div>
                  <div style={{ fontSize: 11, color: "#64748b" }}>{it.image_id} ／ {it.price}pt ／ {it.rarity}</div>
                </div>
              </div>
              <button onClick={() => toggleActive(it)} style={{ padding: "6px 14px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 11.5, fontWeight: 800, background: it.is_active ? "rgba(248,113,113,0.15)" : "rgba(52,211,153,0.15)", color: it.is_active ? "#dc2626" : "#059669" }}>{it.is_active ? "非公開" : "公開"}</button>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {(tab === "pending" ? pending : history).length === 0 ? (
            <p style={{ color: "#64748b", fontSize: 13 }}>{tab === "pending" ? "承認待ちの申請はありません" : "履歴はありません"}</p>
          ) : (tab === "pending" ? pending : history).map(p => (
            <div key={p.id} style={{ padding: "12px 16px", borderRadius: 12, background: "#F4F7FC", border: "1px solid #D6E0F0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                {p.imageId && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={`/avatars/${p.imageId}.png`} alt="" style={{ width: 40, height: 40, objectFit: "contain", borderRadius: 8, background: "#F4F7FC" }} />
                )}
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#172B50" }}>{p.userName} <span style={{ color: "#1454B8" }}>／ {p.itemName}</span> <span style={{ color: "#b45309" }}>{p.price}pt</span></div>
                  <div style={{ fontSize: 11, color: "#64748b" }}>{new Date(p.created_at).toLocaleString("ja-JP")}</div>
                </div>
              </div>
              {tab === "pending" ? (
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => approve(p)} disabled={busy === p.id} style={{ padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, background: "linear-gradient(135deg, #10b981, #059669)", color: "#fff", opacity: busy === p.id ? 0.5 : 1 }}>✅ 承認</button>
                  <button onClick={() => reject(p)} disabled={busy === p.id} style={{ padding: "9px 16px", borderRadius: 10, border: "1px solid #D6E0F0", cursor: "pointer", fontSize: 13, fontWeight: 800, background: "#EEF3FB", color: "#dc2626", opacity: busy === p.id ? 0.5 : 1 }}>却下</button>
                </div>
              ) : (
                <span style={{ fontSize: 12, fontWeight: 800, color: p.status === "approved" ? "#059669" : "#dc2626" }}>{p.status === "approved" ? "承認済み" : "却下"}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
