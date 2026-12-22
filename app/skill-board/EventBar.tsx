"use client";
// SKILL WORLD の上に出す進捗の帯。全体の進み具合と、1月のイベント（ニューイヤー杯 アプリ部門）で進んだ数を出す。
// 読むだけ。数はサーバー側の cup_items() が数える（skillworld_event_20261222.sql）。未適用・期間外なら全体の進み具合だけ出す。
import { useState } from "react";

export type BarArea = { label: string; done: number; total: number };
export type BarEvent = { state: "none" | "before" | "on" | "after"; items: number };
export type BarNext = { text: string; href: string } | null;

/** 全員の目標と、節目（＋1・＋3・＋5・＋10） */
export const EVENT_GOAL = 3;
export const EVENT_STEPS = [1, 3, 5, 10];
const FONT = 'system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif';

export default function EventBar({ areas, ev, next, isMobile, onGo }: { areas: BarArea[]; ev: BarEvent; next: BarNext; isMobile: boolean; onGo: (href: string) => void }) {
  const [open, setOpen] = useState(false);
  const done = areas.reduce((n, a) => n + a.done, 0);
  const total = areas.reduce((n, a) => n + a.total, 0);
  if (total === 0) return null;
  const pct = Math.round((done / total) * 100);
  const on = ev.state === "on";
  const max = EVENT_STEPS[EVENT_STEPS.length - 1];
  const left = Math.max(0, EVENT_GOAL - ev.items);
  const nextStep = EVENT_STEPS.find((s) => s > ev.items);
  return (
    <div style={{ position: "absolute", top: isMobile ? 56 : 62, left: isMobile ? 10 : 12, width: isMobile ? "calc(100% - 20px)" : 380, zIndex: 39, fontFamily: FONT, pointerEvents: "none" }}>
      <div style={{ pointerEvents: "auto", background: "rgba(255,255,255,.96)", border: "2px solid #D9A441", borderRadius: 16, boxShadow: "0 4px 14px rgba(16,47,112,.18)", overflow: "hidden" }}>
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} style={{ display: "block", width: "100%", border: "none", background: "transparent", padding: "8px 12px", cursor: "pointer", textAlign: "left", fontFamily: FONT }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, color: "#172B50" }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: "#5b6b8c" }}>全体</span>
            <span style={{ fontSize: 17, fontWeight: 900, color: "#1454B8" }}>{pct}%</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#5b6b8c" }}>{done} / {total}</span>
            <span style={{ flex: 1 }} />
            {on && <span style={{ fontSize: 12, fontWeight: 900, color: "#8a5a00", background: "#FFF3D1", border: "1px solid #F5D77E", borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" }}>1月 ＋{ev.items}{ev.items < EVENT_GOAL ? ` / ${EVENT_GOAL}` : ""}</span>}
            {ev.state === "before" && <span style={{ fontSize: 11, fontWeight: 800, color: "#8a5a00", background: "#FFF3D1", border: "1px solid #F5D77E", borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" }}>1/1 スタート</span>}
            <span style={{ fontSize: 10, color: "#5b6b8c", transform: open ? "rotate(180deg)" : "none" }}>▼</span>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: "#E3EBF8", marginTop: 6, overflow: "hidden" }}><div style={{ width: `${pct}%`, height: "100%", background: "linear-gradient(90deg,#2f6ad1,#1454B8)" }} /></div>
        </button>
        {open && (
          <div style={{ padding: "2px 12px 12px", maxHeight: isMobile ? "52vh" : "60vh", overflowY: "auto", color: "#172B50" }}>
            {(on || ev.state === "before" || ev.state === "after") && (
              <div style={{ background: "#FFF9ED", border: "1px solid #F5D77E", borderRadius: 12, padding: "9px 11px", marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 900, color: "#8a5a00" }}>ニューイヤー杯 アプリ部門（1/1〜1/31）</div>
                {ev.state === "before" ? <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 4, lineHeight: 1.6 }}>1月に新しくクリアした数を数えます。まずは全員 ＋{EVENT_GOAL} が目標です。</div> : (
                  <>
                    <div style={{ fontSize: 13, fontWeight: 900, marginTop: 4 }}>{ev.state === "after" ? `1月は ＋${ev.items} でした` : ev.items === 0 ? "まず1つ、クリアしてみよう" : left > 0 ? `目標まで あと${left}` : nextStep ? `目標達成！ 次の節目まで あと${nextStep - ev.items}` : "＋10 達成！"}</div>
                    <div style={{ position: "relative", height: 8, borderRadius: 4, background: "#F1E3BD", marginTop: 12 }}>
                      <div style={{ width: `${Math.min(100, (ev.items / max) * 100)}%`, height: "100%", borderRadius: 4, background: "linear-gradient(90deg,#F5D77E,#D9A441)" }} />
                      {EVENT_STEPS.map((s) => (
                        <span key={s} style={{ position: "absolute", left: `${(s / max) * 100}%`, top: -5, width: 18, height: 18, marginLeft: -18, borderRadius: 9, boxSizing: "border-box", border: "2px solid #D9A441", background: ev.items >= s ? "#D9A441" : "#fff", color: ev.items >= s ? "#fff" : "#8a5a00", fontSize: 9, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center" }}>{s}</span>
                      ))}
                    </div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: "#7a6a45", marginTop: 9, lineHeight: 1.6 }}>数えるもの：教材・テストの合格・チャレンジ・研修・スキルの認定。1月中に出して、承認されたぶんです。</div>
                  </>
                )}
              </div>
            )}
            {next && (
              <button onClick={() => onGo(next.href)} style={{ display: "block", width: "100%", border: "none", borderRadius: 12, background: "linear-gradient(180deg,#2f6ad1,#1454B8)", color: "#fff", padding: "10px 12px", textAlign: "left", cursor: "pointer", marginBottom: 10, fontFamily: FONT }}>
                <div style={{ fontSize: 10, fontWeight: 800, opacity: .85 }}>次にやること</div>
                <div style={{ fontSize: 13.5, fontWeight: 900, marginTop: 2 }}>{next.text}　→</div>
              </button>
            )}
            <div style={{ fontSize: 11, fontWeight: 900, color: "#5b6b8c", marginBottom: 4 }}>エリアごと</div>
            {areas.filter((a) => a.total > 0).map((a) => (
              <div key={a.label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                <span style={{ fontSize: 12, fontWeight: 800, width: 104, flexShrink: 0 }}>{a.label}</span>
                <span style={{ flex: 1, height: 5, borderRadius: 3, background: "#E3EBF8", overflow: "hidden" }}><span style={{ display: "block", width: `${Math.round((a.done / a.total) * 100)}%`, height: "100%", background: "#1454B8" }} /></span>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: "#1454B8", width: 52, textAlign: "right", flexShrink: 0 }}>{a.done} / {a.total}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
