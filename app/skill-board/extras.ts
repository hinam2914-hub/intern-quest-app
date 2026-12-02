// SKILL WORLD に足す「やることのマス」と「CAへの道」。
// ・学習コース／チャレンジ：すでにある記録（視聴の承認・チャレンジの承認）を読むだけで、何も書き換えない
// ・練習（ロープレ・録音FB）：記録の仕組みがまだ無いので「準備中」。達成扱いにはしない
// ・CAへの道：本人が申告 → 管理画面の「スキル・STAGE認定」で承認（STAGE申告と同じ仕組みを使う）
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pt } from "./world";

export type ExtraKind = "course" | "challenge" | "practice";
export type ExtraDef = { id: string; kind: ExtraKind; title: string; note: string; course?: string; challenge?: string; x: number; y: number };
export type ExtraState = { state: "done" | "doing" | "todo" | "soon"; done?: number; total?: number; href?: string };

/** 広場の絵（1536×1024）を置く位置と大きさ。SALES の東に広げた土地 */
export const PLAZA_BOX = { x: 2090, y: 385, w: 780 };
const PS = PLAZA_BOX.w / 1536;
const pp = (x: number, y: number): Pt => ({ x: Math.round(PLAZA_BOX.x + x * PS), y: Math.round(PLAZA_BOX.y + y * PS) });
/** 絵の石の土台（上の段＝学び、まん中と下の段＝挑戦）。左から8個ずつ */
const PADS: Pt[][] = [
    [[215, 270], [375, 270], [535, 262], [690, 262], [850, 248], [1010, 235], [1165, 225], [1325, 250]],
    [[228, 505], [407, 512], [563, 505], [713, 500], [870, 497], [1028, 490], [1186, 478], [1343, 452]],
    [[187, 678], [366, 675], [540, 672], [708, 675], [867, 668], [1030, 662], [1193, 665], [1350, 668]],
].map((r) => r.map(([x, y]) => pp(x, y)));
const course = (i: number, code: string, title: string, note: string): ExtraDef => ({ id: "x_course_" + code, kind: "course", title, note, course: code, ...PADS[0][i] });
const chal = (r: number, i: number, title: string, note: string): ExtraDef => ({ id: "x_ch_" + r + "_" + i, kind: "challenge", title, challenge: title, note, ...PADS[r + 1][i] });

export const EXTRA_DEFS: ExtraDef[] = [
    course(0, "s1", "はじめの必修", "仕事への向き合い方の土台"),
    course(1, "s2", "社会人の当たり前", "挨拶・言葉遣い・敬語・報連相"),
    course(2, "s3", "社会人基礎", "人間関係・議事録・資料"),
    course(3, "s4", "営業の基本", "基本・実践・心構え"),
    course(4, "s5", "思考法・仕事術", "時間・目的と手段・PDCA・言語化"),
    course(5, "s6", "マインド", "姿勢・量と努力・立て直し方"),
    course(6, "a", "AI・スキル", "AIを仕事で使う入口"),
    course(7, "b", "就活・キャリア", "就活市場・軸・自己分析・ES"),
    chal(0, 0, "今の悩みを言語化する", "頭の中を言葉にする"),
    chal(0, 1, "自分の強みを10個書く", "自分を知る"),
    chal(0, 2, "上司と1対1でご飯行く", "現実で話す"),
    chal(0, 3, "初対面とご飯行く", "現実で話す"),
    chal(0, 4, "収支を記録する", "お金の基本"),
    chal(0, 5, "未来の理想年収を書き出す", "お金の基本"),
    chal(0, 6, "1年後の理想の自分を書く", "先を決める"),
    chal(0, 7, "将来やりたいことを10個書く", "先を決める"),
    { id: "x_pr_roleplay", kind: "practice", title: "ロープレ", note: "相手を決めてロープレをする", ...PADS[2][0] },
    { id: "x_pr_recfb", kind: "practice", title: "録音FB", note: "録音を聞いてもらい、FBをもらう", ...PADS[2][1] },
    chal(1, 2, "20年後の理想の自分を書く", "長い目で考える"),
    chal(1, 3, "自分の美学を言語化する", "自分の軸"),
    chal(1, 4, "依頼される人間になる", "信頼の証"),
    chal(1, 5, "AI授業 Lv.1 受講", "AIの道"),
    chal(1, 6, "AI授業 Lv.2 講師", "教える側に回る"),
    chal(1, 7, "兼務する", "役割を広げる"),
];
export const PLAZA_SIGN: Pt = pp(768, 30);

// ── CAへの道（島の東側に広げた土地。絵は 1024×1536）──
export const CA_LAND = { x: 2850, y: 300, w: 635 };
const CS = CA_LAND.w / 1024;
const caPt = (x: number, y: number): Pt => ({ x: Math.round(CA_LAND.x + x * CS), y: Math.round(CA_LAND.y + y * CS) });
/** 絵の丸い広場（入口の次から、塔の手前まで12か所） */
const CA_SPOTS: [number, number][] = [[190, 1190], [430, 1080], [810, 1030], [670, 920], [240, 865], [450, 755], [830, 715], [670, 610], [255, 555], [450, 470], [695, 355], [430, 245]];
export const CA_GATE_POS: Pt = caPt(190, 1410);
export const CA_TOWER: Pt = caPt(790, 125);
export const CA_CENTER: Pt = caPt(512, 800);
export const CA_SIGN: Pt = caPt(560, 1400);
/** 入口の条件：内定が出たら申告（承認されると Lv.01 に進める） */
export const CA_GATE = { id: "ca_gate_naitei", title: "内定が出た", note: "内定が出たら申告してください。承認されると、CAへの道に入れます。" };

export type CaLevel = { id: string; lv: number; title: string; train: string; goal: string; pos: Pt };
const lv = (n: number, title: string, train: string, goal: string): CaLevel => ({ id: "ca_lv" + String(n).padStart(2, "0"), lv: n, title, train, goal, pos: caPt(CA_SPOTS[n - 1][0], CA_SPOTS[n - 1][1]) });
/** 「CA業務・育成スキーム」のアドバイザースキル12段階（訓練と到達基準はスキームの文言） */
export const CA_LEVELS: CaLevel[] = [
    lv(1, "自己紹介", "自己紹介スクリプト作成、ロープレ", "経歴・実績・CAをやる理由を伝えられる"),
    lv(2, "サービス説明", "サービス説明スクリプト作成、想定質問への回答", "自社を利用するメリットを説明できる"),
    lv(3, "初回面談", "初回面談ロープレ、ヒアリングシート作成", "必要な情報を漏れなく回収できる"),
    lv(4, "学生理解", "深掘り質問の練習、学生ケースの分析", "顕在ニーズから潜在ニーズを深掘りできる"),
    lv(5, "軸作り", "学生ごとの就活軸作成、軸決め面談ロープレ", "学生の将来像と企業選びの軸を言語化できる"),
    lv(6, "業界理解", "業界研究、業界比較プレゼン、知識テスト", "主要業界の構造・特徴・職種を説明できる"),
    lv(7, "企業理解", "企業研究、企業比較、企業説明ロープレ", "主力求人10社を比較して説明できる"),
    lv(8, "マッチング", "学生ケースごとに企業を3〜5社選定し、理由を説明する", "学生に合う企業を理由付きで選定できる"),
    lv(9, "求人提案", "求人提案ロープレ、企業別提案スクリプト作成", "学生の納得を得て応募につなげられる"),
    lv(10, "選考対策", "ES添削、模擬面接、企業別想定質問の作成", "ガクチカ・志望動機・面接を改善できる"),
    lv(11, "学生管理", "学生管理シートの運用、学生ごとの支援戦略作成", "複数学生の選考進捗を管理できる"),
    lv(12, "意思決定支援", "内定比較シート作成、意思決定支援ロープレ", "内定比較から本人が納得した承諾まで支援できる"),
];
export const CA_NAME: Record<string, string> = { [CA_GATE.id]: "CAへの道：内定が出た", ...Object.fromEntries(CA_LEVELS.map((l) => [l.id, `CA Lv.${String(l.lv).padStart(2, "0")} ${l.title}`])) };
export type CaStatus = "done" | "pending" | "todo";

export type ExtrasResult = { spots: Record<string, ExtraState>; ca: Record<string, CaStatus>; caComment: Record<string, string> };

/** いまの記録から、マスとCAの状態を読む（読み取りのみ） */
export async function loadExtras(sb: SupabaseClient, uid: string): Promise<ExtrasResult> {
    const caIds = [CA_GATE.id, ...CA_LEVELS.map((l) => l.id)];
    const [cs, cc, chs, sub, claims, cleared] = await Promise.all([
        sb.from("contents").select("id, course_code, course_no").eq("is_active", true),
        sb.from("content_completions").select("content_id, status").eq("user_id", uid),
        sb.from("challenges").select("id, title"),
        sb.from("challenge_submissions").select("challenge_id, status").eq("user_id", uid),
        sb.from("stage_claims").select("stage_id, status, comment, created_at").eq("user_id", uid).in("stage_id", caIds).order("created_at", { ascending: true }),
        sb.from("user_stages").select("stage_id").eq("user_id", uid).in("stage_id", caIds),
    ]);
    const approved = new Set((cc.data ?? []).filter((r: any) => r.status === "approved").map((r: any) => r.content_id));
    const waiting = new Set((cc.data ?? []).filter((r: any) => r.status === "pending").map((r: any) => r.content_id));
    const chId: Record<string, string> = {}; (chs.data ?? []).forEach((c: any) => { chId[c.title] = c.id; });
    const chSt: Record<string, string> = {}; (sub.data ?? []).forEach((s: any) => { if (s.status === "approved" || !chSt[s.challenge_id]) chSt[s.challenge_id] = s.status; });
    const spots: Record<string, ExtraState> = {};
    EXTRA_DEFS.forEach((d) => {
        if (d.kind === "course") {
            if (cs.error || cc.error) { spots[d.id] = { state: "soon" }; return; }
            const list = (cs.data ?? []).filter((r: any) => r.course_code === d.course).sort((a: any, b: any) => (a.course_no ?? 999) - (b.course_no ?? 999));
            if (list.length === 0) { spots[d.id] = { state: "soon" }; return; }
            const n = list.filter((r: any) => approved.has(r.id)).length;
            const next = list.find((r: any) => !approved.has(r.id) && !waiting.has(r.id)) ?? list.find((r: any) => !approved.has(r.id));
            spots[d.id] = { state: n === list.length ? "done" : n > 0 || list.some((r: any) => waiting.has(r.id)) ? "doing" : "todo", done: n, total: list.length, href: next ? `/learn?open=${next.id}` : "/learn" };
        } else if (d.kind === "challenge") {
            const id = d.challenge ? chId[d.challenge] : undefined;
            spots[d.id] = !id ? { state: "soon" } : { state: chSt[id] === "approved" ? "done" : chSt[id] === "pending" ? "doing" : "todo", href: "/challenge" };
        } else spots[d.id] = { state: "soon" };
    });
    const ca: Record<string, CaStatus> = {}; const caComment: Record<string, string> = {};
    caIds.forEach((id) => { ca[id] = "todo"; });
    // 古い順に見て、最後の申告の状態を採用する（承認ずみは覆らない）
    (claims.data ?? []).forEach((r: any) => {
        if (ca[r.stage_id] === "done") return;
        if (r.status === "approved") { ca[r.stage_id] = "done"; delete caComment[r.stage_id]; }
        else if (r.status === "pending") { ca[r.stage_id] = "pending"; delete caComment[r.stage_id]; }
        else { ca[r.stage_id] = "todo"; if (r.comment) caComment[r.stage_id] = r.comment; }
    });
    (cleared.data ?? []).forEach((r: any) => { ca[r.stage_id] = "done"; });
    return { spots, ca, caComment };
}

// ---------- 広げた土地の飾り（絵はすべてChatGPT製。ここでは置く場所と大きさだけを決める） ----------
/** つなぎの道：SALESの東の端から、広場の前を通って、CAへの道の入口まで。絵は左右を反転して置く */
export const LINK_PATH = { x: 2000, y: 975, w: 910, flip: true };
/** 草原の飾り。x,y は絵の左上、w は横幅 */
export const DECOS: { f: string; x: number; y: number; w: number }[] = [
  { f: "deco_windmill", x: 2165, y: 258, w: 130 },
  { f: "deco_gazebo", x: 2630, y: 258, w: 128 },
  { f: "deco_grove", x: 2775, y: 300, w: 112 },
  { f: "deco_pond", x: 2075, y: 872, w: 165 },
  { f: "deco_fountain", x: 2420, y: 880, w: 135 },
  { f: "deco_flowerbed", x: 2690, y: 905, w: 135 },
];
