"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { questMission, type EvalResult, type NodeState, type JobState, type Focus, type Reco } from "../lib/skills";
import { GROWTH_SKILLS, GROWTH_ROADMAP } from "../lib/growthSkills";
import { WORLD_W, WORLD_H, WORLD_TOP, START, NODE_POS, JOB_POS, AREAS, AREA_COLOR, ROADS, JOURNEY_POS, pt, curve, type Pt } from "./world";
import { EXTRA_DEFS, DECOS, LINK_PATH, ACADEMY_LAND, ACADEMY_DOOR, ACADEMY_SIGN, LIFE_LAND, LIFE_FACS, LIFE_SIGN, LIFE_COMPASS, WIDE_ROADS, LIBRARY, TRAINING_HALL, TRAINING_LAND, TRAINING_PADS, TRAINING_SIGN, FAR_DECOS, MGMT_MOUNTAIN, type MapExtra, type LifeKey, PLAZA_SIGN, PLAZA_BOX, CA_LAND, CA_LEVELS, CA_GATE, CA_GATE_POS, CA_TOWER, CA_SIGN, type ExtraState, type CaStatus } from "./extras";
import { IP_POINTS, type StageState } from "../lib/stages";
import AvatarLayered from "../components/AvatarLayered";
import type { AvatarConfig } from "../lib/avatar/catalog";
import type { JobKey } from "../onboarding/job/page";
import { AREA_BOX, AREA_FOCUS, fitBox, centerCam, clampCam, tweenCam, areaAt, type CamCmd, type CamMode, type Insets } from "./camera";
import { TERRAIN_IMG, blobPath, LAND_PTS, MEADOW_PTS, HILL_PTS, STONE_PTS, STREAM_D, COMM_CLUSTERS, WORLD_CLUSTERS, PILLARS, FOREST_PTS, HIGHLAND_PTS, UPPER_PTS, AI_DECK_PTS, clusterItems } from "./terrain";

type Cam = { x: number; y: number; s: number };
export type Walk = { key: number; from: Pt; to: Pt };
/** 冒険マップのSTEP（地図に置く目印用。判定は app/journey/core.tsx が正） */
/** IPの拠点（STAGEをまとめた建物） */
export type StagePoint = { key: string; name: string; img: string; x: number; y: number; done: number; total: number; cur: boolean };
export type JourneyMark = { no: number; displayNo: number; img: string; title: string; state: "done" | "now" | "lock" };

/* ============================================================
   ランドマーク定義（場所として見せる）。img = public の既存素材
   ============================================================ */
type LM = { img?: string; w?: number; emoji?: string; badge?: string; svg?: "sign" | "board" | "tower" | "clock" | "gate" | "wall" | "observatory" | "lab" | "crystal" | "ring" | "mailbox" | "desk" | "stone" };
const LANDMARK: Record<string, LM> = {
  comm_1: { img: "/island/house/1_cabin.png", w: 74 }, comm_2: { svg: "sign", badge: "❓" }, comm_3: { img: "/island/house/2_house.png", w: 76, badge: "🎧" },
  comm_4: { img: "/island/deco/deco_funsui.png", w: 70 }, comm_5: { svg: "mailbox" }, comm_6: { img: "/island/house/3_big.png", w: 104, badge: "🌟" },
  sales_1: { img: "/island/house/2_house.png", w: 80, badge: "⚔️" }, sales_2: { img: "/island/house/1_cabin.png", w: 72, badge: "👂" }, sales_3: { svg: "board", badge: "🔍" },
  sales_4: { img: "/island/house/3_big.png", w: 86, badge: "💡" }, sales_5: { svg: "ring", badge: "🤝" }, sales_6: { svg: "tower" },
  think_1: { img: "/island/house/0_tent.png", w: 66 }, think_2: { svg: "desk", badge: "📚" }, think_3: { img: "/island/house/1_cabin.png", w: 70, badge: "🧪" },
  think_4: { svg: "stone", badge: "⚗️" }, think_5: { img: "/island/house/2_house.png", w: 78, badge: "🏫" }, think_6: { svg: "observatory" },
  mgmt_1: { svg: "clock" }, mgmt_2: { svg: "ring", badge: "🎯" }, mgmt_3: { img: "/island/house/3_big.png", w: 92, badge: "🌱" },
  mgmt_4: { svg: "sign", badge: "🚩" }, mgmt_5: { svg: "wall" }, mgmt_6: { svg: "gate" },
  ai_1: { img: "/world/sw2/ai_lab.webp", w: 62 }, ai_2: { img: "/world/sw2/ai_crystal.webp", w: 44, badge: "⌨️" }, ai_3: { img: "/world/sw2/ai_lab.webp", w: 62, badge: "⚙️" }, ai_4: { img: "/world/sw2/ai_crystal.webp", w: 44, badge: "⚡" }, ai_5: { img: "/world/sw2/ai_lab.webp", w: 62, badge: "🤖" }, ai_6: { img: "/world/sw2/ai_lab.webp", w: 62 },
};

/* 小さなSVGランドマーク */
function LmSvg({ kind, color, size = 60 }: { kind: NonNullable<LM["svg"]>; color: string; size?: number }) {
  const s = size;
  switch (kind) {
    case "sign": return (<svg width={s} height={s} viewBox="0 0 60 60"><rect x="27" y="30" width="6" height="26" fill="#8a5a2b" /><rect x="8" y="12" width="44" height="24" rx="4" fill="#d9a066" stroke="#8a5a2b" strokeWidth="3" /><rect x="14" y="18" width="32" height="3" rx="1.5" fill="#8a5a2b" opacity=".5" /><rect x="14" y="25" width="22" height="3" rx="1.5" fill="#8a5a2b" opacity=".5" /></svg>);
    case "board": return (<svg width={s} height={s} viewBox="0 0 60 60"><rect x="12" y="36" width="5" height="20" fill="#8a5a2b" /><rect x="43" y="36" width="5" height="20" fill="#8a5a2b" /><rect x="6" y="8" width="48" height="30" rx="3" fill="#f5e6c8" stroke="#8a5a2b" strokeWidth="3" /><rect x="12" y="14" width="16" height="10" fill="#fde68a" /><rect x="32" y="14" width="16" height="7" fill="#bfdbfe" /><rect x="12" y="27" width="36" height="5" fill="#fca5a5" /></svg>);
    case "tower": return (<svg width={s} height={s * 1.5} viewBox="0 0 60 90"><rect x="18" y="30" width="24" height="56" fill="#f3e2c3" stroke="#b9834a" strokeWidth="3" /><rect x="14" y="26" width="32" height="8" fill="#d6b27a" /><polygon points="12,28 30,4 48,28" fill="#ef4444" /><rect x="29" y="0" width="2" height="10" fill="#6b4423" /><polygon points="31,0 44,5 31,10" fill="#fbbf24" /><rect x="25" y="40" width="10" height="14" rx="5" fill="#bfe6ff" /><rect x="25" y="62" width="10" height="24" rx="5" fill="#8a5a2b" /><circle cx="30" cy="22" r="5" fill="#fbbf24" stroke="#b9834a" strokeWidth="2" /></svg>);
    case "clock": return (<svg width={s} height={s * 1.4} viewBox="0 0 60 84"><rect x="20" y="30" width="20" height="52" fill="#f8fafc" stroke="#94a3b8" strokeWidth="3" /><polygon points="16,32 30,8 44,32" fill="#6366f1" /><circle cx="30" cy="46" r="9" fill="#fff" stroke="#475569" strokeWidth="2.5" /><line x1="30" y1="46" x2="30" y2="40" stroke="#475569" strokeWidth="2" /><line x1="30" y1="46" x2="35" y2="46" stroke="#475569" strokeWidth="2" /><rect x="26" y="64" width="8" height="18" rx="4" fill="#8a5a2b" /></svg>);
    case "gate": return (<svg width={s * 1.6} height={s * 1.3} viewBox="0 0 96 78"><rect x="6" y="26" width="22" height="52" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="3" /><rect x="68" y="26" width="22" height="52" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="3" /><rect x="26" y="36" width="44" height="42" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="3" /><path d="M36 78 V58 a12 12 0 0 1 24 0 V78 Z" fill="#6b4423" /><rect x="4" y="18" width="26" height="10" fill="#94a3b8" /><rect x="66" y="18" width="26" height="10" fill="#94a3b8" /><rect x="26" y="28" width="44" height="10" fill="#94a3b8" /><polygon points="17,18 17,6 27,10" fill="#ef4444" /><polygon points="79,18 79,6 89,10" fill="#ef4444" /><circle cx="48" cy="48" r="5" fill="#fbbf24" /></svg>);
    case "wall": return (<svg width={s * 1.5} height={s * 0.8} viewBox="0 0 90 48"><rect x="2" y="16" width="86" height="32" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="3" />{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={6 + i * 17} y="6" width="11" height="12" fill="#94a3b8" />)}<rect x="12" y="26" width="14" height="8" fill="#94a3b8" opacity=".6" /><rect x="46" y="30" width="14" height="8" fill="#94a3b8" opacity=".6" /><rect x="68" y="24" width="12" height="8" fill="#94a3b8" opacity=".6" /></svg>);
    case "observatory": return (<svg width={s * 1.3} height={s * 1.3} viewBox="0 0 78 78"><rect x="18" y="40" width="42" height="36" fill="#f8fafc" stroke="#94a3b8" strokeWidth="3" /><path d="M14 44 a25 25 0 0 1 50 0 Z" fill="#8b5cf6" stroke="#6d28d9" strokeWidth="3" /><rect x="36" y="14" width="6" height="22" fill="#1e293b" transform="rotate(-35 39 25)" /><rect x="34" y="58" width="10" height="18" rx="5" fill="#8a5a2b" /><circle cx="26" cy="54" r="4" fill="#fde68a" /><circle cx="52" cy="54" r="4" fill="#fde68a" /></svg>);
    case "lab": return (<svg width={s * 1.2} height={s * 1.2} viewBox="0 0 72 72"><ellipse cx="36" cy="62" rx="30" ry="8" fill="#c4b5fd" opacity=".6" /><rect x="14" y="34" width="44" height="28" rx="6" fill="#f5f3ff" stroke="#a78bfa" strokeWidth="3" /><path d="M14 36 a22 22 0 0 1 44 0 Z" fill="#c4b5fd" stroke="#a78bfa" strokeWidth="3" /><rect x="33" y="6" width="6" height="12" fill="#a78bfa" /><circle cx="36" cy="6" r="5" fill="#67e8f9"><animate attributeName="opacity" values="1;.3;1" dur="2s" repeatCount="indefinite" /></circle><rect x="22" y="42" width="10" height="10" rx="2" fill="#67e8f9" /><rect x="40" y="42" width="10" height="10" rx="2" fill="#67e8f9" /></svg>);
    case "crystal": return (<svg width={s} height={s * 1.2} viewBox="0 0 60 72"><ellipse cx="30" cy="64" rx="22" ry="6" fill="#c4b5fd" opacity=".6" /><polygon points="30,2 48,24 40,62 20,62 12,24" fill="#c4b5fd" stroke="#8b5cf6" strokeWidth="2.5" /><polygon points="30,2 40,24 36,62 30,62" fill="#ede9fe" opacity=".8" /><polygon points="8,40 16,30 20,62 10,62" fill="#a78bfa" stroke="#8b5cf6" strokeWidth="2" /><polygon points="52,38 46,28 42,62 50,62" fill="#a78bfa" stroke="#8b5cf6" strokeWidth="2" /></svg>);
    case "ring": return (<svg width={s * 1.4} height={s * 0.8} viewBox="0 0 84 48"><ellipse cx="42" cy="30" rx="38" ry="15" fill="#f3e2c3" stroke="#b9834a" strokeWidth="3" /><ellipse cx="42" cy="30" rx="26" ry="9" fill="#e9d5a8" /><rect x="6" y="10" width="3" height="20" fill="#8a5a2b" /><polygon points="9,10 22,14 9,18" fill="#ef4444" /><rect x="74" y="10" width="3" height="20" fill="#8a5a2b" /><polygon points="77,10 64,14 77,18" fill="#3b82f6" /></svg>);
    case "mailbox": return (<svg width={s} height={s} viewBox="0 0 60 60"><rect x="27" y="34" width="6" height="24" fill="#8a5a2b" /><rect x="12" y="14" width="36" height="22" rx="8" fill="#3b82f6" stroke="#1e40af" strokeWidth="3" /><rect x="18" y="20" width="24" height="10" rx="2" fill="#fff" opacity=".9" /><rect x="46" y="8" width="3" height="14" fill="#ef4444" /><polygon points="49,8 58,11 49,14" fill="#ef4444" /></svg>);
    case "desk": return (<svg width={s * 1.2} height={s} viewBox="0 0 72 60"><rect x="8" y="30" width="56" height="8" rx="2" fill="#b9834a" /><rect x="12" y="38" width="6" height="18" fill="#8a5a2b" /><rect x="54" y="38" width="6" height="18" fill="#8a5a2b" /><rect x="16" y="18" width="16" height="12" rx="2" fill="#ef4444" /><rect x="34" y="20" width="14" height="10" rx="2" fill="#3b82f6" /><rect x="50" y="22" width="8" height="8" rx="1" fill="#fbbf24" /></svg>);
    case "stone": return (<svg width={s} height={s} viewBox="0 0 60 60"><path d="M10 52 Q6 30 20 20 Q36 10 50 24 Q58 40 48 52 Z" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="3" /><path d="M20 40 Q30 30 40 40" stroke="#94a3b8" strokeWidth="2" fill="none" /></svg>);
  }
}

/* 木（SVG use）座標は世界座標 */
function treeSeeds(): { x: number; y: number; k: number; s: number }[] {
  // 手配置の塊のみ（ノード付近は避ける）
  const nodes = Object.values(NODE_POS).concat(Object.values(JOB_POS), Object.values(JOURNEY_POS), IP_POINTS.map((q) => ({ x: q.x, y: q.y })), [START]);
  return clusterItems(COMM_CLUSTERS.concat(WORLD_CLUSTERS)).filter((t) => !nodes.some((p) => Math.hypot(p.x - t.x, p.y - t.y) < 58));
}

/** 地形の塗り（CSS clip-path ＋ background-image）。SVG <pattern> は iOS Safari で黒くなるため使わない */
function Fill({ d, dy = 0, img, size, pos, color, mask, opacity }: { d: string; dy?: number; img?: string; size?: number | string; pos?: string; color?: string; mask?: string; opacity?: number }) {
  const bg = [img ? `url(${img})` : "", color ?? ""].filter(Boolean).join(",");
  // 地図の上の端は WORLD_TOP（マイナス）。塗りの箱をそこから始めるので、形と模様の位置を同じぶんだけ下げて、見た目の位置を変えない
  const up = -WORLD_TOP;
  const clip = `path("${d.replace(/(-?\d+(?:\.\d+)?)[ ,]+(-?\d+(?:\.\d+)?)/g, (_m, x, y) => `${x} ${(Number(y) + up).toFixed(1)}`)}")`;
  const m = pos ? /^(\S+) (-?\d+(?:\.\d+)?)px$/.exec(pos) : null;
  const bgPos = m ? `${m[1]} ${Number(m[2]) + up}px` : pos;
  const mk = mask?.replace(/ at (-?\d+(?:\.\d+)?)px (-?\d+(?:\.\d+)?)px/, (_m, x, y) => ` at ${x}px ${Number(y) + up}px`);
  return <div style={{ position: "absolute", left: 0, top: dy + WORLD_TOP, width: WORLD_W, height: WORLD_H, clipPath: clip, WebkitClipPath: clip, backgroundImage: bg || undefined, backgroundSize: img ? `${typeof size === "number" ? `${size}px ${size}px` : size}, auto` : undefined, backgroundPosition: bgPos, backgroundRepeat: "repeat", opacity, WebkitMaskImage: mk, maskImage: mk, pointerEvents: "none" }} />;
}

/** 地形タイル画像のうち実在するもの（未配置なら SVG グラデにフォールバック） */
function useTerrainImages(): Record<string, boolean> {
  const [ok, setOk] = useState<Record<string, boolean>>({});
  useEffect(() => {
    Object.entries(TERRAIN_IMG).forEach(([k, src]) => { const im = new Image(); im.onload = () => setOk((o) => ({ ...o, [k]: true })); im.src = src; });
  }, []);
  return ok;
}

export default function SkillWorld({ extras, res, avatarId, layered, selectedId, onSelect, focusTo, focus, locNodeId, walk, onWalkEnd, recos, title, camCmd, onAreaTap, onCamMode, hud, stages, onStageTap, journey, journeySel, onJourneyTap, stagePoints, onStagePointTap }: {
  /** やることのマス（学習・チャレンジ・練習）と CAへの道。渡されたときだけ描く */
  extras?: { st: Record<string, ExtraState>; ca: Record<string, CaStatus>; onSpot: (id: string) => void; onCa: () => void; map?: MapExtra | null; onLife?: (k: LifeKey) => void; onLifeAll?: () => void; onAcademy?: () => void; onLibrary?: () => void; onTraining?: (skill?: string) => void; training?: { done: number; total: number } | null };
  stagePoints?: StagePoint[]; onStagePointTap?: (key: string) => void;
  /** 冒険マップの7STEP（START→SALES の道沿い） */
  journey?: JourneyMark[]; journeySel?: number | null; onJourneyTap?: (no: number) => void;
  res: EvalResult; avatarId: string | null; layered?: { cfg: AvatarConfig; job: JobKey } | null; selectedId: string | null; onSelect: (n: NodeState | null) => void; focusTo?: { key: number; target: Pt };
  focus: Focus; locNodeId: string | null; walk: Walk | null; onWalkEnd?: () => void; recos?: Reco[]; title?: { name: string; icon: string | null } | null;
  /** カメラ指示（WORLD / AREA / QUEST）。key が変わるたびに実行 */
  camCmd?: CamCmd; onAreaTap?: (area: string) => void; onCamMode?: (mode: CamMode, area: string | null) => void;
  /** STAGE ゲート（旗） */
  stages?: StageState[]; onStageTap?: () => void;
  /** HUD が占める領域（fit の計算から除外） */
  hud?: Insets;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<Cam>({ x: 0, y: 0, s: 1 });
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const pinch = useRef<{ d: number; s: number } | null>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });   // 計測前は 0（初期カメラは計測後に1回だけ決める）
  const isMobile = vp.w > 0 && vp.w < 640;
  const ins: Insets = hud ?? (isMobile ? { top: 64, bottom: 84, left: 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: 0 });
  const camRef = useRef<Cam>({ x: 0, y: 0, s: 1 });
  const tweenCancel = useRef<(() => void) | null>(null);
  const modeRef = useRef<CamMode>("free");
  const areaRef = useRef<string | null>(null);
  const nodeClicked = useRef(false);
  const trees = useMemo(treeSeeds, []);
  const tx = useTerrainImages();
  /** スマホ：ズームアウトしても看板が読める大きさを保つ（倍率の逆数で補正） */
  const inv = isMobile ? Math.min(2.4, Math.max(1, 1 / cam.s)) : 1;
  // 引いたときは細かい文字を出さない。world＝島全体を見ているとき（エリア名と大まかな進み具合だけ）／detail＝寄ったとき（マスの名前まで）
  const lodWorld = cam.s < (isMobile ? 0.3 : 0.45);
  const lodDetail = cam.s >= (isMobile ? 0.7 : 0.6);
  /** エリアの看板の倍率（引くほど大きくして、全体表示でも読めるようにする） */
  const plateS = lodWorld ? Math.min(6, 0.8 / cam.s) : isMobile ? Math.min(inv, 1.8) : 1;
  /** エリアの看板（6エリア共通の見た目：白地・金の縁・ロイヤルブルーの文字） */
  const plateCss: React.CSSProperties = { position: "absolute", transform: `translate(-50%,-50%) scale(${plateS})`, background: "linear-gradient(180deg,#fff,#eef6ff)", border: "2.5px solid #D9A441", color: "#102F70", fontWeight: 900, borderRadius: 999, padding: "4px 14px", whiteSpace: "nowrap", boxShadow: "0 4px 0 rgba(16,47,112,.25)", fontSize: 15, zIndex: 11 };
  const plateNum: React.CSSProperties = { color: "#1454B8", marginLeft: 6 };
  /** 看板の左に付ける、エリアの紋章 */
  const em = (k: string) => <img src={`/world/sw2/emblem_area_${k}.webp`} alt="" draggable={false} style={{ width: 24, height: 24, verticalAlign: "-6px", margin: "-2px 5px -2px -7px" }} />;

  const byId = new Map(res.nodes.map((n) => [n.id, n]));
  const unlockedByCat: Record<string, number> = {};
  res.nodes.forEach((n) => { if (n.status === "unlocked") unlockedByCat[n.category] = (unlockedByCat[n.category] ?? 0) + 1; });
  const explored = (c: string) => (unlockedByCat[c] ?? 0) > 0;

  const homePos: Pt = locNodeId && NODE_POS[locNodeId] ? NODE_POS[locNodeId] : START;
  const [avatarAt, setAvatarAt] = useState<Pt>(homePos);
  const [walking, setWalking] = useState(false);
  useEffect(() => { if (!walking) setAvatarAt(homePos); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homePos.x, homePos.y]);
  useEffect(() => {
    if (!walk) return;
    const a = walk.from, b = walk.to, c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 };
    const dur = 1600; const t0 = performance.now(); setWalking(true); let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur); const e = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      setAvatarAt({ x: (1 - e) * (1 - e) * a.x + 2 * (1 - e) * e * c.x + e * e * b.x, y: (1 - e) * (1 - e) * a.y + 2 * (1 - e) * e * c.y + e * e * b.y });
      if (t < 1) raf = requestAnimationFrame(step); else { setWalking(false); onWalkEnd?.(); }
    };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk?.key]);

  const currentNode = focus.current ? res.nodes.find((n) => n.id === focus.current) ?? null : null;
  const nextBest = currentNode ?? res.nodes.filter((n) => n.status === "available").sort((a, b) => b.progress - a.progress)[0];
  const nextPos = nextBest ? NODE_POS[nextBest.id] : null;
  const mission = nextBest ? questMission(nextBest) : null;
  const bubble = mission ? (currentNode ? mission.title : `次は「${nextBest!.name}」`) : "";
  const bubbleSub = mission ? mission.detail : "";
  const facingLeft = nextPos ? nextPos.x < homePos.x : false;

  function clamp(c: Cam): Cam { return clampCam(c, vp, isMobile ? { x: vp.w * 0.3, y: vp.h * 0.5 } : { x: 0, y: 0 }); }
  function setCamNow(c: Cam) { const k = clamp(c); camRef.current = k; setCam(k); }
  function stopTween() { tweenCancel.current?.(); tweenCancel.current = null; }
  /** 滑らかにカメラ移動（ユーザー操作で中断） */
  function animateTo(c: Cam, ms = 600) {
    stopTween(); const to = clamp(c), from = camRef.current;
    if (ms <= 0) { setCamNow(to); return; }
    tweenCancel.current = tweenCam(from, to, ms, (k) => { camRef.current = k; setCam(k); }, () => { tweenCancel.current = null; });
  }
  function centerOn(p: Pt, s?: number) { const sc = s ?? camRef.current.s; animateTo({ s: sc, x: vp.w / 2 - p.x * sc, y: vp.h / 2 - p.y * sc }, walk ? 0 : 500); }
  function setMode(m: CamMode, area: string | null) { modeRef.current = m; areaRef.current = area; onCamMode?.(m, area); }
  function worldCam(): Cam { return fitBox(AREA_BOX.world, vp, ins, 0.92, minS); }
  function goWorld() { setMode("world", null); animateTo(worldCam(), 650); }
  function areaCam(k: string): Cam {
    // 東に足した土地（広場・アカデミー・未知への冒険・CA）は、スマホでも土地全体が入る倍率で見せる
    if (!isMobile || !AREA_FOCUS[k]) return fitBox(AREA_BOX[k], vp, ins, 0.94, minS);
    // スマホ：選択エリアを主役に。高さ基準で倍率を決め（0.85〜1.0）、横はエリア内の目的地→現在地→中央に寄せる
    const box = AREA_FOCUS[k] ?? AREA_BOX[k];
    const uh = Math.max(80, vp.h - ins.top - ins.bottom);
    const s = Math.min(1.0, Math.max(0.85, (uh * 0.9) / (box.h + 220)));
    const inArea = (id: string | null | undefined) => !!id && id.startsWith(k + "_") && !!NODE_POS[id];
    const cx = inArea(focus.current) ? NODE_POS[focus.current!].x : inArea(locNodeId) ? NODE_POS[locNodeId!].x : box.x + box.w / 2;
    return centerCam({ x: cx, y: box.y + box.h / 2 }, s, vp, ins);
  }
  function goArea(k: string) { if (!AREA_BOX[k]) return; setMode("area", k); animateTo(areaCam(k), 650); }
  function goQuest(p: Pt) { setMode("quest", areaRef.current); animateTo(centerCam(p, isMobile ? 1.5 : Math.max(1.5, camRef.current.s), vp, ins), 650); }
  useEffect(() => { const el = wrapRef.current; if (!el) return; const ro = new ResizeObserver(() => setVp({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); setVp({ w: el.clientWidth, h: el.clientHeight }); return () => ro.disconnect(); }, []);
  // いちばん引いたとき、島全体（北のアカデミーから南の港まで）が画面に入る倍率まで縮められるようにする
  const minS = isMobile ? 0.1 : Math.max(0.12, Math.min(0.4, Math.min(vp.w / WORLD_W, vp.h / WORLD_H) * 0.92));
  const initDone = useRef(false);
  useEffect(() => {
    if (!vp.w || !vp.h) return;   // 未計測
    if (isMobile) {
      // 2回目以降のリサイズ（iOS のアドレスバー出入りなど）：今のモードを維持して再フィットするだけ
      if (initDone.current) {
        if (modeRef.current === "area" && areaRef.current) setCamNow(areaCam(areaRef.current));
        else if (modeRef.current === "world") setCamNow(worldCam());
        else setCamNow(camRef.current);
        return;
      }
      initDone.current = true;
      // 初回：CURRENT QUEST のエリア → 現在地のエリア → comm を画面に収める
      const curCat = focus.current ? res.nodes.find((n) => n.id === focus.current)?.category : undefined;
      const locCat = locNodeId ? res.nodes.find((n) => n.id === locNodeId)?.category : undefined;
      const k = curCat || locCat || "comm";
      setMode("area", k); setCamNow(areaCam(k));
      return;
    }
    if (initDone.current) { setCamNow(camRef.current); return; }
    initDone.current = true;
    const s = Math.min(2.0, Math.max(1.5, vp.w / 850));
    const k = 0.65;
    const av = { x: homePos.x - 74, y: homePos.y - 60 };
    const t = nextPos ? { x: av.x * k + nextPos.x * (1 - k), y: av.y * k + nextPos.y * (1 - k) } : av;
    setCamNow({ s, x: vp.w / 2 - t.x * s, y: vp.h / 2 - t.y * s + 30 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vp.w, vp.h]);
  useEffect(() => { if (focusTo) centerOn(focusTo.target); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTo?.key]);
  useEffect(() => {
    if (!camCmd) return;
    if (camCmd.mode === "world") goWorld(); else if (camCmd.mode === "area" && camCmd.area) goArea(camCmd.area); else if (camCmd.mode === "quest" && camCmd.target) goQuest(camCmd.target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camCmd?.key]);
  function userTakesOver() { if (tweenCancel.current) stopTween(); if (modeRef.current !== "free") setMode("free", areaRef.current); }
  function onPointerDown(e: React.PointerEvent) { if (pinch.current) return; stopTween(); drag.current = { x: e.clientX, y: e.clientY, cx: camRef.current.x, cy: camRef.current.y, moved: false }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }
  function onPointerMove(e: React.PointerEvent) { if (!drag.current) return; const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y; if (Math.abs(dx) + Math.abs(dy) > 4) { if (!drag.current.moved) userTakesOver(); drag.current.moved = true; } setCamNow({ s: camRef.current.s, x: drag.current.cx + dx, y: drag.current.cy + dy }); }
  function onPointerUp() { setTimeout(() => { drag.current = null; }, 0); }
  function zoomAt(ns: number, mx: number, my: number) { userTakesOver(); const c = camRef.current; const wx = (mx - c.x) / c.s, wy = (my - c.y) / c.s; setCamNow({ s: ns, x: mx - wx * ns, y: my - wy * ns }); }
  function onWheel(e: React.WheelEvent) { const ns = Math.min(2.2, Math.max(minS, camRef.current.s * (e.deltaY > 0 ? 0.9 : 1.1))); const r = wrapRef.current!.getBoundingClientRect(); zoomAt(ns, e.clientX - r.left, e.clientY - r.top); }
  function onTouchStart(e: React.TouchEvent) { if (e.touches.length === 2) { pinch.current = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), s: camRef.current.s }; drag.current = null; stopTween(); } }
  function onTouchMove(e: React.TouchEvent) { if (e.touches.length === 2 && pinch.current) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); const ns = Math.min(2.2, Math.max(minS, pinch.current.s * (d / pinch.current.d))); const r = wrapRef.current!.getBoundingClientRect(); zoomAt(ns, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top); } }
  function onTouchEnd(e: React.TouchEvent) { if (e.touches.length < 2) pinch.current = null; }
  function clickNode(n: NodeState) { if (drag.current?.moved) return; nodeClicked.current = true; onSelect(n); if (isMobile && modeRef.current === "world") { const nd = res.nodes.find((x) => x.id === n.id); if (nd) goArea(nd.category); } }
  /** WORLD VIEW：エリアをタップでそのエリアへ */
  function onWrapClick(e: React.MouseEvent) {
    if (nodeClicked.current) { nodeClicked.current = false; return; }
    if (modeRef.current !== "world" || drag.current?.moved) return;
    const r = wrapRef.current!.getBoundingClientRect(); const c = camRef.current;
    const k = areaAt({ x: (e.clientX - r.left - c.x) / c.s, y: (e.clientY - r.top - c.y) / c.s });
    if (k) { onAreaTap?.(k); goArea(k); }
  }

  /* ---------------- 道 ---------------- */
  const ROAD_STYLE: Record<string, { base: string; top: string; dash?: string; w: number }> = {
    comm: { base: "#b08552", top: "#e6c38f", dash: "8 10", w: 30 },
    sales: { base: "#9a9a9a", top: "#d9d4c8", dash: "3 7", w: 28 },
    think: { base: "#8a6a48", top: "#d6b48a", dash: "10 12", w: 24 },
    mgmt: { base: "#8c8c8c", top: "#e5e7eb", dash: "6 6", w: 26 },
    ai: { base: "#a78bfa", top: "#e9d5ff", dash: "14 10", w: 14 },
  };
  const roadEls: React.ReactNode[] = [];
  const wavy = (a: Pt, b: Pt, i: number) => { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; const off = (i % 2 ? -1 : 1) * 34; return `M ${a.x} ${a.y} Q ${mx} ${my + off} ${b.x} ${b.y}`; };
  ["comm", "sales", "think", "mgmt", "ai"].forEach((c) => {
    const st = ROAD_STYLE[c];
    const ns = res.nodes.filter((n) => n.category === c).sort((a, b) => a.order_no - b.order_no);
    for (let i = 0; i < ns.length - 1; i++) {
      const a = NODE_POS[ns[i].id], b = NODE_POS[ns[i + 1].id]; if (!a || !b) continue;
      const lit = ns[i].status === "unlocked"; const ex = explored(c) || i < 1; const d = wavy(a, b, i);
      if (c === "ai") {
        roadEls.push(<path key={`a${i}`} d={d} fill="none" stroke={lit ? "#fde68a" : "#c4b5fd"} strokeWidth={lit ? 10 : 7} strokeLinecap="round" strokeDasharray="16 12" opacity={ex ? 0.95 : 0.5} style={{ filter: `drop-shadow(0 0 8px ${lit ? "#fbbf24" : "#a78bfa"})` }} />);
        continue;
      }
      roadEls.push(<path key={`s${c}${i}`} d={d} fill="none" stroke="#5a4a33" strokeWidth={st.w + 10} strokeLinecap="round" opacity={ex ? 0.22 : 0.12} filter="url(#shadowSoft)" />);
      roadEls.push(<path key={`b${c}${i}`} d={d} fill="none" stroke={st.base} strokeWidth={st.w} strokeLinecap="round" opacity={ex ? 0.95 : 0.55} />);
      roadEls.push(<path key={`t${c}${i}`} d={d} fill="none" stroke={lit ? "#fde68a" : st.top} strokeWidth={st.w - 10} strokeLinecap="round" opacity={ex ? 1 : 0.6} style={lit ? { filter: "drop-shadow(0 0 8px rgba(251,191,36,.8))" } : undefined} />);
      if (st.dash) roadEls.push(<path key={`d${c}${i}`} d={d} fill="none" stroke={lit ? "#f59e0b" : st.base} strokeWidth={c === "sales" ? 4 : 3} strokeDasharray={st.dash} strokeLinecap="round" opacity={0.6} />);
    }
  });
  ROADS.forEach((r, i) => {
    const a = pt(r.from), b = pt(r.to); const lit = r.from === "START" || byId.get(r.from)?.status === "unlocked";
    const d = curve(a, b, r.via); const air = r.to.startsWith("ai");
    if (air) { roadEls.push(<path key={`l${i}`} d={d} fill="none" stroke="#c4b5fd" strokeWidth={6} strokeDasharray="4 16" strokeLinecap="round" opacity={0.7} />); return; }
    const mountain = r.to.startsWith("mgmt");
    const narrow = r.from === "START";
    roadEls.push(<path key={`ls0${i}`} d={d} fill="none" stroke="#5a4a33" strokeWidth={(mountain ? 24 : narrow ? 16 : 20) + 10} strokeLinecap="round" opacity={0.2} filter="url(#shadowSoft)" />);
    roadEls.push(<path key={`l${i}`} d={d} fill="none" stroke={mountain ? "#8c8c8c" : "#b98a5a"} strokeWidth={mountain ? 24 : narrow ? 16 : 20} strokeLinecap="round" opacity={0.9} />);
    roadEls.push(<path key={`lt${i}`} d={d} fill="none" stroke={lit ? "#fde68a" : mountain ? "#e5e7eb" : "#e9c99a"} strokeWidth={mountain ? 14 : narrow ? 8 : 12} strokeLinecap="round" opacity={0.95} />);
    if (mountain) roadEls.push(<path key={`ls${i}`} d={d} fill="none" stroke="#9ca3af" strokeWidth={14} strokeDasharray="4 12" strokeLinecap="butt" opacity={0.6} />);
  });
  res.jobs.forEach((j) => {
    const jp = JOB_POS[j.id]; if (!jp) return;
    j.requires.forEach((rid) => { const a = NODE_POS[rid]; if (!a) return; const lit = byId.get(rid)?.status === "unlocked";
      roadEls.push(<path key={`j${j.id}${rid}`} d={curve(a, jp)} fill="none" stroke={lit ? "#fbbf24" : "#fde68a"} strokeWidth={lit ? 5 : 2.5} strokeDasharray={lit ? undefined : "4 10"} strokeLinecap="round" opacity={lit ? 0.9 : j.is_obtainable ? 0.3 : 0.15} style={lit ? { filter: "drop-shadow(0 0 6px rgba(251,191,36,.9))" } : undefined} />); });
  });

  /* IPの拠点をつなぐ道（営業の入口 → スクリプトテスト → … → 解除・給料） */
  { const ps = (stagePoints ?? []).filter((q) => q.key !== "recruit");
    if (ps.length) {
      const chain: Pt[] = [NODE_POS.sales_1, ...ps.map((q) => ({ x: q.x, y: q.y }))];
      for (let i = 0; i < chain.length - 1; i++) {
        const a = chain[i], b = chain[i + 1]; const lit = i === 0 || ps[i - 1].done >= ps[i - 1].total;
        const d = i === 0 ? `M ${a.x} ${a.y} Q ${a.x - 10} ${b.y - 20} ${b.x} ${b.y}` : wavy(a, b, i);
        roadEls.push(<path key={`ipb${i}`} d={d} fill="none" stroke="#9a9a9a" strokeWidth={18} strokeLinecap="round" opacity={0.9} />);
        roadEls.push(<path key={`ipt${i}`} d={d} fill="none" stroke={lit ? "#fde68a" : "#e5e0d2"} strokeWidth={10} strokeLinecap="round" style={lit ? { filter: "drop-shadow(0 0 6px rgba(251,191,36,.8))" } : undefined} />);
      }
    } }

  /* 足跡（CURRENT QUEST へ） */
  const steps: { x: number; y: number; r: number }[] = [];
  if (nextPos && currentNode) {
    const a = homePos, b = nextPos, c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 };
    const n = Math.max(4, Math.min(14, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 48)));
    for (let i = 1; i < n; i++) { const t = i / n; const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y; const dx = 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x), dy = 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y); steps.push({ x, y, r: (Math.atan2(dy, dx) * 180) / Math.PI + 90 }); }
  }

  const sky = "url(/world/sw2/sky_tall.webp) center top / cover no-repeat, linear-gradient(180deg,#79c6ff 0%,#aee0ff 40%,#dff3ff 100%)";
  const Z = (k: string) => AREA_COLOR[k];

  return (
    <div ref={wrapRef} onClick={onWrapClick} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onWheel={onWheel} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
      style={{ position: "absolute", inset: 0, overflow: "hidden", cursor: drag.current ? "grabbing" : "grab", touchAction: "none", background: sky, userSelect: "none", fontFamily: '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif' }}>

      {/* 遠景（パララックス） */}
      <div style={{ position: "absolute", left: 0, top: 0, width: WORLD_W, height: WORLD_H, transform: `translate(${cam.x * 0.3 + (vp.w / 2 - (WORLD_W * cam.s) / 2) * 0.7}px,${cam.y * 0.3 + (vp.h / 2 - (WORLD_H * cam.s) / 2) * 0.7}px) scale(${cam.s})`, transformOrigin: "0 0", pointerEvents: "none" }}>
        {FAR_DECOS.map((d, i) => <img key={d.f} src={`/world/sw2/${d.f}.webp`} alt="" draggable={false} style={{ position: "absolute", left: d.x, top: d.y, width: d.w, animation: `swFloat ${d.t}s ease-in-out ${i * 0.7}s infinite alternate` }} />)}
        <img src="/world/sw2/far_airship.webp" alt="" draggable={false} style={{ position: "absolute", left: 0, top: 150, width: 110, opacity: 0.9, animation: "swAirship 120s linear -40s infinite" }} />
        <img src="/world/balloon.png" alt="" style={{ position: "absolute", left: 1150, top: 60, width: 70, animation: "swBalloon 16s ease-in-out infinite alternate", filter: "drop-shadow(0 6px 6px rgba(0,0,0,.15))", opacity: 0.85 }} />
        {[0, 1].map((i) => <div key={i} style={{ position: "absolute", left: 0, top: 160 + i * 320, fontSize: 15, animation: `swBird ${45 + i * 15}s linear infinite`, animationDelay: `${-i * 12}s`, opacity: 0.8 }}>🕊️</div>)}
      </div>

      {/* ===== ワールド ===== */}
      <div style={{ position: "absolute", left: 0, top: 0, width: WORLD_W, height: WORLD_H, transform: `translate(${cam.x}px,${cam.y}px) scale(${cam.s})`, transformOrigin: "0 0", willChange: "transform", zIndex: 1 }}>

        {/* ---------- 遠景 SVG（山・大陸の影） ---------- */}
        <svg width={WORLD_W} height={WORLD_H} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
          <defs>
            <linearGradient id="mtA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#dbe9f5" /><stop offset="1" stopColor="#a9c6e0" /></linearGradient>
            <filter id="softA"><feGaussianBlur stdDeviation="6" /></filter>
          </defs>
          <path d={blobPath(LAND_PTS)} transform="translate(0,88)" fill="#000" opacity=".16" filter="url(#softA)" />
          <path d={blobPath(HIGHLAND_PTS)} transform="translate(0,30)" fill="#000" opacity=".14" filter="url(#softA)" />
          <path d={blobPath(UPPER_PTS)} transform="translate(0,22)" fill="#000" opacity=".14" filter="url(#softA)" />
          <path d={blobPath(AI_DECK_PTS)} transform="translate(0,26)" fill="#1e1b4b" opacity=".18" filter="url(#softA)" />
        </svg>

        {/* ---------- Layer2 ベース地形（CSS塗り：iOS対応） ---------- */}
        {/* 大陸：崖 → 草原 */}
        <Fill d={blobPath(LAND_PTS)} dy={64} color="linear-gradient(180deg,#b08a5c 0%,#8b6a44 40%,#4b3626 100%)" />
        <Fill d={blobPath(LAND_PTS)} dy={64} img={TERRAIN_IMG.cliff} size="1130px 260px" pos="0 1096px" />
        <Fill d={blobPath(LAND_PTS)} img={TERRAIN_IMG.grass} size={384} color="linear-gradient(180deg,#b9ea95,#7fcc74)" />
        {/* MANAGEMENTの奥の岩山（山頂の台地に MANAGER の城が乗る） */}
        <img src="/world/sw2/mgmt_mountain.webp" alt="" draggable={false} style={{ position: "absolute", left: MGMT_MOUNTAIN.x, top: MGMT_MOUNTAIN.y, width: MGMT_MOUNTAIN.w, pointerEvents: "none" }} />
        {/* THINKING：森（縁ぼかし） */}
        <Fill d={blobPath(FOREST_PTS)} img={TERRAIN_IMG.forest} size={360} color="linear-gradient(180deg,#a6e29a,#6fbf72)" mask="radial-gradient(ellipse 940px 330px at 757px 767px, #000 58%, transparent 100%)" />
        {/* MANAGEMENT：段丘 */}
        <Fill d={blobPath(HIGHLAND_PTS)} dy={20} color="linear-gradient(180deg,#b08a5c 0%,#8b6a44 40%,#4b3626 100%)" />
        <Fill d={blobPath(HIGHLAND_PTS)} img={TERRAIN_IMG.highland} size={380} color="linear-gradient(180deg,#e6f6d6,#a9d49a)" />
        <Fill d={blobPath(UPPER_PTS)} dy={16} color="linear-gradient(180deg,#b08a5c 0%,#8b6a44 40%,#4b3626 100%)" />
        <Fill d={blobPath(UPPER_PTS)} img={TERRAIN_IMG.highland} size={380} color="linear-gradient(180deg,#e6f6d6,#a9d49a)" />
        {/* AI：研究デッキ */}
        <Fill d={blobPath(AI_DECK_PTS)} dy={12} color="#9bbfd6" opacity={0.9} />
        <Fill d={blobPath(AI_DECK_PTS)} img={TERRAIN_IMG.ai} size={220} color="#f3f8fc" />
        {/* COMM：丘・花畑 */}
        <Fill d={blobPath(HILL_PTS)} color="#8fd47a" opacity={0.55} />
        <Fill d={blobPath(MEADOW_PTS)} img={TERRAIN_IMG.meadow} size={384} color="linear-gradient(180deg,#c9f3a8,#b6e89a)" mask="radial-gradient(ellipse 760px 140px at 685px 1185px, #000 60%, transparent 100%)" />
        {/* SALES：石畳（西端は草へ溶ける） */}
        <Fill d={blobPath(STONE_PTS)} img={TERRAIN_IMG.stone} size={200} color="linear-gradient(180deg,#f7e9cf,#e5cfa5)" mask="linear-gradient(90deg, transparent 1080px, #000 1280px)" />
        {/* 湖 */}
        <div style={{ position: "absolute", left: 802, top: 812, width: 256, height: 116, borderRadius: "50%", background: "#e6dcc0", opacity: 0.9, pointerEvents: "none" }} />
        <div style={{ position: "absolute", left: 810, top: 818, width: 240, height: 104, borderRadius: "50%", backgroundImage: `url(${TERRAIN_IMG.water}), radial-gradient(ellipse at 50% 35%, #d8f1ff, #5fb0f0)`, backgroundSize: "220px 220px, auto", boxShadow: "inset 0 0 0 3px rgba(255,255,255,.8)", pointerEvents: "none" }} />

        {/* ---------- 地形 SVG（縁・水・道・装飾） ---------- */}
        <svg width={WORLD_W} height={WORLD_H} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
          <defs>
            <radialGradient id="grass" cx="45%" cy="35%" r="75%"><stop offset="0" stopColor="#c9f3a8" /><stop offset=".6" stopColor="#8fd47a" /><stop offset="1" stopColor="#5fb56a" /></radialGradient>
            <linearGradient id="cliff" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9c7b55" /><stop offset="1" stopColor="#4a3626" /></linearGradient>
            <radialGradient id="sand" cx="50%" cy="40%" r="70%"><stop offset="0" stopColor="#f7e9cf" /><stop offset="1" stopColor="#e5cfa5" /></radialGradient>
            <radialGradient id="high" cx="50%" cy="40%" r="70%"><stop offset="0" stopColor="#e6f6d6" /><stop offset="1" stopColor="#a9d49a" /></radialGradient>
            <radialGradient id="forest" cx="50%" cy="45%" r="70%"><stop offset="0" stopColor="#a6e29a" /><stop offset="1" stopColor="#6fbf72" /></radialGradient>
            <radialGradient id="lake" cx="50%" cy="35%" r="70%"><stop offset="0" stopColor="#d8f1ff" /><stop offset="1" stopColor="#5fb0f0" /></radialGradient>
            <pattern id="cobble" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="5" fill="#d8ccb4" /><circle cx="0" cy="0" r="5" fill="#d8ccb4" /><circle cx="16" cy="16" r="5" fill="#d8ccb4" /></pattern>
            <pattern id="flowers" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="8" cy="10" r="3" fill="#f472b6" /><circle cx="26" cy="22" r="2.5" fill="#fbbf24" /><circle cx="14" cy="32" r="2.5" fill="#fff" /><circle cx="34" cy="6" r="2" fill="#f472b6" /></pattern>
            <filter id="soft"><feGaussianBlur stdDeviation="6" /></filter>
            <filter id="cloudf"><feGaussianBlur stdDeviation="9" /></filter>
            <filter id="shadowSoft"><feGaussianBlur stdDeviation="3" /></filter>
            {/* 地形タイル（画像が無ければ透明＝下のグラデーションが見える） */}
            <radialGradient id="forestFade" cx="50%" cy="50%" r="50%"><stop offset=".55" stopColor="#fff" /><stop offset="1" stopColor="#000" /></radialGradient>
            <mask id="forestMask"><path d={blobPath(FOREST_PTS)} fill="url(#forestFade)" /></mask>
            <linearGradient id="aiGlow" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#67e8f9" /><stop offset=".5" stopColor="#e0f7ff" /><stop offset="1" stopColor="#67e8f9" /></linearGradient>
            <clipPath id="clipCliffBand"><path d={blobPath(LAND_PTS)} transform="translate(0,64)" /></clipPath>
            <radialGradient id="meadowFade" cx="50%" cy="50%" r="50%"><stop offset=".6" stopColor="#fff" /><stop offset="1" stopColor="#000" /></radialGradient>
            <mask id="meadowMask"><path d={blobPath(MEADOW_PTS)} fill="url(#meadowFade)" /></mask>
            <linearGradient id="grassBase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b9ea95" /><stop offset="1" stopColor="#7fcc74" /></linearGradient>
            <linearGradient id="cliffV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b08a5c" /><stop offset=".35" stopColor="#8b6a44" /><stop offset="1" stopColor="#4b3626" /></linearGradient>
            <linearGradient id="stoneFade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#000" /><stop offset="1" stopColor="#fff" /></linearGradient>
            <mask id="stoneMask"><rect x="1080" y="900" width="200" height="400" fill="url(#stoneFade)" /><rect x="1280" y="900" width="800" height="400" fill="#fff" /></mask>
            <pattern id="grassDots" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M6 20 l2 -6 l2 6 M22 10 l2 -6 l2 6 M14 30 l2 -5 l2 5" stroke="#5fb56a" strokeWidth="1.6" fill="none" opacity=".55" /></pattern>
            <clipPath id="clipLand"><path d={blobPath(LAND_PTS)} /></clipPath>
            <symbol id="tree0" viewBox="0 0 40 50"><rect x="17" y="34" width="6" height="16" rx="2" fill="#8a5a2b" /><circle cx="20" cy="22" r="16" fill="#86d36f" /><circle cx="13" cy="26" r="10" fill="#6fc45f" /><circle cx="26" cy="18" r="9" fill="#a3e58a" /></symbol>
            <symbol id="tree1" viewBox="0 0 40 50"><rect x="17" y="34" width="6" height="16" rx="2" fill="#8a5a2b" /><circle cx="20" cy="22" r="16" fill="#f9a8d4" /><circle cx="12" cy="26" r="10" fill="#f472b6" /><circle cx="27" cy="18" r="9" fill="#fbcfe8" /></symbol>
            <symbol id="tree2" viewBox="0 0 40 50"><rect x="17" y="36" width="6" height="14" rx="2" fill="#6b4423" /><polygon points="20,2 36,26 4,26" fill="#3f9a5a" /><polygon points="20,12 38,38 2,38" fill="#4caf50" /></symbol>
            <symbol id="tree3" viewBox="0 0 40 50"><rect x="17" y="34" width="6" height="16" rx="2" fill="#8a5a2b" /><circle cx="20" cy="22" r="15" fill="#5aa66b" /><circle cx="12" cy="26" r="9" fill="#4a9560" /></symbol>
            <clipPath id="clipSales"><ellipse cx="1500" cy="1095" rx="500" ry="150" /></clipPath>
            <clipPath id="clipComm"><ellipse cx="680" cy="1095" rx="540" ry="150" /></clipPath>
          </defs>

          {/* 縁のライン・影（塗り本体は下の DIV 層） */}
          <path d={blobPath(LAND_PTS)} transform="translate(0,64)" fill="none" stroke="#3b2a1c" strokeWidth="2" opacity=".3" />
          <path d={blobPath(LAND_PTS)} fill="none" stroke="#dfffb8" strokeWidth="5" opacity=".7" />
          <path d={blobPath(LAND_PTS)} transform="translate(0,6)" fill="none" stroke="#5a9a52" strokeWidth="3" opacity=".35" clipPath="url(#clipLand)" />
          <path d={blobPath(FOREST_PTS)} fill="none" stroke="#2f6b3a" strokeWidth="10" opacity=".12" filter="url(#soft)" />
          <path d={blobPath(HIGHLAND_PTS)} transform="translate(0,20)" fill="none" stroke="#f5deb3" strokeWidth="2" opacity=".25" />
          <path d={blobPath(HIGHLAND_PTS)} fill="none" stroke="#f3f8e8" strokeWidth="4" opacity=".7" />
          <path d={blobPath(UPPER_PTS)} fill="none" stroke="#f3f8e8" strokeWidth="4" opacity=".75" />
          <path d={blobPath(AI_DECK_PTS)} fill="none" stroke="url(#aiGlow)" strokeWidth="4" opacity=".9" style={{ filter: "drop-shadow(0 0 6px #67e8f9)" }} />
          <path d={blobPath(HILL_PTS)} fill="none" stroke="#dfffb8" strokeWidth="3" opacity=".5" />
          <g mask="url(#stoneMask)">
            <path d={blobPath(STONE_PTS)} fill="none" stroke="#d6c39a" strokeWidth="6" opacity=".8" />
            <ellipse cx="1520" cy="1150" rx="120" ry="40" fill="#f6ecd6" opacity=".55" stroke="#cdb98c" strokeWidth="3" strokeDasharray="10 8" />
          </g>

          {/* ===== 水：湖・川・小川 ===== */}
          <path d="M 930 880 C 960 930, 1060 950, 1110 1010 C 1140 1050, 1120 1150, 1135 1260 C 1140 1300, 1120 1330, 1100 1340" fill="none" stroke="#3b7fc4" strokeWidth="36" strokeLinecap="round" opacity=".35" />
          <path d="M 930 880 C 960 930, 1060 950, 1110 1010 C 1140 1050, 1120 1150, 1135 1260 C 1140 1300, 1120 1330, 1100 1340" fill="none" stroke="#4f9ee0" strokeWidth="30" strokeLinecap="round" opacity=".9" />
          <path d="M 930 880 C 960 930, 1060 950, 1110 1010 C 1140 1050, 1120 1150, 1135 1260 C 1140 1300, 1120 1330, 1100 1340" fill="none" stroke="#9ed7f7" strokeWidth="20" strokeLinecap="round" />
          <path d="M 930 880 C 960 930, 1060 950, 1110 1010 C 1140 1050, 1120 1150, 1135 1260 C 1140 1300, 1120 1330, 1100 1340" fill="none" stroke="#cdeeff" strokeWidth="8" strokeLinecap="round" opacity=".7" />
          <path d="M 930 880 C 960 930, 1060 950, 1110 1010 C 1140 1050, 1120 1150, 1135 1260" fill="none" stroke="#e0f4ff" strokeWidth="5" strokeDasharray="26 34" strokeLinecap="round" opacity=".9" style={{ animation: "swFlow 3s linear infinite" }} />

          <path d={STREAM_D} fill="none" stroke="#3b7fc4" strokeWidth="22" strokeLinecap="round" opacity=".3" />
          <path d={STREAM_D} fill="none" stroke="#5fb0f0" strokeWidth="18" strokeLinecap="round" opacity=".95" />
          <path d={STREAM_D} fill="none" stroke="#b3e3ff" strokeWidth="10" strokeLinecap="round" />
          <path d={STREAM_D} fill="none" stroke="#fff" strokeWidth="2.5" strokeDasharray="18 26" strokeLinecap="round" opacity=".8" style={{ animation: "swFlow 4s linear infinite" }} />
          {/* 滝 */}
          <rect x="1088" y="1300" width="30" height="80" rx="8" fill="#cfeeff" opacity=".9" />
          {/* THINKING→MANAGEMENT：山道の石橋と坂 */}
          <path d="M 1150 690 Q 1210 640 1270 612" fill="none" stroke="#a8a29e" strokeWidth="34" strokeLinecap="round" />
          <path d="M 1150 690 Q 1210 640 1270 612" fill="none" stroke="#e7e5e4" strokeWidth="22" strokeLinecap="round" />
          <path d="M 1160 700 Q 1210 660 1262 625" fill="none" stroke="#a8a29e" strokeWidth="4" strokeDasharray="10 8" />
          <path d="M 1168 714 Q 1210 690 1252 652" fill="none" stroke="#a8a29e" strokeWidth="6" opacity=".7" />
          {[0, 1, 2].map((i) => <ellipse key={"arch" + i} cx={1180 + i * 32} cy={686 - i * 18} rx="9" ry="12" fill="#78716c" opacity=".5" />)}
          {/* 街灯（SALES の街道沿い） */}
          {[1120, 1250, 1400, 1560, 1700, 1850].map((x, i) => <g key={"lamp" + i}><rect x={x - 2} y={1020 + (i % 2) * 90} width="4" height="34" fill="#475569" /><circle cx={x} cy={1016 + (i % 2) * 90} r="6" fill="#fde68a" stroke="#475569" strokeWidth="2" style={{ filter: "drop-shadow(0 0 6px #fbbf24)" }} /></g>)}
          {/* 気球乗り場の台地 */}
          <ellipse cx="400" cy="606" rx="70" ry="34" fill="url(#grass)" />
          {/* 柵（花畑の縁・短く2本） */}
          {[[330, 1160, 6], [720, 1210, 5]].map(([x, y, n], j) => <g key={"fence" + j}><path d={`M ${x} ${y + 9} H ${x + n * 26}`} stroke="#c48a4b" strokeWidth="3.5" />{[...Array(n)].map((_, i) => <rect key={i} x={x + i * 26} y={y} width="4.5" height="16" fill="#c48a4b" />)}</g>)}

          {/* ===== ノード足元の広場（踏み固めた土） ===== */}
          {res.nodes.filter((n) => n.category !== "ai").map((n) => { const p = NODE_POS[n.id]; if (!p) return null; const stone = n.category === "sales"; return (
            <g key={"plaza" + n.id}>
              {(!tx.plaza || stone) && <><ellipse cx={p.x} cy={p.y - 4} rx="54" ry="20" fill={stone ? "#e7dcc4" : "#d8b98a"} opacity=".9" />
              <ellipse cx={p.x} cy={p.y - 4} rx="42" ry="14" fill={stone ? "#f1e8d6" : "#e9cfa4"} opacity=".9" /></>}
              {tx.plaza && !stone && <image href={TERRAIN_IMG.plaza} x={p.x - 80} y={p.y - 44} width="160" height="80" preserveAspectRatio="none" />}
            </g>); })}

          {/* 道 */}
          {roadEls}
          {/* CURRENT QUEST ルート */}
          {nextPos && currentNode && <path d={curve(homePos, nextPos)} fill="none" stroke="#fbbf24" strokeWidth={14} strokeLinecap="round" opacity={0.5} style={{ filter: "drop-shadow(0 0 10px rgba(251,191,36,.9))" }} />}
          {steps.map((s, i) => <text key={i} x={s.x} y={s.y} fontSize="16" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${s.r} ${s.x} ${s.y})`} style={{ animation: "swStep 2.4s ease-in-out infinite", animationDelay: `${i * 0.18}s` }}>👣</text>)}

          {/* 木（画像は後段の div 層で描画） */}

        </svg>

        {/* ---------- AI 浮遊島（ノードごと・画像） ---------- */}
        {res.nodes.filter((n) => n.category === "ai").map((n, i) => {
          const p = NODE_POS[n.id]; const w = n.kind === "key" ? 210 : 140 + i * 8; const hid = n.is_hidden && n.status === "locked";
          return (<img key={n.id} src="/world/sw2/crystal_island2.webp" alt="" style={{ position: "absolute", left: p.x - w / 2, top: p.y - w * 0.4, width: w, pointerEvents: "none", animation: `swFloat ${4 + i * 0.6}s ease-in-out infinite alternate`, opacity: hid ? 0.5 : 1, filter: hid ? "blur(2px)" : "drop-shadow(0 16px 14px rgba(40,90,140,.3))" }} />);
        })}
        {!explored("ai") && [0, 1].map((i) => <img key={"aic" + i} src="/world/sm/cloud_soft.png" alt="" style={{ position: "absolute", left: 600 + i * 220, top: 240 - (i % 2) * 30, width: 170, opacity: 0.85, pointerEvents: "none", animation: `swFloat ${5 + i}s ease-in-out infinite alternate`, zIndex: 5 }} />)}

        {/* 画像パーツ：橋・石段・城壁・気球 */}
        <img src="/world/bridge_wood.png" alt="" style={{ position: "absolute", left: 1070, top: 1032, width: 100, pointerEvents: "none", filter: "drop-shadow(0 4px 4px rgba(0,0,0,.25))", zIndex: 3 }} />
        <img src="/world/bridge_wood.png" alt="" style={{ position: "absolute", left: 212, top: 972, width: 70, transform: "rotate(-62deg)", pointerEvents: "none", filter: "drop-shadow(0 4px 4px rgba(0,0,0,.25))", zIndex: 3 }} />
        <img src="/world/bridge_wood.png" alt="" style={{ position: "absolute", left: 870, top: 846, width: 80, pointerEvents: "none", filter: "drop-shadow(0 4px 4px rgba(0,0,0,.25))", zIndex: 3 }} />
        <img src="/world/stairs_stone.png" alt="" style={{ position: "absolute", left: 1280, top: 540, width: 110, pointerEvents: "none", filter: "drop-shadow(0 4px 4px rgba(0,0,0,.2))", zIndex: 3 }} />
        <img src="/world/stairs_stone.png" alt="" style={{ position: "absolute", left: 1500, top: 410, width: 100, pointerEvents: "none", filter: "drop-shadow(0 4px 4px rgba(0,0,0,.2))", zIndex: 3 }} />
        <img src="/world/wall_castle.png" alt="" style={{ position: "absolute", left: 1480, top: 262, width: 300, pointerEvents: "none", filter: "drop-shadow(0 6px 6px rgba(0,0,0,.2))", zIndex: 3 }} />
        <img src="/world/wall_castle.png" alt="" style={{ position: "absolute", left: 1740, top: 262, width: 300, pointerEvents: "none", filter: "drop-shadow(0 6px 6px rgba(0,0,0,.2))", zIndex: 3 }} />
        {tx.pillar && PILLARS.map((q, i) => <img key={"pillar" + i} src={TERRAIN_IMG.pillar} alt="" style={{ position: "absolute", left: q.x - 40 * q.s, top: q.y - 76 * q.s, width: 80 * q.s, pointerEvents: "none", filter: "drop-shadow(0 6px 5px rgba(0,0,0,.25))", zIndex: 4 }} />)}
        <img src="/world/balloon.png" alt="" style={{ position: "absolute", left: 356, top: 470, width: 88, pointerEvents: "none", filter: "drop-shadow(0 8px 8px rgba(0,0,0,.25))", zIndex: 6, animation: "swFloat 3s ease-in-out infinite alternate" }} />
        <div style={{ position: "absolute", left: 356, top: 592, width: 88, textAlign: "center", zIndex: 6, pointerEvents: "none" }}><span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 4, background: "#a8713a", color: "#fff7e6", fontSize: 10, fontWeight: 900, border: "1.5px solid #6b4423" }}>🎈 空へ</span></div>
        {/* 未探索：雲（画像） */}
        {AREAS.filter((a) => !explored(a.key) && a.key !== "ai").map((a) => [0, 1].map((i) => (
          <img key={a.key + i} src="/world/sm/cloud_soft.png" alt="" style={{ position: "absolute", left: a.x + a.w * (0.55 + i * 0.22) - 80, top: a.y + a.h * (0.25 + (i % 2) * 0.4) - 40, width: 160, opacity: 0.8, pointerEvents: "none", animation: `swFloat ${5 + i}s ease-in-out infinite alternate`, zIndex: 11 }} />
        )))}

        {/* ---------- START 村（画像） ---------- */}
        <div style={{ position: "absolute", left: START.x - 120, top: START.y - 150, width: 240, zIndex: 8, pointerEvents: "none", textAlign: "center" }}>
          <img src="/world/start_village.png" alt="" style={{ width: 240, display: "block", filter: "drop-shadow(0 10px 10px rgba(0,0,0,.25))" }} />
          <div style={{ marginTop: 2 }}>
            <span style={{ display: "inline-block", padding: "4px 12px", borderRadius: 10, background: "linear-gradient(180deg,#fff,#fdf6e3)", border: "2px solid #16a34a", fontSize: 12, fontWeight: 900, color: "#166534", boxShadow: "0 2px 6px rgba(0,0,0,.15)" }}>🌱 START</span>
            <div style={{ fontSize: 10, color: "#166534", fontWeight: 800, marginTop: 2, textShadow: "0 0 4px #fff" }}>冒険のはじまり</div>
          </div>
        </div>

        {/* 生活感：犬・猫・蝶・煙 */}
        <img src="/island/animals/dog.png" alt="" style={{ position: "absolute", left: 560, top: 1150, width: 30, animation: "swBob 3s ease-in-out infinite" }} />
        <img src="/island/animals/cat.png" alt="" style={{ position: "absolute", left: 1380, top: 1160, width: 28 }} />
        <div style={{ position: "absolute", left: 500, top: 1040, fontSize: 16, animation: "swButterfly 7s ease-in-out infinite alternate" }}>🦋</div>
        <div style={{ position: "absolute", left: 860, top: 1060, fontSize: 14, animation: "swButterfly 9s ease-in-out infinite alternate-reverse" }}>🦋</div>
        <div style={{ position: "absolute", left: 1296, top: 1060, fontSize: 18 }}>🪔</div>
        <div style={{ position: "absolute", left: 1668, top: 1070, fontSize: 18 }}>🪔</div>
        <div style={{ position: "absolute", left: 1392, top: 1090, fontSize: 20 }}>🛒</div>

        {/* 地域看板 */}
        {AREAS.map((a) => (
          <div key={a.key} style={{ display: lodWorld ? "none" : undefined, position: "absolute", left: a.sign.x, top: a.sign.y - (a.key === "ai" ? 70 : 60), transform: `scale(${Math.min(inv, 1.8)})`, transformOrigin: "0 100%", padding: "5px 14px", borderRadius: 12, background: "linear-gradient(180deg,#fff,#fdf6e3)", border: `2px solid ${Z(a.key)}`, fontSize: 12, fontWeight: 900, letterSpacing: 1, color: Z(a.key), boxShadow: "0 4px 10px rgba(0,0,0,.15)", whiteSpace: "nowrap", zIndex: 6 }}>{a.emoji} {a.label}</div>
        ))}

        {/* ---------- 木・茂み・岩（画像） ---------- */}
        {trees.map((t, i) => {
          const src = t.k === 1 ? "tree_pink" : t.k === 2 ? "tree_pine" : t.k === 4 ? "rock" : t.k === 3 ? (i % 4 === 0 ? "tree_round" : "bush_flowers") : (i % 5 === 0 ? "bush_flowers" : i % 7 === 0 ? "rock" : "tree_round");
          const w = (src === "bush_flowers" ? 34 : src === "rock" ? 36 : 46) * t.s;
          return (<div key={i} style={{ position: "absolute", left: t.x - w / 2, top: t.y - w * 0.9, width: w, pointerEvents: "none", zIndex: 4 }}>
            <div style={{ position: "absolute", left: "18%", right: "18%", bottom: -3, height: w * 0.16, borderRadius: "50%", background: "rgba(40,60,30,.28)", filter: "blur(2px)" }} />
            <img src={`/world/sm/${src}.png`} alt="" style={{ width: w, display: "block", position: "relative", transformOrigin: "50% 100%", animation: src.startsWith("tree") ? `swSway ${3 + (i % 5)}s ease-in-out infinite alternate` : undefined }} />
          </div>);
        })}

        {/* ---------- スキルノード（ランドマーク） ---------- */}
        {res.nodes.map((n) => {
          const p = NODE_POS[n.id]; if (!p) return null;
          const color = Z(n.category);
          const ex = explored(n.category) || n.order_no <= 2;
          const fog = (n.is_hidden && n.status === "locked") || (!ex && n.status === "locked");
          const u = n.status === "unlocked", a = n.status === "available";
          const key = n.kind === "key"; const w = key ? 130 : 100; const sel = selectedId === n.id;
          const lm = LANDMARK[n.id] ?? {}; const isCur = focus.current === n.id, isSub = focus.subs.includes(n.id);
          const reco = !isCur && !isSub && n.status === "available" ? (recos ?? []).find((rc) => rc.nodeId === n.id) : undefined;
          const lmH = key ? 96 : 70;
          const locked = n.status === "locked";
          const quiet = isMobile && locked && !isCur && !sel;   // スマホ：ロック中は看板を出さない
          const filt = fog ? "grayscale(1) brightness(.55) opacity(.45) blur(1px)" : u ? `drop-shadow(0 0 12px ${color}) drop-shadow(0 6px 5px rgba(0,0,0,.25))` : a ? "drop-shadow(0 6px 5px rgba(0,0,0,.25))" : "saturate(.3) opacity(.8) drop-shadow(0 4px 4px rgba(0,0,0,.2))";
          return (
            <div key={n.id} onClick={() => clickNode(n)} style={{ position: "absolute", left: p.x - w / 2, top: p.y - lmH - 18, width: w, cursor: "pointer", zIndex: sel ? 20 : isCur ? 12 : 10, transition: "transform .2s", transform: sel ? "scale(1.1)" : "none", textAlign: "center" }}>
              {/* CURRENT QUEST：光柱・リング・キラキラ */}
              {isCur && <>
                <img src="/world/sw2/fx_lamp.webp" alt="" draggable={false} style={{ position: "absolute", left: -14, bottom: 2, width: 36, pointerEvents: "none", zIndex: 2 }} />
                <img src="/world/sw2/fx_light.webp" alt="" draggable={false} style={{ position: "absolute", left: "50%", bottom: -6, width: 120, marginLeft: -60, pointerEvents: "none", animation: "swGlow 2s ease-in-out infinite alternate" }} />
                <div style={{ position: "absolute", left: "50%", bottom: 6, width: w + 40, height: 30, marginLeft: -(w + 40) / 2, borderRadius: "50%", border: "4px solid #fbbf24", boxShadow: "0 0 18px #fbbf24, inset 0 0 18px rgba(251,191,36,.6)", pointerEvents: "none", animation: "swPulse 2s ease-in-out infinite" }} />
                {[0, 1, 2, 3].map((i) => <div key={i} style={{ position: "absolute", left: 8 + i * 28, top: -10 + (i % 2) * 30, fontSize: 12, animation: `swTwinkle ${1 + i * 0.3}s ease-in-out infinite alternate` }}>✨</div>)}
                <div style={{ position: "absolute", top: -62, left: "50%", transform: `translateX(-50%) scale(${inv})`, transformOrigin: "50% 100%", fontSize: 9, fontWeight: 900, letterSpacing: 1, color: "#92400e", background: "#fde68a", borderRadius: 6, padding: "1px 6px", whiteSpace: "nowrap", zIndex: 3 }}>CURRENT QUEST</div>
              </>}
              {(isCur || isSub) && <div style={{ position: "absolute", top: -44, left: "50%", transform: `translateX(-50%) scale(${inv})`, transformOrigin: "50% 100%", fontSize: isCur ? 28 : 18, zIndex: 3, animation: "swBounce 1.4s ease-in-out infinite", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.3))" }}>🎯</div>}
              {reco && <>
                <div style={{ position: "absolute", left: "50%", bottom: 10, width: w + 20, height: 26, marginLeft: -(w + 20) / 2, borderRadius: "50%", border: "3px solid #c4b5fd", boxShadow: "0 0 14px #a78bfa", pointerEvents: "none", animation: "swPulse 2.4s ease-in-out infinite" }} />
                <div style={{ position: "absolute", top: -40, left: "50%", transform: "translateX(-50%)", fontSize: 20, zIndex: 3, animation: "swBounce 1.6s ease-in-out infinite", filter: "drop-shadow(0 0 6px #fff)" }}>✨</div>
                <div style={{ position: "absolute", top: -56, left: "50%", transform: `translateX(-50%) scale(${inv})`, transformOrigin: "50% 100%", fontSize: 9, fontWeight: 900, letterSpacing: 1, color: "#fff", background: reco.source === "mentor" ? "linear-gradient(135deg,#f472b6,#ec4899)" : "linear-gradient(135deg,#a78bfa,#8b5cf6)", borderRadius: 6, padding: "1px 7px", whiteSpace: "nowrap", zIndex: 3, boxShadow: "0 2px 6px rgba(0,0,0,.2)" }}>{reco.source === "mentor" ? "メンターのおすすめ" : "おすすめルート"}</div>
              </>}
              {a && !fog && !isCur && !reco && <div style={{ position: "absolute", top: -30, left: "50%", transform: `translateX(-50%) scale(${inv})`, transformOrigin: "50% 100%", fontSize: 16, fontWeight: 900, color: "#ef4444", animation: "swBounce 1s ease-in-out infinite", textShadow: "0 0 6px #fff, 0 0 2px #fff" }}>！</div>}
              {u && <div style={{ position: "absolute", top: -6, right: 4, fontSize: 18, zIndex: 2, animation: "swFlag 1s ease-in-out infinite alternate" }}>🚩</div>}
              {/* 足元 */}
              <div style={{ position: "absolute", left: "12%", right: "12%", bottom: 10, height: key ? 28 : 20, borderRadius: "50%", background: u ? `radial-gradient(ellipse, ${color}99, ${color}11)` : a ? `radial-gradient(ellipse, ${color}55, transparent 70%)` : "rgba(60,60,80,.18)", filter: "blur(2px)", animation: a && !fog && !isCur ? "swPulse 2s ease-in-out infinite" : undefined }} />
              {/* ランドマーク本体 */}
              <div style={{ position: "relative", height: lmH, display: "flex", alignItems: "flex-end", justifyContent: "center", filter: filt }}>
                {fog ? <div style={{ fontSize: 40 }}>☁️</div> : lm.img ? <img src={lm.img} alt="" style={{ width: (lm.w ?? 70) * (key ? 1.15 : 1), display: "block" }} /> : lm.svg ? <LmSvg kind={lm.svg} color={color} size={key ? 64 : 48} /> : <div style={{ fontSize: 40 }}>{n.icon}</div>}
                {!fog && (lm.badge || !lm.img) && <span style={{ position: "absolute", right: 4, top: 6, width: 24, height: 24, borderRadius: 12, background: u ? color : "#fff", border: `2px solid ${u ? "#fff" : color}`, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 5px rgba(0,0,0,.2)" }}>{lm.badge ?? n.icon}</span>}
              </div>
              <div style={{ marginTop: 2, whiteSpace: "nowrap", transform: `scale(${inv})`, transformOrigin: "50% 0", display: lodWorld ? "none" : undefined }}>
                {quiet ? (
                  <span style={{ display: "inline-block", width: 18, height: 18, borderRadius: 9, background: "rgba(255,255,255,.75)", fontSize: 10, lineHeight: "18px", boxShadow: "0 1px 3px rgba(0,0,0,.25)" }}>{fog ? "☁️" : "🔒"}</span>
                ) : isCur || sel ? (
                  <span style={{ display: "inline-block", padding: "4px 12px", borderRadius: 10, background: "linear-gradient(180deg,#fff,#fef3c7)", color: "#1e293b", fontSize: isMobile ? 15 : 13, fontWeight: 900, boxShadow: "0 3px 8px rgba(0,0,0,.2)", border: "2px solid #fbbf24" }}>{fog ? "？？？" : n.name}</span>
                ) : (
                  <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 4, background: fog ? "#b9a68a" : u ? "#8a5a2b" : "#a8713a", color: fog ? "#efe6d6" : "#fff7e6", fontSize: isMobile ? (isSub ? 13 : a ? 12.5 : 11) : key ? 10.5 : 9.5, fontWeight: 800, boxShadow: "0 2px 3px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.25)", border: "1.5px solid #6b4423", opacity: fog ? 0.7 : n.status === "locked" ? 0.75 : 1, letterSpacing: 0.3 }}>{fog ? "？？？" : n.name}</span>
                )}
              </div>
            </div>
          );
        })}

        {/* ---------- 冒険マップ：はじまりの道の7STEP ---------- */}
        {(journey ?? []).length > 0 && (
          <div style={{ position: "absolute", left: 250, top: 1276, transform: `scale(${Math.min(inv, 1.6)})`, transformOrigin: "0 0", padding: "4px 12px", borderRadius: 12, background: "linear-gradient(180deg,#fff,#fdf6e3)", border: "2px solid #16a34a", fontSize: 12, fontWeight: 900, color: "#166534", whiteSpace: "nowrap", boxShadow: "0 3px 8px rgba(0,0,0,.18)", zIndex: 9, pointerEvents: "none" }}>🗺️ 冒険マップ　{(journey ?? []).filter((j) => j.state === "done").length} / {(journey ?? []).length}</div>
        )}
        {(journey ?? []).map((j) => {
          const p = JOURNEY_POS[j.no]; if (!p) return null;
          const done = j.state === "done", now = j.state === "now", lock = j.state === "lock"; const jsel = journeySel === j.no; const w = 92;
          return (
            <div key={"jr" + j.no} onClick={(e) => { e.stopPropagation(); if (drag.current?.moved) return; nodeClicked.current = true; onJourneyTap?.(j.no); }} style={{ position: "absolute", left: p.x - w / 2, top: p.y - 78, width: w, textAlign: "center", cursor: "pointer", zIndex: jsel ? 20 : now ? 13 : 10, transform: jsel ? "scale(1.1)" : "none", transition: "transform .2s" }}>
              {now && <>
                <div style={{ position: "absolute", left: "50%", bottom: 14, width: w + 26, height: 26, marginLeft: -(w + 26) / 2, borderRadius: "50%", border: "4px solid #34d399", boxShadow: "0 0 16px #34d399, inset 0 0 14px rgba(52,211,153,.6)", pointerEvents: "none", animation: "swPulse 2s ease-in-out infinite" }} />
                <div style={{ position: "absolute", top: -22, left: "50%", transform: `translateX(-50%) scale(${inv})`, transformOrigin: "50% 100%", fontSize: 10, fontWeight: 900, color: "#fff", background: "#16a34a", borderRadius: 6, padding: "1px 7px", whiteSpace: "nowrap", zIndex: 3, animation: "swBounce 1.4s ease-in-out infinite" }}>今ここ</div>
              </>}
              <div style={{ position: "relative", height: 62, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
                <img src={j.img} alt="" style={{ width: 66, height: 66, objectFit: "contain", display: "block", filter: lock ? "grayscale(.85) brightness(.8) opacity(.75)" : done ? "drop-shadow(0 0 10px #34d399) drop-shadow(0 5px 4px rgba(0,0,0,.25))" : "drop-shadow(0 5px 4px rgba(0,0,0,.25))" }} />
                <span style={{ position: "absolute", left: 6, top: 2, width: 24, height: 24, borderRadius: 12, background: done ? "#16a34a" : now ? "#fff" : "#94a3b8", border: `2px solid ${now ? "#16a34a" : "#fff"}`, color: now ? "#166534" : "#fff", fontSize: 12, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 5px rgba(0,0,0,.25)" }}>{done ? "✓" : lock ? "🔒" : j.displayNo}</span>
              </div>
              <div style={{ marginTop: 2, whiteSpace: "nowrap", transform: `scale(${inv})`, transformOrigin: "50% 0", display: lodWorld ? "none" : undefined }}>
                {isMobile && lock && !jsel ? null : (
                  <span style={{ display: "inline-block", padding: now || jsel ? "3px 10px" : "2px 8px", borderRadius: now || jsel ? 10 : 4, background: now || jsel ? "linear-gradient(180deg,#fff,#dcfce7)" : done ? "#166534" : "#8b9a8f", border: now || jsel ? "2px solid #16a34a" : "none", color: now || jsel ? "#14532d" : "#fff", fontSize: isMobile ? (now ? 13 : 11) : now || jsel ? 12 : 9.5, fontWeight: 900, boxShadow: "0 2px 4px rgba(0,0,0,.25)" }}>{j.displayNo}. {j.title}</span>
                )}
              </div>
            </div>
          );
        })}

        {/* ---------- IPの拠点（STAGEをまとめた建物） ---------- */}
        {(stagePoints ?? []).map((q) => {
          const full = q.done >= q.total, none = q.done === 0 && !q.cur; const w = 96;
          return (
            <div key={"ipp" + q.key} onClick={(e) => { e.stopPropagation(); if (drag.current?.moved) return; nodeClicked.current = true; onStagePointTap?.(q.key); }} style={{ position: "absolute", left: q.x - w / 2, top: q.y - 76, width: w, textAlign: "center", cursor: "pointer", zIndex: q.cur ? 13 : 10 }}>
              {q.cur && <>
                <div style={{ position: "absolute", left: "50%", bottom: 16, width: w + 22, height: 26, marginLeft: -(w + 22) / 2, borderRadius: "50%", border: "4px solid #fbbf24", boxShadow: "0 0 16px #fbbf24, inset 0 0 14px rgba(251,191,36,.6)", pointerEvents: "none", animation: "swPulse 2s ease-in-out infinite" }} />
                <div style={{ position: "absolute", top: -20, left: "50%", transform: `translateX(-50%) scale(${inv})`, transformOrigin: "50% 100%", fontSize: 10, fontWeight: 900, color: "#fff", background: "#f59e0b", borderRadius: 6, padding: "1px 7px", whiteSpace: "nowrap", zIndex: 3, animation: "swBounce 1.4s ease-in-out infinite" }}>NOW</div>
              </>}
              <div style={{ position: "relative", height: 64, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
                <img src={q.img} alt="" style={{ maxWidth: 70, maxHeight: 66, objectFit: "contain", display: "block", filter: full ? "drop-shadow(0 0 10px #fbbf24) drop-shadow(0 5px 4px rgba(0,0,0,.25))" : none ? "saturate(.35) opacity(.85) drop-shadow(0 4px 4px rgba(0,0,0,.2))" : "drop-shadow(0 5px 4px rgba(0,0,0,.25))" }} />
                {full && <span style={{ position: "absolute", right: 8, top: 0, fontSize: 16, animation: "swFlag 1s ease-in-out infinite alternate" }}>🏁</span>}
              </div>
              <div style={{ marginTop: 2, whiteSpace: "nowrap", transform: `scale(${inv})`, transformOrigin: "50% 0", display: lodWorld ? "none" : undefined }}>
                {isMobile && none ? null : (
                  <span style={{ display: "inline-block", padding: q.cur ? "3px 10px" : "2px 8px", borderRadius: q.cur ? 10 : 4, background: q.cur ? "linear-gradient(180deg,#fff,#fef3c7)" : full ? "#b45309" : "#a8713a", border: q.cur ? "2px solid #fbbf24" : "none", color: q.cur ? "#78350f" : "#fff7e6", fontSize: isMobile ? (q.cur ? 13 : 11) : q.cur ? 12 : 9.5, fontWeight: 900, boxShadow: "0 2px 4px rgba(0,0,0,.25)" }}>{q.name}{q.total > 1 ? ` ${q.done}/${q.total}` : full ? " ✓" : ""}</span>
                )}
              </div>
            </div>
          );
        })}

        {/* ---------- STAGE ゲート（旗） ---------- */}
        {(stages ?? []).filter((s) => s.gate).map((s) => {
          const g = s.gate!; const isCur = !s.cleared && (stages ?? []).find((x) => !x.cleared)?.id === s.id;
          const hide = isMobile && !s.cleared && !isCur;
          return (
            <div key={"stage" + s.id} onClick={(e) => { e.stopPropagation(); nodeClicked.current = true; onStageTap?.(); }} style={{ position: "absolute", left: g.x - 40, top: g.y - 64, width: 80, textAlign: "center", zIndex: 9, cursor: "pointer", opacity: hide ? 0.55 : 1 }}>
              <div style={{ fontSize: isCur ? 30 : 24, filter: s.cleared ? "drop-shadow(0 0 8px #fbbf24)" : isCur ? "drop-shadow(0 0 6px #fde68a)" : "grayscale(1) opacity(.7)", animation: isCur ? "swFlag 1s ease-in-out infinite alternate" : undefined, lineHeight: 1 }}>{s.cleared ? "🏁" : "🚩"}</div>
              {(!hide) && <div style={{ display: "inline-block", marginTop: 2, transform: `scale(${inv})`, transformOrigin: "50% 0", padding: "2px 7px", borderRadius: 6, background: s.cleared ? "#fbbf24" : isCur ? "#fff7ed" : "#e2e8f0", color: s.cleared ? "#1e293b" : isCur ? "#92400e" : "#64748b", fontSize: isCur ? 11 : 9.5, fontWeight: 900, border: `1.5px solid ${s.cleared || isCur ? "#f59e0b" : "#cbd5e1"}`, whiteSpace: "nowrap", boxShadow: "0 2px 4px rgba(0,0,0,.2)" }}>{s.icon} {s.name}</div>}
            </div>
          );
        })}

        {/* ---------- JOB ランドマーク ---------- */}
        {res.jobs.map((j: JobState) => {
          const p = JOB_POS[j.id]; if (!p) return null;
          const haze = !j.is_obtainable && !j.unlocked;
          const done = j.requires.length - j.missing.length; const ratio = j.requires.length ? done / j.requires.length : 0;
          const label = (<div style={{ textAlign: "center", position: "relative", zIndex: 2 }}>
            <div style={{ display: "inline-block", padding: "6px 18px", borderRadius: 14, background: j.unlocked ? "linear-gradient(135deg,#fbbf24,#f59e0b)" : "linear-gradient(180deg,#fff,#fdf6e3)", border: "3px solid #fbbf24", color: j.unlocked ? "#fff" : "#92400e", fontSize: 16, fontWeight: 900, letterSpacing: 2, boxShadow: "0 4px 14px rgba(0,0,0,.18)" }}>{haze ? "？？？" : `${j.icon} ${j.name}`}</div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: "#92400e", marginTop: 4, textShadow: "0 0 4px #fff" }}>{j.unlocked ? "👑 到達！" : haze ? "山頂に巨大な城が見える…" : `${done} / ${j.requires.length} skills`}</div>
          </div>);
          if (j.id === "mentor") return (
            <div key={j.id} style={{ position: "absolute", left: p.x - 230, top: p.y - 230, width: 300, textAlign: "center", zIndex: 9 }}>
              <div style={{ position: "absolute", left: "15%", right: "15%", bottom: 50, height: 40, borderRadius: "50%", background: j.unlocked ? "rgba(251,191,36,.6)" : "rgba(60,60,80,.25)", filter: "blur(14px)" }} />
              <div style={{ position: "relative", display: "inline-block", filter: j.unlocked ? "drop-shadow(0 0 30px #fbbf24)" : "drop-shadow(0 12px 12px rgba(0,0,0,.28))" }}>
                <img src="/world/job_mentor.png" alt="" style={{ width: 280, display: "block" }} />
                {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} style={{ position: "absolute", left: 60 + (i % 3) * 70, top: 96 + Math.floor(i / 3) * 40, width: 16, height: 16, borderRadius: 8, background: i < done ? "#fde68a" : "transparent", boxShadow: i < done ? "0 0 16px 6px rgba(251,191,36,.7)" : "none" }} />)}
              </div>
              <div style={{ marginTop: -30 }}>{label}</div>
            </div>
          );
          if (j.id === "closer") return (
            <div key={j.id} style={{ position: "absolute", left: p.x - 215, top: p.y - 230, width: 260, textAlign: "center", zIndex: 9 }}>
              <div style={{ position: "absolute", left: "15%", right: "15%", bottom: 50, height: 44, borderRadius: "50%", background: j.unlocked ? "rgba(251,191,36,.6)" : "rgba(60,60,80,.25)", filter: "blur(14px)" }} />
              <div style={{ position: "relative", display: "inline-block", filter: j.unlocked ? "drop-shadow(0 0 30px #fbbf24)" : "drop-shadow(0 12px 12px rgba(0,0,0,.28))" }}>
                <img src="/world/job_closer.png" alt="" style={{ width: 250, display: "block" }} />
                {/* 入口の紋章4つ：取得ごとに点灯 */}
                {[0, 1, 2, 3].map((i) => <div key={i} style={{ position: "absolute", left: 80 + i * 26, bottom: 28, width: 16, height: 16, borderRadius: 9, background: i < done ? "#fde68a" : "rgba(255,255,255,.35)", border: "2px solid #b45309", boxShadow: i < done ? "0 0 12px 4px rgba(251,191,36,.8)" : "none" }} />)}
                {j.unlocked && <div style={{ position: "absolute", left: "50%", bottom: 40, transform: "translateX(-50%)", width: 60, height: 70, background: "radial-gradient(ellipse at 50% 100%, rgba(251,191,36,.9), rgba(251,191,36,0) 70%)" }} />}
              </div>
              <div style={{ marginTop: -36 }}>{label}</div>
            </div>
          );
          return (
            <div key={j.id} style={{ position: "absolute", left: p.x - 170, top: p.y - 250, width: 340, textAlign: "center", zIndex: 9 }}>
              <div style={{ position: "relative", display: "inline-block", filter: j.unlocked ? "drop-shadow(0 0 30px #fbbf24)" : `brightness(${0.75 + ratio * 0.25}) saturate(${0.5 + ratio * 0.5}) opacity(${0.75 + ratio * 0.25})`, transition: "filter .6s" }}>
                <img src="/world/job_manager.png" alt="" style={{ width: 320, display: "block" }} />
              </div>
              {haze && [0, 1].map((i) => <img key={i} src="/world/sm/cloud_soft.png" alt="" style={{ position: "absolute", left: 20 + i * 140, top: 150 + (i % 2) * 60, width: 170, opacity: 0.85 - ratio * 0.7, pointerEvents: "none", animation: `swFloat ${5 + i}s ease-in-out infinite alternate` }} />)}
              <div style={{ marginTop: -40 }}>{label}</div>
            </div>
          );
        })}

        {/* ---------- 全体表示のときだけ出す、西側2エリアの看板（東の4エリアと同じ見た目） ---------- */}
        {lodWorld && (() => { const main = (stages ?? []).filter((x) => !x.track); return (<>
          <div style={{ ...plateCss, left: 720, top: 790, pointerEvents: "none" }}>{em("skill")}スキルの成長<span style={plateNum}>{res.nodes.filter((n) => n.status === "unlocked").length} / {res.nodes.length}</span></div>
          <div style={{ ...plateCss, left: 1540, top: 1130, pointerEvents: "none" }}>{em("work")}仕事の成長{main.length > 0 ? <span style={plateNum}>{main.filter((x) => x.cleared).length} / {main.length}</span> : null}</div>
        </>); })()}

        {/* ---------- やることのマス（広場）と CAへの道 ---------- */}
        {extras && (() => {
          const tap = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); if (drag.current?.moved) return; nodeClicked.current = true; fn(); };
          const caDone = CA_LEVELS.filter((l) => extras.ca[l.id] === "done").length;
          const gateOk = extras.ca[CA_GATE.id] === "done";
          const caNext = gateOk ? CA_LEVELS.find((l) => extras.ca[l.id] !== "done") : null;
          const plate = plateCss;
          const label: React.CSSProperties = { display: lodDetail ? undefined : "none", fontSize: 9.5, fontWeight: 800, lineHeight: 1.2, color: "#102F70", background: "rgba(255,255,255,.95)", borderRadius: 7, padding: "2px 5px", textAlign: "center", boxShadow: "0 1px 4px rgba(16,47,112,.2)" };
          // 印（絵）の上に、状態の小さなしるしを重ねる
          const badge = (st: string, text?: string) => st === "done" ? <i style={{ position: "absolute", right: -3, top: -3, width: 16, height: 16, borderRadius: "50%", background: "#1F9D6B", border: "2px solid #fff", display: "grid", placeItems: "center" }}><b style={{ width: 4, height: 8, borderRight: "2.5px solid #fff", borderBottom: "2.5px solid #fff", transform: "rotate(45deg) translate(-1px,-1px)" }} /></i>
            : text ? <i style={{ position: "absolute", right: -5, top: -5, minWidth: 17, height: 17, borderRadius: 999, background: st === "pending" ? "#1454B8" : "#7A5AD9", border: "2px solid #fff", color: "#fff", fontSize: 9.5, fontWeight: 900, fontStyle: "normal", display: "grid", placeItems: "center", padding: "0 3px" }}>{text}</i> : null;
          return (
            <>
              {/* 絵：広場の地面、CAへの道の地面（どちらも草原の上に重ねる） */}
              <img src="/world/sw2/plaza.webp" alt="" draggable={false} style={{ position: "absolute", left: PLAZA_BOX.x, top: PLAZA_BOX.y, width: PLAZA_BOX.w, zIndex: 4, pointerEvents: "none" }} />
              {/* 絵：王立アカデミー（北）と 未知への冒険（南）。短い南北の道は、土地やメインストリートの草に隠れないよう上に重ねる */}
              {WIDE_ROADS.map((r, i) => (
                <div key={i} style={{ position: "absolute", left: r.cx - r.w / 2, top: r.y, width: r.w, height: r.h, overflow: "hidden", zIndex: 6, pointerEvents: "none", WebkitMaskImage: `linear-gradient(${r.keep === "top" ? "to bottom" : "to top"}, #000 82%, transparent)`, maskImage: `linear-gradient(${r.keep === "top" ? "to bottom" : "to top"}, #000 82%, transparent)` }}>
                  <img src="/world/sw2/road_ns_wide.webp" alt="" draggable={false} style={{ position: "absolute", left: 0, width: r.w, ...(r.keep === "top" ? { top: 0 } : { bottom: 0 }) }} />
                </div>
              ))}
              {/* 絵：王立図書館（学びの広場の目印） */}
              <div onClick={extras.onLibrary ? tap(extras.onLibrary) : undefined} role="button" aria-label="王立図書館" style={{ position: "absolute", left: LIBRARY.x, top: LIBRARY.y, width: LIBRARY.w, zIndex: 8, cursor: "pointer", textAlign: "center" }}>
                <img src="/world/sw2/library.webp" alt="" draggable={false} style={{ width: "100%", display: "block", filter: "drop-shadow(0 6px 5px rgba(16,47,112,.22))" }} />
                <div style={{ display: lodWorld ? "none" : "inline-block", marginTop: -14, position: "relative", background: "linear-gradient(180deg,#fff,#eef6ff)", border: "2px solid #D9A441", borderRadius: 999, padding: "2px 11px", fontSize: 11.5, fontWeight: 900, color: "#102F70", boxShadow: "0 3px 0 rgba(16,47,112,.22)", whiteSpace: "nowrap", transform: isMobile ? `scale(${Math.min(inv, 1.35)})` : undefined, transformOrigin: "50% 0" }}>王立図書館</div>
                {EXTRA_DEFS.length > 0 && EXTRA_DEFS.every((d) => extras.st[d.id]?.state === "done") && <img src="/world/sw2/fx_trophy.webp" alt="" draggable={false} style={{ position: "absolute", right: -30, bottom: 8, width: 52 }} />}
              </div>
              {/* 思考力・計画力トレーニング：訓練場（図書館のとなり）と、丘（7章・14スキル）。絵はChatGPT製 */}
              {extras.onTraining && <>
                <div onClick={tap(() => extras.onTraining!())} role="button" aria-label="訓練場" style={{ position: "absolute", left: TRAINING_HALL.x, top: TRAINING_HALL.y, width: TRAINING_HALL.w, zIndex: 8, cursor: "pointer", textAlign: "center" }}>
                  <img src="/world/sw2/training_hall.webp" alt="" draggable={false} style={{ width: "100%", display: "block", filter: "drop-shadow(0 5px 4px rgba(16,47,112,.2))" }} />
                  <div style={{ display: lodWorld ? "none" : "inline-block", marginTop: -10, position: "relative", background: "linear-gradient(180deg,#fff,#eef6ff)", border: "2px solid #D9A441", borderRadius: 999, padding: "2px 10px", fontSize: 11, fontWeight: 900, color: "#102F70", boxShadow: "0 3px 0 rgba(16,47,112,.22)", whiteSpace: "nowrap", transform: isMobile ? `scale(${Math.min(inv, 1.35)})` : undefined, transformOrigin: "50% 0" }}>訓練場</div>
                </div>
                <img src="/world/sw2/training_land.webp" alt="" draggable={false} style={{ position: "absolute", left: TRAINING_LAND.x, top: TRAINING_LAND.y, width: TRAINING_LAND.w, zIndex: 4, pointerEvents: "none" }} />
                <div onClick={tap(() => extras.onTraining!())} style={{ ...plate, left: TRAINING_SIGN.x, top: TRAINING_SIGN.y, cursor: "pointer", fontSize: 13 }}>思考力・計画力<span style={plateNum}>{extras.training ? `${extras.training.done} / ${extras.training.total}` : "準備中"}</span></div>
                {GROWTH_ROADMAP.map((c, i) => [c.think, c.plan].map((nm, k) => { const pos = TRAINING_PADS[i][k]; const live = GROWTH_SKILLS.find((x) => x.name === nm); return (
                  <div key={nm} onClick={tap(() => extras.onTraining!(live?.key))} style={{ position: "absolute", left: pos.x - 42, top: pos.y - 20, width: 84, zIndex: 9, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                    {live ? <img src={`/training/emblem_${live.key}.webp`} alt="" draggable={false} style={{ width: 36, height: 36, filter: "drop-shadow(0 3px 2px rgba(16,47,112,.35))" }} /> : <img src={`/world/sw2/${k === 0 ? "emblem_think" : "emblem_work"}.webp`} alt="" draggable={false} style={{ width: 34, height: 34, opacity: 0.6, filter: "grayscale(.7) drop-shadow(0 3px 2px rgba(16,47,112,.3))" }} />}
                    <div style={{ ...label, maxWidth: 84, opacity: live ? 1 : 0.72 }}>{nm}{!live && <span style={{ display: "block", fontSize: 8.5, color: "#5b6b8c" }}>準備中</span>}</div>
                  </div>
                ); }))}
              </>}
              <img src="/world/sw2/academy_land.webp" alt="" draggable={false} style={{ position: "absolute", left: ACADEMY_LAND.x, top: ACADEMY_LAND.y, width: ACADEMY_LAND.w, zIndex: 4, pointerEvents: "none" }} />
              <img src="/world/sw2/life_land.webp" alt="" draggable={false} style={{ position: "absolute", left: LIFE_LAND.x, top: LIFE_LAND.y, width: LIFE_LAND.w, zIndex: 4, pointerEvents: "none" }} />
              {extras.onAcademy && <>
                <div onClick={tap(extras.onAcademy)} aria-label="王立アカデミー" role="button" style={{ position: "absolute", left: ACADEMY_DOOR.x - 190, top: ACADEMY_DOOR.y - 170, width: 380, height: 250, zIndex: 9, cursor: "pointer" }} />
                <div onClick={tap(extras.onAcademy)} style={{ ...plate, left: ACADEMY_SIGN.x, top: ACADEMY_SIGN.y, cursor: "pointer", fontSize: 15 }}>{em("academy")}王立アカデミー{extras.map ? <span style={plateNum}>研修 {extras.map.academy.length}</span> : null}</div>
              </>}
              {(() => { const all = extras.map ? Object.values(extras.map.life) : []; const d = all.reduce((n, x) => n + x.done, 0), t = all.reduce((n, x) => n + x.items.length, 0); const open = extras.onLifeAll ? tap(extras.onLifeAll) : undefined; return (<>
                {t > 0 && d === t && <img src="/world/sw2/fx_trophy.webp" alt="" draggable={false} style={{ position: "absolute", left: LIFE_COMPASS.x - 32, top: LIFE_COMPASS.y - 60, width: 64, zIndex: 10, pointerEvents: "none" }} />}
                <div onClick={open} aria-label="未知への冒険の進み具合" role="button" style={{ position: "absolute", left: LIFE_COMPASS.x - 78, top: LIFE_COMPASS.y - 58, width: 156, height: 116, borderRadius: "50%", zIndex: 9, cursor: "pointer" }} />
                <div onClick={open} style={{ ...plate, left: LIFE_SIGN.x, top: LIFE_SIGN.y, cursor: "pointer", fontSize: 15 }}>{em("life")}未知への冒険{extras.map ? <span style={plateNum}>{d} / {t}</span> : null}</div>
              </>); })()}
              {LIFE_FACS.map((f) => { const ls = extras.map?.life[f.key]; const h = f.w * 0.74; return (
                <div key={f.key} onClick={extras.onLife ? tap(() => extras.onLife!(f.key)) : undefined} style={{ position: "absolute", left: f.pos.x - f.w / 2, top: f.pos.y - h * 0.72, width: f.w, zIndex: 9, cursor: "pointer", textAlign: "center" }}>
                  <img src={`/world/sw2/${f.img}.webp`} alt="" draggable={false} style={{ width: "100%", display: "block", filter: "drop-shadow(0 6px 5px rgba(16,47,112,.22))" }} />
                  {ls && ls.items.length > 0 && ls.done === ls.items.length && <img src="/world/sw2/fx_flag_gold.webp" alt="" draggable={false} style={{ position: "absolute", right: -6, top: h * 0.3, width: 44 }} />}
                  {ls && ls.done > 0 && ls.done < ls.items.length && <img src="/world/sw2/fx_flag_blue.webp" alt="" draggable={false} style={{ position: "absolute", right: -6, top: h * 0.34, width: 40 }} />}
                  <div style={{ display: lodWorld ? "none" : "inline-flex", transform: isMobile ? `scale(${Math.min(inv, 1.35)})` : undefined, transformOrigin: "50% 0", alignItems: "center", gap: 5, marginTop: -12, background: "linear-gradient(180deg,#fff,#eef6ff)", border: "2px solid #D9A441", borderRadius: 999, padding: "2px 10px 2px 3px", boxShadow: "0 3px 0 rgba(16,47,112,.22)", whiteSpace: "nowrap", position: "relative" }}>
                    <img src={`/world/sw2/emblem_life_${f.key}.webp`} alt="" draggable={false} style={{ width: 26, height: 26 }} />
                    <span style={{ fontSize: 11.5, fontWeight: 900, color: "#102F70" }}>{f.name}</span>
                    {ls && <span style={{ fontSize: 11, fontWeight: 900, color: ls.done > 0 ? "#8a5a00" : "#5b6b8c" }}>{ls.done} / {ls.items.length}</span>}
                  </div>
                </div>
              ); })}
              {/* 絵：つなぎの道と草原の飾り */}
              <img src="/world/sw2/path_link.webp" alt="" draggable={false} style={{ position: "absolute", left: LINK_PATH.x, top: LINK_PATH.y, width: LINK_PATH.w, zIndex: 5, pointerEvents: "none", transform: LINK_PATH.flip ? "scaleX(-1)" : undefined }} />
              {DECOS.map((d) => <img key={d.f} src={`/world/sw2/${d.f}.webp`} alt="" draggable={false} style={{ position: "absolute", left: d.x, top: d.y, width: d.w, zIndex: 5, pointerEvents: "none" }} />)}
              <img src="/world/sw2/land_ca.webp" alt="" draggable={false} style={{ position: "absolute", left: CA_LAND.x, top: CA_LAND.y, width: CA_LAND.w, zIndex: 4, pointerEvents: "none" }} />
              <img src="/world/sw2/ca_tower.webp" alt="キャリアアドバイザーの塔" draggable={false} style={{ position: "absolute", left: CA_TOWER.x - 120, top: CA_TOWER.y - 205, width: 240, zIndex: 7, pointerEvents: "none", filter: "drop-shadow(0 10px 10px rgba(16,47,112,.25))" }} />
              <div onClick={tap(extras.onCa)} style={{ position: "absolute", left: CA_GATE_POS.x - 62, top: CA_GATE_POS.y - 112, width: 124, zIndex: 9, cursor: "pointer", textAlign: "center" }}>
                <img src="/world/sw2/gate_3.webp" alt="" draggable={false} style={{ width: "100%", filter: gateOk ? "none" : "grayscale(.55) brightness(1.05)" }} />
                <div style={{ ...label, display: lodWorld ? "none" : "inline-block", marginTop: -8, fontSize: 10.5, border: "2px solid #D9A441", borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap", color: gateOk ? "#8a5a00" : "#102F70", background: gateOk ? "#fff3d1" : "#fff" }}>{gateOk ? "内定：承認ずみ" : extras.ca[CA_GATE.id] === "pending" ? "内定：承認待ち" : "入口：内定が出たら"}</div>
              </div>
              {CA_LEVELS.map((l) => { const st = extras.ca[l.id] ?? "todo"; const now = caNext?.id === l.id; const dim = st === "todo" && !now; return (
                <div key={l.id} onClick={tap(extras.onCa)} style={{ position: "absolute", left: l.pos.x - 46, top: l.pos.y - 22, width: 92, zIndex: 9, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                  <div style={{ position: "relative", width: 40, height: 41, filter: now ? "drop-shadow(0 0 7px rgba(122,90,217,.95))" : "drop-shadow(0 3px 2px rgba(16,47,112,.35))" }}>
                    <img src="/world/sw2/token_ca.webp" alt="" draggable={false} style={{ width: "100%", opacity: dim ? 0.6 : 1, filter: dim ? "grayscale(.7)" : "none" }} />
                    {badge(st, String(l.lv))}
                  </div>
                  <div style={{ ...label, whiteSpace: "nowrap" }}>{l.title}</div>
                </div>
              ); })}
              {caDone === 12 && <img src="/world/sw2/fx_trophy.webp" alt="" draggable={false} style={{ position: "absolute", left: CA_TOWER.x + 70, top: CA_TOWER.y - 40, width: 64, zIndex: 10, pointerEvents: "none" }} />}
              <div onClick={tap(extras.onCa)} style={{ ...plate, left: CA_SIGN.x, top: CA_SIGN.y, cursor: "pointer" }}>{em("ca")}CAへの道<span style={plateNum}>{caDone} / 12</span></div>

              {/* 広場の看板とマス */}
              <div style={{ ...plate, left: PLAZA_SIGN.x, top: PLAZA_SIGN.y, pointerEvents: "none", fontSize: 15 }}>{em("learn")}学びの広場<span style={plateNum}>{EXTRA_DEFS.filter((d) => extras.st[d.id]?.state === "done").length} / {EXTRA_DEFS.length}</span></div>
              {EXTRA_DEFS.map((d) => { const x = extras.st[d.id]; const st = x?.state ?? "soon"; const dim = st === "soon"; return (
                <div key={d.id} onClick={tap(() => extras.onSpot(d.id))} style={{ position: "absolute", left: d.x - 42, top: d.y - 23, width: 84, zIndex: 9, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                  <div style={{ position: "relative", width: 40, height: 41, filter: "drop-shadow(0 3px 2px rgba(16,47,112,.35))" }}>
                    <img src={`/world/sw2/token_${d.link ?? d.kind}.webp`} alt="" draggable={false} style={{ width: "100%", opacity: dim ? 0.6 : 1, filter: dim ? "grayscale(.7)" : "none" }} />
                    {badge(st, st === "doing" && x?.total ? `${x.done}/${x.total}` : undefined)}
                  </div>
                  <div style={{ ...label, maxWidth: 84 }}>{d.title}</div>
                </div>
              ); })}
            </>
          );
        })()}

        {/* ---------- アバター ---------- */}
        <div style={{ position: "absolute", left: avatarAt.x - 64 - 74, top: avatarAt.y - 150, width: 128, zIndex: 30, pointerEvents: "none" }}>
          <div style={{ position: "absolute", left: 14, right: 14, bottom: -4, height: 40, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(251,191,36,.7), rgba(251,191,36,0) 70%)", animation: "swGlow 1.8s ease-in-out infinite alternate" }} />
          <div style={{ position: "absolute", left: 38, right: 38, bottom: 6, height: 16, borderRadius: "50%", background: "rgba(0,0,0,.25)", filter: "blur(4px)" }} />
          {bubble && (
            <div style={{ position: "absolute", bottom: bubbleSub ? 150 : 136, left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap", background: "linear-gradient(180deg,#fff,#fffbeb)", borderRadius: 16, padding: "7px 14px", fontSize: 13, fontWeight: 900, color: "#1e293b", boxShadow: "0 6px 16px rgba(0,0,0,.2)", border: "2.5px solid #fde68a", textAlign: "center" }}>
              {currentNode && <div style={{ fontSize: 9, letterSpacing: 1, color: "#b45309" }}>🎯 CURRENT QUEST ・ {currentNode.name}</div>}
              <div>{bubble}</div>
              {bubbleSub && <div style={{ fontSize: 11, fontWeight: 800, color: "#92400e", marginTop: 2 }}>{bubbleSub}</div>}
              <div style={{ position: "absolute", bottom: -8, left: "50%", marginLeft: -7, width: 14, height: 14, background: "#fffbeb", transform: "rotate(45deg)", borderRight: "2.5px solid #fde68a", borderBottom: "2.5px solid #fde68a" }} />
            </div>
          )}
          {title && (
            <div style={{ position: "absolute", top: -4, left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap", padding: "2px 9px", borderRadius: 999, background: "linear-gradient(135deg,#fde68a,#f59e0b)", color: "#78350f", fontSize: 10.5, fontWeight: 900, border: "1.5px solid #fff", boxShadow: "0 2px 8px rgba(180,120,0,.35)", zIndex: 2 }}>{title.icon ?? "🏅"} {title.name}</div>
          )}
          <div style={{ animation: "swBob 2.4s ease-in-out infinite", position: "relative", transform: facingLeft ? "scaleX(-1)" : "none", height: layered ? 150 : undefined }}>
            {/* 2.0：保存済みの合成アバター（素体×髪×衣装）を全身表示。未作成はプリセット→絵文字の順にフォールバック */}
            {layered ? (
              <div style={{ position: "absolute", bottom: -2, left: "50%", transform: "translateX(-50%)", width: 172, filter: "drop-shadow(0 10px 10px rgba(0,0,0,.28))" }}>
                <AvatarLayered config={layered.cfg} job={layered.job} showFallback={false} />
              </div>
            ) : avatarId ? <img src={`/avatars/${avatarId}.png`} alt="" style={{ width: 128, display: "block", filter: "drop-shadow(0 10px 10px rgba(0,0,0,.28))" }} /> : <div style={{ fontSize: 100, textAlign: "center" }}>🧑‍🚀</div>}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes swCloud{0%{transform:translateX(-30vw)}100%{transform:translateX(130vw)}}
        @keyframes swFloat{from{transform:translateY(0)}to{transform:translateY(-10px)}}
        @keyframes swBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
        @keyframes swBounce{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-7px)}}
        @keyframes swPulse{0%,100%{opacity:.6;transform:scale(.95)}50%{opacity:1;transform:scale(1.06)}}
        @keyframes swTwinkle{from{opacity:.2;transform:scale(.6)}to{opacity:1;transform:scale(1.2)}}
        @keyframes swGlow{from{opacity:.55;transform:scale(.92)}to{opacity:1;transform:scale(1.06)}}
        @keyframes swFlag{from{transform:skewY(-6deg)}to{transform:skewY(6deg)}}
        @keyframes swAirship{from{transform:translateX(-200px)}to{transform:translateX(${WORLD_W + 200}px)}}
        @keyframes swBalloon{from{transform:translate(0,0)}to{transform:translate(70px,-30px)}}
        @keyframes swBird{0%{transform:translateX(-80px)}100%{transform:translateX(2100px)}}
        @keyframes swFlow{to{stroke-dashoffset:-60}}
        @keyframes swStep{0%,100%{opacity:.15}50%{opacity:1}}
        @keyframes swSpin{to{transform:rotate(360deg)}}
        @keyframes swSway{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
        @keyframes swButterfly{0%{transform:translate(0,0)}50%{transform:translate(40px,-18px)}100%{transform:translate(80px,6px)}}
      `}</style>
    </div>
  );
}
