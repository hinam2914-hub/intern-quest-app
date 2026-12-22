"use client";
import { useEffect, useRef, useState } from "react";
import { JOBS, type JobKey } from "../onboarding/job/page";
import type { AvatarConfig } from "../lib/avatar/catalog";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import TutorialMark from "../components/TutorialMark";
import { evaluateUser, syncUnlocks, requestCheck, getFocus, focusOp, nextQuestCandidates, questMission, ruleRecommendations, getMentorRecommendations, type EvalResult, type NodeState, type Focus, type Reco } from "../lib/skills";
import SkillWorld, { type Walk } from "./SkillWorld";
import { GROWTH_SKILLS, loadGrowth } from "../lib/growthSkills";
import EventBar, { type BarEvent } from "./EventBar";
import { EXTRA_DEFS, CA_LEVELS, CA_GATE, CA_CENTER, loadExtras, loadMapExtra, type ExtrasResult, type MapExtra, type LifeKey } from "./extras";
import { SpotPanel, CaPanel, LifePanel, LifeOverview, AcademyPanel } from "./ExtraPanel";
import DetailPanel from "./DetailPanel";
import { AREAS, NODE_POS, START, AREA_COLOR, type Pt } from "./world";
import type { CamCmd } from "./camera";
import { evaluateStages, submitStageClaim, stageText, IP_POINTS, type StageResult } from "../lib/stages";
import StagePanel from "./StagePanel";
import { useJourney, StepCard } from "../journey/core";
import { JOURNEY_POS } from "./world";

type Celebration = { id?: string; title: string; sub: string; icon: string; key: boolean };

/** 下のナビ：東に足した4つの土地（カメラの範囲は camera.ts の AREA_BOX） */
const EAST_NAV = [
  { key: "plaza", emoji: "📖", label: "学び", col: "#1454B8" },
  { key: "academy", emoji: "🎓", label: "研修", col: "#0e7490" },
  { key: "life", emoji: "🧭", label: "人生", col: "#b7791f" },
  { key: "ca", emoji: "🏛️", label: "CA", col: "#b45309" },
];

export default function SkillBoardPage() {
  const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [avatarId, setAvatarId] = useState<string | null>(null);
  const [layered, setLayered] = useState<{ cfg: AvatarConfig; job: JobKey } | null>(null);
  const [res, setRes] = useState<EvalResult | null>(null);
  const [focus, setFocus] = useState<Focus>({ current: null, subs: [] });
  const [mentorRecos, setMentorRecos] = useState<Reco[]>([]);
  const [title, setTitle] = useState<{ name: string; icon: string | null } | null>(null);
  const [locId, setLocId] = useState<string | null>(null);
  const [sel, setSel] = useState<NodeState | null>(null);
  const [focusTo, setFocusTo] = useState<{ key: number; target: Pt } | undefined>();
  const [celebrate, setCelebrate] = useState<Celebration[]>([]);
  const [walk, setWalk] = useState<Walk | null>(null);
  const pendingWalks = useRef<string[]>([]);
  const [chooser, setChooser] = useState<{ node: NodeState; reason: string }[] | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [camCmd, setCamCmd] = useState<CamCmd | undefined>();
  const [navArea, setNavArea] = useState<string | null>(null);
  const [skillNav, setSkillNav] = useState(false);   // スマホ：下のナビで「スキル」を押すと、5エリアの段が開く   // 下部ナビの強調（world | area key）
  const [questOpen, setQuestOpen] = useState(false);
  const [stageRes, setStageRes] = useState<StageResult | null>(null);
  const [stageOpen, setStageOpen] = useState(false);
  // やることのマス（学習・チャレンジ・練習）と CAへの道
  const [extras, setExtras] = useState<ExtrasResult | null>(null);
  const [spotSel, setSpotSel] = useState<string | null>(null);
  const [caOpen, setCaOpen] = useState(false);
  const [mapEx, setMapEx] = useState<MapExtra | null>(null);
  const [barEv, setBarEv] = useState<BarEvent>({ state: "none", items: 0 });   // 1月のイベントで進んだ数（サーバー側で数える）
  const [trainN, setTrainN] = useState<{ done: number; total: number } | null>(null);
  const [lifeSel, setLifeSel] = useState<LifeKey | null>(null);
  const [acOpen, setAcOpen] = useState(false);
  const [lifeAll, setLifeAll] = useState(false);
  const [stageFocus, setStageFocus] = useState<string | null>(null);   // STAGEパネルで最初に見せる拠点
  const locRef = useRef<string | null>(null);
  // 冒険マップ（7STEP）。地図の「はじまりの道」に並べ、タップで申請カードを開く
  const jr = useJourney();
  const [jrSel, setJrSel] = useState<number | null>(null);
  const jrOpened = useRef(false);
  function goJourney(open = true) {
    const no = jr.currentNo; const p = JOURNEY_POS[no]; if (!p) return;
    setNavArea("comm"); setCamCmd({ key: Date.now(), mode: "quest", target: p }); if (open) setJrSel(no);
  }

  function lastUnlockedId(r: EvalResult) {
    return [...r.nodes].filter((n) => n.status === "unlocked" && n.unlocked_at).sort((a, b) => (b.unlocked_at! > a.unlocked_at! ? 1 : -1))[0]?.id ?? null;
  }
  async function refreshFocus(u: string, r: EvalResult) {
    let f = await getFocus(supabase, u);
    // 取得済みが残っていれば除去（サーバーで再採番）
    for (const id of [f.current, ...f.subs]) { if (id && r.nodes.find((n) => n.id === id)?.status === "unlocked") await focusOp(supabase, "remove", id); }
    f = await getFocus(supabase, u); setFocus(f); return f;
  }

  async function load(initial = false) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push("/login"); return; }
    setUid(user.id);
    const { data: prof } = await supabase.from("profiles").select("avatar_config, job_class").eq("id", user.id).single();
    setAvatarId((prof as any)?.avatar_config?.id ?? null);
    { const ac = (prof as any)?.avatar_config; const jc = (prof as any)?.job_class; setLayered(ac?.type === "layered" && jc && JOBS.some((j) => j.key === jc) ? { cfg: ac, job: jc } : null); }
    let r = await evaluateUser(supabase, user.id);
    if (initial) { const l = lastUnlockedId(r); setLocId(l); locRef.current = l; }
    const { newNodes, newJobs } = await syncUnlocks(supabase, user.id, r);
    if (newNodes.length || newJobs.length) {
      r = await evaluateUser(supabase, user.id);
      setCelebrate([
        ...newNodes.map((n) => ({ id: n.id, title: n.name, sub: "SKILL UNLOCKED", icon: n.icon ?? "✨", key: n.kind === "key" })),
        ...newJobs.map((j) => ({ title: j.name, sub: "JOB UNLOCKED", icon: j.icon ?? "🏅", key: true })),
      ]);
      pendingWalks.current = newNodes.map((n) => n.id);
    }
    setRes(r);
    // STAGE（キャリアの階段）
    try {
      const st = await evaluateStages(supabase, user.id); setStageRes(st);
      loadExtras(supabase, user.id).then(setExtras).catch(() => {});
      loadMapExtra(supabase, user.id).then(setMapEx).catch(() => {});
      // 1月のイベント：期間と、自分が期間中にクリアした数（読むだけ。SQLがまだなら何も出さない）
      (async () => {
        const { data: cev } = await supabase.from("cup_events").select("starts_at, ends_at").eq("event_key", "newyear2027").maybeSingle();
        if (!cev) return;
        const now = Date.now(); const state = now < new Date((cev as any).starts_at).getTime() ? "before" : now < new Date((cev as any).ends_at).getTime() ? "on" : "after";
        const { data: it, error } = await supabase.rpc("cup_items", { p_event: "newyear2027" });
        if (error) return;
        setBarEv({ state, items: Number(((it as any[]) || []).find((r) => r.user_id === user.id)?.items) || 0 });
      })().catch(() => {});
      // トレーニング：実践者に認定されたスキルの数（読むだけ。SQLがまだなら数は出さない）
      loadGrowth(supabase, user.id).then((g) => setTrainN(g.ready ? { done: GROWTH_SKILLS.filter((k) => g.by[k.key].rank === 2).length, total: GROWTH_SKILLS.length } : null)).catch(() => {});
      if (st.newCleared.length && !initial) setCelebrate((q) => [...q, ...st.newCleared.map((x) => ({ title: x.name, sub: "STAGE CLEAR", icon: x.icon, key: true }))]);
      else if (st.newCleared.length && initial) {
        // 初回ロード時に新規クリアがあれば演出（過去分の一括付与は演出なし：3件以上は静かに）
        if (st.newCleared.length <= 2) setCelebrate((q) => [...q, ...st.newCleared.map((x) => ({ title: x.name, sub: "STAGE CLEAR", icon: x.icon, key: true }))]);
      }
    } catch {}
    setMentorRecos(await getMentorRecommendations(supabase, user.id, r));
    // 称号：直近に獲得したものを装備扱い。新規取得は TITLE UNLOCKED 演出
    try {
      const { data: ub } = await supabase.from("user_badges").select("badge_id, granted_at, badges(name, icon)").eq("user_id", user.id).order("granted_at", { ascending: false }).limit(20);
      const list = (ub ?? []).map((x: any) => ({ id: x.badge_id as string, name: x.badges?.name as string, icon: (x.badges?.icon ?? null) as string | null }));
      if (list.length) setTitle({ name: list[0].name, icon: list[0].icon });
      const key = `iq_seen_badges_${user.id}`;
      const seen: string[] = JSON.parse(localStorage.getItem(key) ?? "null") ?? [];
      if (localStorage.getItem(key) !== null) {
        const fresh = list.filter((b) => !seen.includes(b.id));
        if (fresh.length) setCelebrate((q) => [...q, ...fresh.map((b) => ({ title: b.name, sub: "TITLE UNLOCKED", icon: b.icon ?? "🏆", key: false }))]);
      }
      localStorage.setItem(key, JSON.stringify(list.map((b) => b.id)));
    } catch {}
    const f = newNodes.length ? await getFocus(supabase, user.id) : await refreshFocus(user.id, r);
    if (newNodes.length) setFocus(f);
    if (initial && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("focus") === "1" && f.current && NODE_POS[f.current]) setTimeout(() => { setCamCmd({ key: Date.now(), mode: "quest", target: NODE_POS[f.current!] }); setNavArea(r.nodes.find((n) => n.id === f.current)?.category ?? null); }, 300);
    if (sel) setSel(r.nodes.find((n) => n.id === sel.id) ?? null);
  }
  useEffect(() => { load(true); const f = () => setIsMobile(window.innerWidth < 640); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 演出を閉じたら歩行開始
  function closeCelebration() {
    const rest = celebrate.slice(1); setCelebrate(rest);
    if (rest.length === 0 && pendingWalks.current.length) startNextWalk();
  }
  function startNextWalk() {
    const id = pendingWalks.current.shift(); if (!id) { finishWalks(); return; }
    const from = locRef.current && NODE_POS[locRef.current] ? NODE_POS[locRef.current] : START;
    setFocusTo({ key: Date.now(), target: NODE_POS[id] });
    setWalk({ key: Date.now(), from, to: NODE_POS[id] });
    locRef.current = id;
  }
  function onWalkEnd() { setLocId(locRef.current); setWalk(null); if (pendingWalks.current.length) setTimeout(startNextWalk, 300); else finishWalks(); }
  async function finishWalks() {
    if (!uid || !res) return;
    const wasCurrent = focus.current;
    const f = await refreshFocus(uid, res);
    const justId = locRef.current ?? undefined;
    if (!f.current || (wasCurrent && wasCurrent === justId)) {
      const cands = nextQuestCandidates(res, [f.current, ...f.subs].filter(Boolean) as string[], justId);
      if (cands.length) setChooser(cands);
    }
  }

  async function onChallenge(n: NodeState) {
    if (!uid) return;
    let r = await focusOp(supabase, "add", n.id);
    if (!r.ok && r.error === "full") {
      const oldest = focus.subs[focus.subs.length - 1];
      if (!confirm("挑戦中のスキルが3つあります。一番古いサブクエストと入れ替えますか？")) return;
      if (oldest) await focusOp(supabase, "remove", oldest);
      r = await focusOp(supabase, "add", n.id);
    }
    if (!r.ok) { alert("登録できませんでした：" + r.error); return; }
    const f = await getFocus(supabase, uid); setFocus(f);
    if (f.current === n.id) setFocusTo({ key: Date.now(), target: NODE_POS[n.id] });
  }
  async function onPromote(n: NodeState) { if (!uid) return; await focusOp(supabase, "promote", n.id); setFocus(await getFocus(supabase, uid)); }
  async function onRemoveFocus(n: NodeState) { if (!uid) return; await focusOp(supabase, "remove", n.id); setFocus(await getFocus(supabase, uid)); }
  async function chooseNext(n: NodeState) { if (!uid) return; await focusOp(supabase, "add", n.id); await focusOp(supabase, "promote", n.id); setFocus(await getFocus(supabase, uid)); setChooser(null); setFocusTo({ key: Date.now(), target: NODE_POS[n.id] }); }

  async function onRequestCheck(n: NodeState) { if (!uid) return; const ok = await requestCheck(supabase, uid, n.id); alert(ok ? "メンター認定を申請しました！" : "すでに申請中です"); await load(); }
  async function onStageClaim(stageId: string, text: string, url: string) {
    if (!uid) return; const { error } = await submitStageClaim(supabase, uid, stageId, text, url);
    alert(error ? "送信に失敗しました: " + error.message : "申告しました。管理者が確認します。");
    setStageRes(await evaluateStages(supabase, uid));
  }
  async function onClaim(n: NodeState, text: string, url: string) {
    if (!uid || !text.trim()) { alert("内容を入力してください"); return; }
    await supabase.from("skill_claims").insert({ user_id: uid, node_id: n.id, description: text.trim(), url: url.trim() || null });
    alert("申告しました！メンターの承認を待ってね"); await load();
  }
  function jumpTo(p: Pt) { setFocusTo({ key: Date.now(), target: p }); }
  function jumpToAvatar() { jumpTo(locId && NODE_POS[locId] ? NODE_POS[locId] : START); }
  function goArea(k: string) { setNavArea(k); setCamCmd({ key: Date.now(), mode: "area", area: k }); }
  /** 東の土地のパネルを開く前に、ほかのパネルを閉じる */
  function closeExtra() { setSel(null); setJrSel(null); setStageOpen(false); setSpotSel(null); setCaOpen(false); setLifeSel(null); setAcOpen(false); setLifeAll(false); }
  function goWorld() { setNavArea("world"); setCamCmd({ key: Date.now(), mode: "world" }); }
  function goQuest() {
    const id = focus.current; const p = id && NODE_POS[id] ? NODE_POS[id] : null;
    if (!p) { jumpToAvatar(); return; }
    const cat = res?.nodes.find((n) => n.id === id)?.category ?? null; setNavArea(cat);
    setCamCmd({ key: Date.now(), mode: "quest", target: p });
  }

  // メニューの「冒険マップ」（?journey=1）から来たら、今いるSTEPへ寄って申請カードを開く
  useEffect(() => {
    if (jrOpened.current || jr.loading || !res) return;
    if (typeof window === "undefined" || new URLSearchParams(window.location.search).get("journey") !== "1") return;
    jrOpened.current = true; setTimeout(() => goJourney(true), 400);   // 途中で再描画されても取り消さない（1回だけ開く）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jr.loading, res]);

  if (!res) return <div style={{ minHeight: "100vh", background: "linear-gradient(180deg,#8fd3ff,#e6f6ff)", display: "flex", alignItems: "center", justifyContent: "center", color: "#1e3a5f", fontWeight: 800 }}>🌱 スキルワールドを読み込み中...</div>;
  const total = res.nodes.filter((n) => n.status === "unlocked").length;
  const focusState = sel ? (focus.current === sel.id ? "current" : focus.subs.includes(sel.id) ? "sub" : "none") : "none";
  const nextNode = sel ? res.nodes.find((n) => n.category === sel.category && n.order_no === sel.order_no + 1) ?? null : null;
  const prevNode = sel ? res.nodes.find((n) => n.category === sel.category && n.order_no === sel.order_no - 1) ?? null : null;
  const curNode = focus.current ? res.nodes.find((n) => n.id === focus.current) : null;
  const recos: Reco[] = [...mentorRecos, ...ruleRecommendations(res, [focus.current, ...focus.subs, ...mentorRecos.map((m) => m.nodeId)].filter(Boolean) as string[])];
  const curArea = (locId && res.nodes.find((n) => n.id === locId)?.category) ?? "comm";

  return (
    <div style={{ position: "fixed", inset: 0, overflow: "hidden" }}>
      <TutorialMark id="skill" />
      <SkillWorld extras={extras ? { st: extras.spots, ca: extras.ca, onSpot: (id) => { closeExtra(); setSpotSel(id); }, onCa: () => { closeExtra(); setCaOpen(true); }, map: mapEx, onLife: (k) => { closeExtra(); setLifeSel(k); }, onLifeAll: () => { closeExtra(); setLifeAll(true); }, onAcademy: () => { closeExtra(); setAcOpen(true); }, onLibrary: () => router.push("/learn"), onTraining: (k?: string) => router.push(k ? `/training?skill=${k}` : "/training"), training: trainN } : undefined} res={res} avatarId={avatarId} layered={layered} selectedId={sel?.id ?? null} onSelect={(n) => { if (n) setJrSel(null); setSel(n); }} focusTo={focusTo} focus={focus} locNodeId={locId} walk={walk} onWalkEnd={onWalkEnd} recos={recos} title={title} camCmd={camCmd} stages={stageRes?.stages} onStageTap={() => setStageOpen(true)} onAreaTap={(k) => setNavArea(k)} onCamMode={(m, a) => { if (m === "area" && a) setNavArea(a); }} journey={jr.loading ? undefined : jr.steps.map((s) => ({ no: s.no, displayNo: s.displayNo ?? s.no, img: s.img, title: s.title, state: jr.stateOf(s.no) }))} journeySel={jrSel} onJourneyTap={(no) => { setSel(null); setStageOpen(false); setJrSel(no); }}
        stagePoints={stageRes?.dept === "IP" ? IP_POINTS.map((q) => { const ss = stageRes.stages.filter((x) => x.point === q.key); return { ...q, done: ss.filter((x) => x.cleared).length, total: ss.length, cur: ss.some((x) => x.id === stageRes.current?.id || x.id === stageRes.currentRef?.id) }; }) : undefined}
        onStagePointTap={(k) => { setSel(null); setJrSel(null); setStageFocus(k); setStageOpen(true); }} />

      {(() => {
        // 進捗の帯：エリアごとの数（CAへの道は内定者だけが入れるので、全体には入れない）
        const sp = extras ? EXTRA_DEFS.map((d) => extras.spots[d.id]) : [];
        const life = mapEx ? Object.values(mapEx.life) : [];
        const main = stageRes ? stageRes.stages.filter((x) => !x.track) : [];
        const areas = [
          { label: "スキルの成長", done: res.nodes.filter((n) => n.status === "unlocked").length, total: res.nodes.length },
          { label: "仕事の成長", done: main.filter((x) => x.cleared).length, total: main.length },
          { label: "学びの広場", done: sp.filter((x) => x?.state === "done").length, total: extras ? EXTRA_DEFS.length : 0 },
          { label: "王立アカデミー", done: mapEx ? mapEx.academy.filter((c) => c.attended > 0).length : 0, total: mapEx ? mapEx.academy.length : 0 },
          { label: "未知への冒険", done: life.reduce((n, x) => n + x.done, 0), total: life.reduce((n, x) => n + x.items.length, 0) },
          { label: "思考力・計画力", done: trainN?.done ?? 0, total: trainN?.total ?? 0 },
        ];
        // 次にやること：学習コースの続き → チャレンジ → テスト の順で、最初に見つかった1つ
        const pick = (kind: string) => EXTRA_DEFS.find((d) => d.kind === kind && !d.link && (extras?.spots[d.id]?.state === "doing" || extras?.spots[d.id]?.state === "todo") && extras?.spots[d.id]?.href);
        const c = pick("course"), ch = pick("challenge"); const t = extras?.spots["x_test"];
        const next = c ? { text: `「${c.title}」の教材を見る`, href: extras!.spots[c.id].href! } : ch ? { text: `チャレンジ「${ch.title}」を出す`, href: "/challenge" } : t && t.state !== "done" ? { text: "テストを1つ受ける", href: "/tests" } : null;
        return <EventBar areas={areas} ev={barEv} next={next} isMobile={isMobile} onGo={(h) => router.push(h)} />;
      })()}

      {/* HUD 上 */}
      {isMobile ? (
        <div style={{ position: "absolute", top: 10, left: 10, right: 10, display: "flex", gap: 8, alignItems: "flex-start", zIndex: 40, pointerEvents: "none" }}>
          <button onClick={() => router.back()} style={{ pointerEvents: "auto", width: 38, height: 38, borderRadius: 19, border: "2px solid #fff", background: "linear-gradient(180deg,#fff,#eef6ff)", fontWeight: 900, fontSize: 16, color: "#1e3a5f", cursor: "pointer", boxShadow: "0 4px 12px rgba(30,58,95,.18)" }}>←</button>
          <div style={{ background: "linear-gradient(180deg,#fff,#eef6ff)", border: "2px solid #fff", borderRadius: 999, padding: "8px 12px", fontWeight: 900, fontSize: 12, color: "#1e3a5f", boxShadow: "0 4px 12px rgba(30,58,95,.18)", whiteSpace: "nowrap" }}>🌱 SKILL WORLD <span style={{ color: "#8b5cf6", marginLeft: 4 }}>{total}/{res.nodes.length}</span></div>
          {!jr.loading && <button onClick={() => goJourney(true)} style={{ pointerEvents: "auto", height: 38, borderRadius: 19, border: "2px solid #16a34a", background: "linear-gradient(180deg,#fff,#dcfce7)", padding: "0 10px", fontWeight: 900, fontSize: 12, color: "#166534", cursor: "pointer", boxShadow: "0 4px 12px rgba(22,101,52,.2)", whiteSpace: "nowrap" }}>🗺️ {jr.doneCount}/{jr.steps.length}</button>}
          <div style={{ flex: 1 }} />
          {!curNode && stageRes && (
            <button onClick={() => setStageOpen(true)} style={{ pointerEvents: "auto", width: 40, height: 40, borderRadius: 20, border: "2px solid #fbbf24", background: "#fff", fontSize: 18, cursor: "pointer", boxShadow: "0 4px 12px rgba(180,120,0,.2)" }}>🏁</button>
          )}
          {curNode && !questOpen && (
            <button onClick={() => setQuestOpen(true)} style={{ pointerEvents: "auto", position: "relative", width: 40, height: 40, borderRadius: 20, border: "2px solid #fde68a", background: "linear-gradient(180deg,#fffbeb,#fef3c7)", fontSize: 19, cursor: "pointer", boxShadow: "0 4px 12px rgba(180,120,0,.25)" }}>🎯<span style={{ position: "absolute", top: -2, right: -2, width: 10, height: 10, borderRadius: 5, background: "#ef4444", border: "2px solid #fff" }} /></button>
          )}
          {curNode && questOpen && (
            <div style={{ pointerEvents: "auto", width: "min(300px, 78vw)", border: "2px solid #fde68a", background: "linear-gradient(180deg,#fffbeb,#fef3c7)", borderRadius: 16, padding: "10px 12px", boxShadow: "0 6px 16px rgba(180,120,0,.25)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: 1, color: "#b45309" }}>🎯 CURRENT QUEST</div>
                <button onClick={() => setQuestOpen(false)} style={{ border: "none", background: "transparent", fontSize: 16, color: "#92400e", cursor: "pointer", padding: 0 }}>✕</button>
              </div>
              <div style={{ fontSize: 14, fontWeight: 900, color: "#1e293b", marginTop: 2 }}>{questMission(curNode).title}</div>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: "#64748b", marginTop: 2 }}>{curNode.name}</div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: "#92400e", marginTop: 2 }}>{questMission(curNode).detail}</div>
              <div style={{ height: 6, borderRadius: 3, background: "#fde68a", marginTop: 6, overflow: "hidden" }}><div style={{ width: `${Math.round(curNode.progress * 100)}%`, height: "100%", background: "linear-gradient(90deg,#fbbf24,#f59e0b)" }} /></div>
              {stageRes && <button onClick={() => { setStageOpen(true); setQuestOpen(false); }} style={{ width: "100%", marginTop: 8, border: "1.5px solid #fbbf24", background: "#fff", borderRadius: 10, padding: "6px 10px", fontSize: 12, fontWeight: 900, color: "#92400e", textAlign: "left", cursor: "pointer" }}>🏁 STAGE：{stageText(stageRes.current)}</button>}
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <button onClick={() => { goQuest(); setQuestOpen(false); }} style={{ flex: 1, border: "none", background: "linear-gradient(135deg,#f59e0b,#f97316)", color: "#fff", borderRadius: 10, padding: "8px 10px", fontWeight: 900, fontSize: 12, cursor: "pointer" }}>🎯 目的地を見る</button>
                <button onClick={() => { setSel(curNode); setQuestOpen(false); }} style={{ border: "1.5px solid #fbbf24", background: "#fff", color: "#92400e", borderRadius: 10, padding: "8px 10px", fontWeight: 900, fontSize: 12, cursor: "pointer" }}>詳細</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ position: "absolute", top: 12, left: 12, right: 12, display: "flex", gap: 8, alignItems: "flex-start", zIndex: 40, pointerEvents: "none" }}>
          <button onClick={() => router.back()} style={{ pointerEvents: "auto", border: "2px solid #fff", background: "linear-gradient(180deg,#fff,#eef6ff)", borderRadius: 999, padding: "9px 14px", fontWeight: 900, fontSize: 13, color: "#1e3a5f", cursor: "pointer", boxShadow: "0 4px 12px rgba(30,58,95,.18)" }}>← 戻る</button>
          <div style={{ background: "linear-gradient(180deg,#fff,#eef6ff)", border: "2px solid #fff", borderRadius: 999, padding: "9px 16px", fontWeight: 900, fontSize: 13, color: "#1e3a5f", boxShadow: "0 4px 12px rgba(30,58,95,.18)", whiteSpace: "nowrap" }}>🌱 SKILL WORLD <span style={{ color: "#8b5cf6", marginLeft: 6 }}>{total} / {res.nodes.length}</span></div>
          {!jr.loading && <button onClick={() => goJourney(true)} style={{ pointerEvents: "auto", border: "2px solid #16a34a", background: "linear-gradient(180deg,#fff,#dcfce7)", borderRadius: 999, padding: "9px 14px", fontWeight: 900, fontSize: 13, color: "#166534", cursor: "pointer", boxShadow: "0 4px 12px rgba(22,101,52,.2)", whiteSpace: "nowrap" }}>🗺️ 冒険マップ <span style={{ marginLeft: 4 }}>{jr.doneCount} / {jr.steps.length}</span></button>}
          {extras && <button onClick={() => { setNavArea(null); setCamCmd({ key: Date.now(), mode: "quest", target: CA_CENTER }); setSel(null); setSpotSel(null); setCaOpen(true); }} style={{ pointerEvents: "auto", border: "2px solid #7A5AD9", background: "linear-gradient(180deg,#fff,#efeaff)", borderRadius: 999, padding: "9px 14px", fontWeight: 900, fontSize: 13, color: "#4b32a8", cursor: "pointer", boxShadow: "0 4px 12px rgba(75,50,168,.2)", whiteSpace: "nowrap" }}>CAへの道 <span style={{ marginLeft: 4 }}>{CA_LEVELS.filter((l) => extras.ca[l.id] === "done").length} / 12</span></button>}
          <div style={{ flex: 1 }} />
          {stageRes && (
            <button onClick={() => setStageOpen(true)} style={{ pointerEvents: "auto", border: "2px solid #fbbf24", background: "linear-gradient(180deg,#fff,#fff7ed)", borderRadius: 16, padding: "7px 12px", textAlign: "left", cursor: "pointer", boxShadow: "0 4px 12px rgba(180,120,0,.2)", maxWidth: 240 }}>
              <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: 1, color: "#b45309" }}>🏁 STAGE {stageRes.stages.filter((x) => !x.track && x.cleared).length}/{stageRes.stages.filter((x) => !x.track).length}</div>
              <div style={{ fontSize: 12.5, fontWeight: 900, color: "#1e293b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{stageRes.current ? `${stageRes.current.icon} ${stageText(stageRes.current)}` : "👑 全STAGEクリア"}</div>
            </button>
          )}
          {curNode && (
            <button onClick={() => { goQuest(); setSel(curNode); }} style={{ pointerEvents: "auto", border: "2px solid #fde68a", background: "linear-gradient(180deg,#fffbeb,#fef3c7)", borderRadius: 16, padding: "7px 12px", textAlign: "left", cursor: "pointer", boxShadow: "0 4px 12px rgba(180,120,0,.2)", maxWidth: 300 }}>
              <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: 1, color: "#b45309" }}>🎯 CURRENT QUEST</div>
              <div style={{ fontSize: 12.5, fontWeight: 900, color: "#1e293b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{questMission(curNode).title}</div>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#92400e", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{curNode.name} ・ {questMission(curNode).detail}</div>
            </button>
          )}
        </div>
      )}

      {/* HUD 下：地域ナビ */}
      {isMobile ? (
        <>
        {skillNav && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: "calc(76px + env(safe-area-inset-bottom, 0px))", zIndex: 40, display: "flex", justifyContent: "center", padding: "0 8px", pointerEvents: "none" }}>
            <div style={{ pointerEvents: "auto", display: "flex", gap: 4, background: "rgba(255,255,255,.97)", border: "2px solid #fff", borderRadius: 18, padding: 5, boxShadow: "0 8px 22px rgba(30,58,95,.22)", width: "100%", maxWidth: 420 }}>
              {AREAS.map((a) => { const here = navArea === a.key; return (
                <button key={a.key} onClick={() => { goArea(a.key); setSkillNav(false); }} style={{ flex: 1, minWidth: 0, height: 40, borderRadius: 13, border: `2px solid ${AREA_COLOR[a.key]}`, background: here ? AREA_COLOR[a.key] : "#fff", color: here ? "#fff" : AREA_COLOR[a.key], fontSize: 10.5, fontWeight: 900, cursor: "pointer" }}>{a.emoji} {a.key === "comm" ? "COMM" : a.key === "think" ? "THINK" : a.key === "mgmt" ? "MGMT" : a.key === "ai" ? "AI" : "SALES"}</button>
              ); })}
            </div>
          </div>
        )}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 40, display: "flex", justifyContent: "center", padding: "0 8px calc(10px + env(safe-area-inset-bottom, 0px))", pointerEvents: "none" }}>
          <div style={{ pointerEvents: "auto", display: "flex", gap: 2, alignItems: "stretch", background: "linear-gradient(180deg,rgba(255,255,255,.96),rgba(239,246,255,.96))", border: "2px solid #fff", borderRadius: 22, padding: "5px 6px", boxShadow: "0 8px 22px rgba(30,58,95,.22)", width: "100%", maxWidth: 420 }}>
            {[{ key: "world", emoji: "🌍", label: "WORLD", col: "#6366f1" }, { key: "skill", emoji: "⚔️", label: "スキル", col: "#ef4444" }, ...EAST_NAV].map((b) => {
              const isSkill = b.key === "skill";
              const here = b.key === "world" ? navArea === "world" : isSkill ? skillNav || AREAS.some((a) => a.key === navArea) : navArea === b.key;
              return (
                <button key={b.key} onClick={() => { if (isSkill) { setSkillNav((v) => !v); return; } setSkillNav(false); if (b.key === "world") goWorld(); else goArea(b.key); }} style={{ flex: 1, minWidth: 0, height: 50, borderRadius: 16, border: "none", background: here ? b.col : "transparent", color: here ? "#fff" : b.col, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1, boxShadow: here ? `0 3px 10px ${b.col}66` : "none", transition: "background .15s" }}>
                  <span style={{ fontSize: 20, lineHeight: 1 }}>{b.emoji}</span>
                  <span style={{ fontSize: 9, fontWeight: 900, letterSpacing: .3, opacity: here ? 1 : .85 }}>{b.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        </>
      ) : (
        <div style={{ position: "absolute", bottom: 18, left: "50%", transform: "translateX(-50%)", display: "flex", gap: 6, alignItems: "center", zIndex: 40, background: "linear-gradient(180deg,rgba(255,255,255,.95),rgba(239,246,255,.95))", border: "2px solid #fff", borderRadius: 999, padding: "6px 8px", boxShadow: "0 8px 22px rgba(30,58,95,.22)", maxWidth: "96vw", overflowX: "auto" }}>
          {stageRes && <button onClick={() => setStageOpen(true)} style={{ border: "2px solid #fbbf24", background: "#fff", color: "#92400e", borderRadius: 999, padding: "6px 10px", fontWeight: 900, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>🏁 STAGE</button>}
          <button onClick={goWorld} style={{ border: "2px solid #c7d2fe", background: navArea === "world" ? "linear-gradient(135deg,#8b5cf6,#6366f1)" : "#fff", color: navArea === "world" ? "#fff" : "#6366f1", borderRadius: 999, padding: "6px 10px", fontWeight: 900, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>🌍 WORLD</button>
          <button onClick={curNode ? goQuest : jumpToAvatar} style={{ border: "none", background: curNode ? "linear-gradient(135deg,#f59e0b,#f97316)" : "linear-gradient(135deg,#8b5cf6,#6366f1)", color: "#fff", borderRadius: 999, padding: "9px 13px", fontWeight: 900, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap", boxShadow: curNode ? "0 3px 8px rgba(245,158,11,.4)" : "0 3px 8px rgba(99,102,241,.4)" }}>{curNode ? "🎯 次のクエストへ" : "📍 現在地"}</button>
          {AREAS.map((a) => {
            const here = (navArea ?? curArea) === a.key;
            return (
              <button key={a.key} onClick={() => goArea(a.key)} style={{ border: `2px solid ${AREA_COLOR[a.key]}`, background: here ? AREA_COLOR[a.key] : "#fff", color: here ? "#fff" : AREA_COLOR[a.key], borderRadius: 999, padding: here ? "9px 13px" : "6px 10px", fontWeight: 900, fontSize: here ? 13 : 12, cursor: "pointer", whiteSpace: "nowrap", transform: here ? "scale(1.06)" : "none", boxShadow: here ? `0 3px 10px ${AREA_COLOR[a.key]}66` : "none" }}>
                {a.emoji} {a.key === "comm" ? "COMM" : a.key === "think" ? "THINK" : a.key === "mgmt" ? "MGMT" : a.key === "ai" ? "AI" : "SALES"}
              </button>
            );
          })}
          {EAST_NAV.map((b) => { const here = navArea === b.key; return (
            <button key={b.key} onClick={() => goArea(b.key)} style={{ border: `2px solid ${b.col}`, background: here ? b.col : "#fff", color: here ? "#fff" : b.col, borderRadius: 999, padding: here ? "9px 13px" : "6px 10px", fontWeight: 900, fontSize: here ? 13 : 12, cursor: "pointer", whiteSpace: "nowrap" }}>{b.emoji} {b.label}</button>
          ); })}
        </div>
      )}

      {stageOpen && stageRes && <StagePanel key={stageFocus ?? "all"} focusPoint={stageFocus} res={stageRes} isMobile={isMobile} onClose={() => { setStageOpen(false); setStageFocus(null); }} onClaim={onStageClaim} />}
      {sel && <DetailPanel node={sel} jobs={res.jobs} isMobile={isMobile} onClose={() => setSel(null)} onRequestCheck={onRequestCheck} onClaim={onClaim} focusState={focusState} nextNode={nextNode} prevNode={prevNode} recos={recos} onChallenge={async (n) => { await onChallenge(n); setSel(null); }} onPromote={async (n) => { await onPromote(n); setSel(null); }} onRemoveFocus={async (n) => { await onRemoveFocus(n); setSel(null); }} />}

      {spotSel && extras && (() => { const d = EXTRA_DEFS.find((x) => x.id === spotSel); return d ? <SpotPanel def={d} st={extras.spots[d.id]} onClose={() => setSpotSel(null)} onGo={(h) => router.push(h)} /> : null; })()}
      {lifeSel && <LifePanel cat={lifeSel} st={mapEx?.life[lifeSel]} onClose={() => setLifeSel(null)} onGo={(h) => router.push(h)} />}
      {lifeAll && <LifeOverview life={mapEx?.life} onPick={(k) => { setLifeAll(false); setLifeSel(k); }} onClose={() => setLifeAll(false)} />}
      {acOpen && <AcademyPanel courses={mapEx?.academy ?? []} ok={mapEx?.academyOk ?? false} onClose={() => setAcOpen(false)} onGo={(h) => router.push(h)} />}
      {caOpen && extras && <CaPanel ca={extras.ca} comment={extras.caComment} onClose={() => setCaOpen(false)} onClaim={async (id, text, url) => {
        if (!uid) return "ログインし直してください。";
        // 入口（内定）→ Lv.01 → … の順にだけ申告できる
        const order = [CA_GATE.id, ...CA_LEVELS.map((l) => l.id)]; const i = order.indexOf(id);
        if (i < 0 || order.slice(0, i).some((x) => extras.ca[x] !== "done") || extras.ca[id] !== "todo") return "この段階はまだ申告できません。";
        const { error } = await supabase.from("stage_claims").insert({ user_id: uid, stage_id: id, description: text.trim(), url: url.trim() || null });
        if (error) return "申告を送れませんでした。時間をおいてもう一度お試しください。";
        setExtras(await loadExtras(supabase, uid));
        return null;
      }} />}
      {/* 冒険マップのSTEP詳細（申請カード） */}
      {jrSel !== null && (() => {
        const idx = jr.steps.findIndex((s) => s.no === jrSel); const step = jr.steps[idx]; if (!step) return null;
        const prev = jr.steps[idx - 1], next = jr.steps[idx + 1];
        const move = (no: number) => { setJrSel(no); const p = JOURNEY_POS[no]; if (p) setFocusTo({ key: Date.now(), target: p }); };
        const navBtn: React.CSSProperties = { flex: 1, border: "1px solid #e2e8f0", background: "#fff", color: "#64748b", borderRadius: 12, padding: "10px 8px", fontWeight: 800, fontSize: 12.5, cursor: "pointer", minHeight: 44 };
        // スキルの詳細パネル（DetailPanel）と同じ見た目・同じ位置に出す
        const wrap: React.CSSProperties = isMobile
          ? { position: "fixed", left: 0, right: 0, bottom: 0, maxHeight: "72vh", borderRadius: "24px 24px 0 0", zIndex: 60 }
          : { position: "fixed", top: 16, right: 16, bottom: 16, width: 380, borderRadius: 24, zIndex: 60 };
        return (
          <div style={{ ...wrap, background: "linear-gradient(180deg,#ffffff,#f0f9ff)", boxShadow: "0 16px 50px rgba(30,41,59,.25)", border: "2px solid #fff", overflowY: "auto", padding: isMobile ? "20px 20px calc(20px + env(safe-area-inset-bottom, 0px))" : 20, color: "#1e293b", fontFamily: '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif', animation: isMobile ? "swSlideUp .3s ease-out" : "swSlideIn .3s ease-out" }}>
            <button onClick={() => setJrSel(null)} aria-label="閉じる" style={{ position: "absolute", top: 12, right: 14, border: "none", background: "#e2e8f0", width: 30, height: 30, borderRadius: 15, fontWeight: 900, cursor: "pointer", color: "#475569", zIndex: 2 }}>×</button>
            <StepCard key={step.no} step={step} state={jr.stateOf(step.no)} onCta={(path) => router.push(path)} sub={jr.subOf(step.no)} userId={jr.userId} onSaved={(st) => jr.saveSub(step.no, st)} note={jr.subOf(0)} onNoteSaved={(st) => jr.saveSub(0, st)} stepContents={jr.stepContents} doneContentIds={jr.doneContentIds} onOpenContent={(id) => router.push("/learn?open=" + id)} passedTests={jr.passedTests} onGoTest={(p) => router.push(p)} b1ok={jr.b1ok} />
            <div style={{ display: "flex", gap: 6, marginTop: 14 }}>
              <button disabled={!prev} onClick={() => prev && move(prev.no)} style={{ ...navBtn, opacity: prev ? 1 : 0.4, cursor: prev ? "pointer" : "default" }}>← 前のSTEP</button>
              <button disabled={!next} onClick={() => next && move(next.no)} style={{ ...navBtn, opacity: next ? 1 : 0.4, cursor: next ? "pointer" : "default" }}>次のSTEP →</button>
            </div>
            <div style={{ marginTop: 12, fontSize: 12, color: "#475569", textAlign: "center" }}>冒険マップ {jr.doneCount} / {jr.steps.length} クリア（{jr.pct}%）</div>
            <style>{`@keyframes swSlideIn{from{transform:translateX(40px);opacity:0}to{transform:none;opacity:1}}@keyframes swSlideUp{from{transform:translateY(60px);opacity:0}to{transform:none;opacity:1}}`}</style>
          </div>
        );
      })()}

      {/* SKILL UNLOCKED 演出 */}
      {celebrate.length > 0 && (
        <div onClick={closeCelebration} style={{ position: "fixed", inset: 0, background: "rgba(255,255,255,.72)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, cursor: "pointer" }}>
          <div style={{ textAlign: "center", background: "linear-gradient(135deg,#fffbeb,#fef3c7)", borderRadius: 28, padding: "32px 44px", boxShadow: "0 20px 60px rgba(200,150,0,.35)", animation: "swPop .5s ease-out" }}>
            <div style={{ fontSize: 13, letterSpacing: 4, color: celebrate[0].key ? "#b45309" : "#7c3aed", fontWeight: 900 }}>{celebrate[0].sub === "TITLE UNLOCKED" ? "🏆" : "✨"} {celebrate[0].sub} {celebrate[0].sub === "TITLE UNLOCKED" ? "🏆" : "✨"}</div>
            <div style={{ fontSize: celebrate[0].key ? 96 : 76, margin: "8px 0", filter: "drop-shadow(0 0 24px #fbbf24)" }}>{celebrate[0].icon}</div>
            <div style={{ fontSize: celebrate[0].key ? 30 : 24, fontWeight: 900, color: "#1e293b" }}>《{celebrate[0].title}》</div>
            {celebrate[0].sub === "TITLE UNLOCKED" && <div style={{ fontSize: 13, color: "#92400e", marginTop: 4 }}>称号を獲得しました</div>}
            {celebrate[0].sub === "STAGE CLEAR" && <div style={{ fontSize: 13, color: "#92400e", marginTop: 4 }}>次のステージへ進みました</div>}
            <div style={{ fontSize: 11, color: "#92400e", marginTop: 16 }}>タップして進む{celebrate.length > 1 ? `（あと${celebrate.length - 1}）` : ""}</div>
          </div>
          <style>{`@keyframes swPop{0%{transform:scale(.5);opacity:0}70%{transform:scale(1.08)}100%{transform:scale(1);opacity:1}}`}</style>
        </div>
      )}

      {/* 次の冒険 */}
      {chooser && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(30,41,59,.35)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 90 }} onClick={() => setChooser(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 480, background: "linear-gradient(180deg,#fff,#f0f9ff)", borderRadius: "24px 24px 0 0", padding: "20px 18px 28px", boxShadow: "0 -10px 40px rgba(0,0,0,.2)" }}>
            <div style={{ fontWeight: 900, fontSize: 17, color: "#1e293b", marginBottom: 4 }}>🧭 次はどこへ向かう？</div>
            <div style={{ fontSize: 12, color: "#64748b", marginBottom: 12 }}>次のCURRENT QUESTを選ぼう</div>
            {chooser.map((c) => (
              <div key={c.node.id} style={{ display: "flex", alignItems: "center", gap: 10, background: "#fff", border: `2px solid ${AREA_COLOR[c.node.category]}44`, borderRadius: 14, padding: "10px 12px", marginBottom: 8 }}>
                <div style={{ fontSize: 28 }}>{c.node.icon}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 900, fontSize: 14, color: "#1e293b" }}>{c.node.name}</div>
                  <div style={{ fontSize: 11, color: AREA_COLOR[c.node.category], fontWeight: 800 }}>{c.reason} ・ {Math.round(c.node.progress * 100)}%</div>
                </div>
                <button onClick={() => chooseNext(c.node)} style={{ border: "none", background: "linear-gradient(135deg,#fbbf24,#f59e0b)", color: "#fff", borderRadius: 10, padding: "8px 10px", fontWeight: 900, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>向かう</button>
              </div>
            ))}
            <button onClick={() => setChooser(null)} style={{ width: "100%", marginTop: 4, padding: 10, borderRadius: 12, border: "1px solid #e2e8f0", background: "#fff", color: "#64748b", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>あとで決める</button>
          </div>
        </div>
      )}
    </div>
  );
}
