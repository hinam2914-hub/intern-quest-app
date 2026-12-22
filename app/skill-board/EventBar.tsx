"use client";
// SKILL WORLD の上に出す進捗の帯。全体の進み具合と、1月のイベント（ニューイヤー杯 アプリ部門）で進んだ数を出す。
// 読むだけ。数はサーバー側の cup_items() が数える（skillworld_event_20261222.sql）。未適用・期間外なら全体の進み具合だけ出す。
import React, { useState } from "react";

export type BarArea = { label: string; done: number; total: number };
export type BarEvent = { state: "none" | "before" | "on" | "after"; items: number };
export type BarNext = { text: string; href: string } | null;

/** 全員の目標と、節目（＋1・＋3・＋5・＋10） */
export const EVENT_GOAL = 3;
export const EVENT_STEPS = [1, 3, 5, 10];
// 見た目の部品はChatGPTの素材（public/world/sw2/bar）。切り出し・分割・縮小・圧縮だけをして、伸ばして使っている。文字と数字はHTML
const A = "/world/sw2/bar/";
/** 左右の端をそのままに、まん中だけ横に伸ばす（高さ h のとき、端の幅は 画像の端 cut × h ÷ 画像の高さ） */
const slice3 = (file: string, cut: number, imgH: number, h: number): React.CSSProperties => ({ boxSizing: "border-box", height: h, borderStyle: "solid", borderWidth: `0 ${Math.round((cut * h) / imgH)}px`, borderImage: `url(${A}${file}.webp) 0 ${cut} fill / 0 ${Math.round((cut * h) / imgH)}px stretch` });
function Meter({ kind, pct, h }: { kind: "blue" | "gold"; pct: number; h: number }) {
  const imgH = kind === "blue" ? 56 : 63;
  return (
    <div style={{ position: "relative", ...slice3(kind + "_track", 30, imgH, h) }}>
      {pct > 0 && <div style={{ position: "absolute", left: -Math.round((30 * h) / imgH), top: 0, width: `calc(${Math.min(100, pct)}% + ${Math.round((30 * h) / imgH) * 2 * Math.min(100, pct) / 100}px)`, minWidth: h, ...slice3(kind + "_fill", 30, imgH, h) }} />}
    </div>
  );
}
const FONT = 'system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif';

export default function EventBar({ areas, ev, next, isMobile, onGo }: { areas: BarArea[]; ev: BarEvent; next: BarNext; isMobile: boolean; onGo: (href: string) => void }) {
  // PCは最初から開いておく。スマホは地図が隠れるので閉じておく。本人が押したら、その状態を優先
  const [openBy, setOpen] = useState<boolean | null>(null);
  const open = openBy ?? !isMobile;
  const done = areas.reduce((n, a) => n + a.done, 0);
  const total = areas.reduce((n, a) => n + a.total, 0);
  if (total === 0) return null;
  const pct = Math.round((done / total) * 100);
  const on = ev.state === "on";
  const max = EVENT_STEPS[EVENT_STEPS.length - 1];
  const left = Math.max(0, EVENT_GOAL - ev.items);
  const nextStep = EVENT_STEPS.find((s) => s > ev.items);
  const W = isMobile ? "calc(100% - 20px)" : 380;
  return (
    <div style={{ position: "absolute", top: isMobile ? 56 : 62, left: isMobile ? 10 : 12, width: W, zIndex: 39, fontFamily: FONT, pointerEvents: "none", filter: "drop-shadow(0 4px 8px rgba(16,47,112,.2))" }}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} style={{ pointerEvents: "auto", display: "block", width: "100%", background: "transparent", padding: 0, cursor: "pointer", textAlign: "left", fontFamily: FONT, position: "relative", zIndex: 2, ...slice3("band", 110, 144, 52) }}>
        <div style={{ margin: "0 -10px", paddingTop: 7 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, color: "#172B50", height: 24 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: "#5b6b8c" }}>全体</span>
            <span style={{ fontSize: 17, fontWeight: 900, color: "#1454B8" }}>{pct}%</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#5b6b8c" }}>{done} / {total}</span>
            <span style={{ flex: 1 }} />
            {(on || ev.state === "before") && <span style={{ width: 104, height: 24, flexShrink: 0, background: `url(${A}tag.webp) center / 100% 100% no-repeat`, display: "flex", alignItems: "center", justifyContent: "center", paddingBottom: 3, boxSizing: "border-box", fontSize: 11, fontWeight: 900, color: "#8a5a00", whiteSpace: "nowrap" }}>{on ? `1月 ＋${ev.items}${ev.items < EVENT_GOAL ? ` / ${EVENT_GOAL}` : ""}` : "1/1 スタート"}</span>}
            <span style={{ fontSize: 10, color: "#5b6b8c", transform: open ? "rotate(180deg)" : "none" }}>▼</span>
          </div>
          <div style={{ marginTop: 3 }}><Meter kind="blue" pct={pct} h={8} /></div>
        </div>
      </button>
      {open && (
        <div style={{ pointerEvents: "auto", position: "relative", marginTop: -8, zIndex: 1 }}>
          {/* 枠：四すみをそのままに、辺だけ伸ばす */}
          <div aria-hidden style={{ position: "absolute", inset: 0, boxSizing: "border-box", borderStyle: "solid", borderWidth: 44, borderImage: `url(${A}panel.webp) 132 fill / 44px stretch`, pointerEvents: "none" }} />
          <div style={{ position: "relative", padding: "30px 26px 36px", maxHeight: isMobile ? "56vh" : "62vh", overflowY: "auto", color: "#172B50" }}>
            {(on || ev.state === "before" || ev.state === "after") && (
              <div style={{ borderBottom: "1px solid #EAD9A8", paddingBottom: 12, marginBottom: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <img src={A + "crown.webp"} alt="" style={{ width: 22, height: 22 }} />
                  <span style={{ fontSize: 12, fontWeight: 900, color: "#8a5a00" }}>ニューイヤー杯 アプリ部門（1/1〜1/31）</span>
                </div>
                {ev.state === "before" ? <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 6, lineHeight: 1.6 }}>1月に新しくクリアした数を数えます。まずは全員 ＋{EVENT_GOAL} が目標です。</div> : (
                  <>
                    <div style={{ fontSize: 14, fontWeight: 900, marginTop: 6 }}>{ev.state === "after" ? `1月は ＋${ev.items} でした` : ev.items === 0 ? "まず1つ、クリアしてみよう" : left > 0 ? `目標まで あと${left}` : nextStep ? `目標達成！ 次の節目まで あと${nextStep - ev.items}` : "＋10 達成！"}</div>
                    <div style={{ position: "relative", margin: "16px 14px 0 2px" }}>
                      <Meter kind="gold" pct={(ev.items / max) * 100} h={10} />
                      {EVENT_STEPS.map((st) => (
                        <span key={st} style={{ position: "absolute", left: `${(st / max) * 100}%`, top: -9, width: 28, height: 28, marginLeft: -14, background: `url(${A}${ev.items >= st ? "medal_on" : "medal_off"}.webp) center / contain no-repeat`, color: ev.items >= st ? "#fff" : "#8a5a00", textShadow: ev.items >= st ? "0 1px 1px rgba(120,70,0,.6)" : "none", fontSize: 10.5, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", paddingBottom: 3, boxSizing: "border-box" }}>{st}</span>
                      ))}
                    </div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: "#7a6a45", marginTop: 16, lineHeight: 1.6 }}>数えるもの：教材・テストの合格・チャレンジ・研修・スキルの認定。1月中に出して、承認されたぶんです。</div>
                  </>
                )}
              </div>
            )}
            {next && (
              <button onClick={() => onGo(next.href)} style={{ display: "block", width: "100%", background: "transparent", color: "#fff", padding: 0, textAlign: "left", cursor: "pointer", marginBottom: 12, fontFamily: FONT, ...slice3("button", 130, 173, 58) }}>
                <div style={{ margin: "0 -14px" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, opacity: .9 }}>次にやること</div>
                  <div style={{ fontSize: 13.5, fontWeight: 900, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{next.text}　→</div>
                </div>
              </button>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 900, color: "#5b6b8c", marginBottom: 4 }}><img src={A + "flag.webp"} alt="" style={{ width: 16, height: 16 }} />エリアごと</div>
            {areas.filter((a) => a.total > 0).map((a) => (
              <div key={a.label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0" }}>
                <span style={{ fontSize: 12, fontWeight: 800, width: 100, flexShrink: 0 }}>{a.label}</span>
                <span style={{ flex: 1 }}><Meter kind="blue" pct={(a.done / a.total) * 100} h={7} /></span>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: "#1454B8", width: 50, textAlign: "right", flexShrink: 0 }}>{a.done} / {a.total}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
