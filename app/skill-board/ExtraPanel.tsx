"use client";
// 「やることのマス」と「CAへの道」の詳細パネル。
import { useState } from "react";
import { CA_LEVELS, CA_GATE, type CaStatus, type ExtraDef, type ExtraState } from "./extras";

const KIND_LABEL: Record<string, string> = { course: "学習", challenge: "チャレンジ", practice: "練習" };
const sheet: React.CSSProperties = { position: "absolute", left: "50%", bottom: 0, transform: "translateX(-50%)", width: "min(560px,100%)", maxHeight: "72%", overflowY: "auto", overscrollBehavior: "contain", zIndex: 60, background: "#fff", borderRadius: "24px 24px 0 0", border: "3px solid #D9A441", borderBottom: 0, padding: "20px 20px calc(24px + env(safe-area-inset-bottom, 0px))", boxShadow: "0 -10px 30px rgba(16,47,112,.3)", color: "#172B50", fontFamily: '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif' };
const closeBtn: React.CSSProperties = { position: "absolute", right: 12, top: 10, width: 36, height: 36, borderRadius: "50%", border: 0, background: "#eef2f8", fontSize: 20, cursor: "pointer", color: "#102F70" };
const pill = (bg: string, fg: string): React.CSSProperties => ({ display: "inline-block", fontSize: 12, fontWeight: 900, borderRadius: 999, padding: "3px 11px", background: bg, color: fg });
const goBtn: React.CSSProperties = { display: "block", width: "100%", padding: 13, borderRadius: 14, border: 0, background: "#1454B8", color: "#fff", fontSize: 15, fontWeight: 900, cursor: "pointer" };

export function SpotPanel({ def, st, onClose, onGo }: { def: ExtraDef; st?: ExtraState; onClose: () => void; onGo: (href: string) => void }) {
    const s = st?.state ?? "soon";
    const label = s === "soon" ? "準備中" : s === "done" ? "クリア" : s === "doing" ? "進行中" : "まだ";
    const col = s === "done" ? pill("#fff3d1", "#8a5a00") : s === "doing" ? pill("#e3efff", "#1454B8") : s === "todo" ? pill("#ffe9ef", "#b3264f") : pill("#eef2f8", "#5b6b8c");
    return (
        <div style={sheet} role="dialog" aria-label={def.title} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
            <button style={closeBtn} onClick={onClose} aria-label="閉じる">×</button>
            <div style={{ fontSize: 12, fontWeight: 900, color: "#1454B8" }}>{KIND_LABEL[def.kind]}</div>
            <h3 style={{ fontSize: 20, fontWeight: 900, margin: "2px 0 6px" }}>{def.title}</h3>
            <p style={{ fontSize: 14, lineHeight: 1.7, margin: "0 0 10px" }}>{def.note}</p>
            <div style={{ marginBottom: 12 }}><span style={col}>{label}{st?.total ? `（${st.done} / ${st.total}本）` : ""}</span></div>
            {s === "soon" && <p style={{ fontSize: 13, color: "#6b7a99", margin: 0, lineHeight: 1.7 }}>このマスは準備中です。記録の仕組みができると、ここから挑戦できるようになります。</p>}
            {s !== "soon" && s !== "done" && st?.href && <button style={goBtn} onClick={() => onGo(st.href!)}>{def.kind === "challenge" ? "チャレンジを開く" : "学習を開く"}</button>}
        </div>
    );
}

export function CaPanel({ ca, comment, onClose, onClaim }: { ca: Record<string, CaStatus>; comment: Record<string, string>; onClose: () => void; onClaim: (id: string, text: string, url: string) => Promise<string | null> }) {
    const doneCount = CA_LEVELS.filter((l) => ca[l.id] === "done").length;
    // 順番に進む：1つ前が承認されている段階だけ申告できる
    const gate = ca[CA_GATE.id] ?? "todo";
    const gateOk = gate === "done";
    const next = gateOk ? CA_LEVELS.find((l) => ca[l.id] !== "done") : undefined;
    const target = gateOk ? next?.id : gate === "todo" ? CA_GATE.id : undefined;
    const [text, setText] = useState(""); const [url, setUrl] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
    const send = async () => {
        if (!target || busy) return;
        if (text.trim().length < 5) { setErr("やったことを5文字以上で書いてください。"); return; }
        setBusy(true); setErr("");
        const e = await onClaim(target, text, url);
        setBusy(false);
        if (e) setErr(e); else { setText(""); setUrl(""); }
    };
    const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 10, border: "1.5px solid #c9d6ea", fontSize: 14, color: "#172B50", marginBottom: 8, fontFamily: "inherit" };
    return (
        <div style={sheet} role="dialog" aria-label="CAへの道" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
            <button style={closeBtn} onClick={onClose} aria-label="閉じる">×</button>
            <div style={{ fontSize: 12, fontWeight: 900, color: "#7A5AD9", letterSpacing: 2 }}>CAREER ADVISOR</div>
            <h3 style={{ fontSize: 20, fontWeight: 900, margin: "2px 0 4px" }}>CAへの道　{doneCount} / 12</h3>
            <p style={{ fontSize: 13, lineHeight: 1.7, margin: "0 0 12px", color: "#44557a" }}>内定が出たら入口が開きます。そのあとLv.01から順番に、訓練をして到達基準を満たしたら申告してください。管理者が承認すると次の段階へ進めます。</p>
            <div style={{ borderRadius: 14, padding: "10px 12px", marginBottom: 8, background: gateOk ? "#fff8e3" : "#f1f6ff", border: "1.5px solid " + (gateOk ? "#D9A441" : "#1454B8") }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <b style={{ fontSize: 14 }}>入口　{CA_GATE.title}</b>
                    <span style={gateOk ? pill("#D9A441", "#fff") : gate === "pending" ? pill("#e3efff", "#1454B8") : pill("#1454B8", "#fff")}>{gateOk ? "クリア" : gate === "pending" ? "承認待ち" : "いまここ"}</span>
                </div>
                <div style={{ fontSize: 12.5, color: "#44557a", marginTop: 4, lineHeight: 1.6 }}>{CA_GATE.note}</div>
                {gate === "todo" && (
                    <div style={{ marginTop: 10 }}>
                        {comment[CA_GATE.id] && <div style={{ fontSize: 12.5, color: "#b3264f", background: "#ffe9ef", borderRadius: 10, padding: "8px 10px", marginBottom: 8, lineHeight: 1.6 }}>前回は見送りでした：{comment[CA_GATE.id]}</div>}
                        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="内定が出た時期を書いてください（会社名は書かなくて大丈夫です）" style={{ ...input, resize: "vertical" }} />
                        {err && <div role="alert" style={{ fontSize: 12.5, color: "#b3264f", marginBottom: 8 }}>{err}</div>}
                        <button style={{ ...goBtn, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={send}>{busy ? "送信中…" : "内定が出たことを申告する"}</button>
                    </div>
                )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {CA_LEVELS.map((l) => {
                    const s = ca[l.id] ?? "todo"; const isNext = next?.id === l.id; const locked = s === "todo" && !isNext;
                    return (
                        <div key={l.id} style={{ borderRadius: 14, padding: "10px 12px", background: s === "done" ? "#fff8e3" : isNext ? "#f1f6ff" : "#f6f7fa", border: "1.5px solid " + (s === "done" ? "#D9A441" : isNext ? "#1454B8" : "#e3e8f0"), opacity: locked ? 0.6 : 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <b style={{ fontSize: 14 }}>Lv.{String(l.lv).padStart(2, "0")}　{l.title}</b>
                                <span style={s === "done" ? pill("#D9A441", "#fff") : s === "pending" ? pill("#e3efff", "#1454B8") : isNext ? pill("#1454B8", "#fff") : pill("#e3e8f0", "#6b7a99")}>{s === "done" ? "クリア" : s === "pending" ? "承認待ち" : isNext ? "いまここ" : "まだ"}</span>
                            </div>
                            <div style={{ fontSize: 12.5, color: "#44557a", marginTop: 4, lineHeight: 1.6 }}>訓練：{l.train}</div>
                            <div style={{ fontSize: 12.5, color: "#44557a", lineHeight: 1.6 }}>到達基準：{l.goal}</div>
                            {isNext && s === "todo" && (
                                <div style={{ marginTop: 10 }}>
                                    {comment[l.id] && <div style={{ fontSize: 12.5, color: "#b3264f", background: "#ffe9ef", borderRadius: 10, padding: "8px 10px", marginBottom: 8, lineHeight: 1.6 }}>前回は見送りでした：{comment[l.id]}</div>}
                                    <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="やった訓練と、到達基準を満たしたと言える理由を書いてください" style={{ ...input, resize: "vertical" }} />
                                    <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="スクリプトやシートのURL（任意）" style={input} />
                                    {err && <div role="alert" style={{ fontSize: 12.5, color: "#b3264f", marginBottom: 8 }}>{err}</div>}
                                    <button style={{ ...goBtn, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={send}>{busy ? "送信中…" : "この段階を申告する"}</button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
