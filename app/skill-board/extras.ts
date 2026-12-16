// SKILL WORLD に足す「やることのマス」と「CAへの道」。
// ・学習コース／チャレンジ：すでにある記録（視聴の承認・チャレンジの承認）を読むだけで、何も書き換えない
// ・練習（ロープレ・録音FB）：記録の仕組みがまだ無いので「準備中」。達成扱いにはしない
// ・CAへの道：本人が申告 → 管理画面の「スキル・STAGE認定」で承認（STAGE申告と同じ仕組みを使う）
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pt } from "./world";

export type ExtraKind = "course" | "challenge" | "practice";
export type ExtraDef = { id: string; kind: ExtraKind; title: string; note: string; course?: string; challenge?: string; link?: "test" | "es"; x: number; y: number };
export type ExtraState = { state: "done" | "doing" | "todo" | "soon"; done?: number; total?: number; href?: string };

/** 広場の絵（1536×1024）を置く位置と大きさ。SALES の東に広げた土地 */
export const PLAZA_BOX = { x: 2090, y: 385, w: 780 };
const PS = PLAZA_BOX.w / 1536;
const pp = (x: number, y: number): Pt => ({ x: Math.round(PLAZA_BOX.x + x * PS), y: Math.round(PLAZA_BOX.y + y * PS) });
/** 絵の石の土台（上の段＝学習コース、まん中と下の段＝学んだことの実践）。左から8個ずつ */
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
    { id: "x_course_c", kind: "course", title: "教養・その他", note: "仕事観・お金・人物・名言集", course: "c", ...PADS[1][2] },
    { id: "x_course_d", kind: "course", title: "実務スキル", note: "チャット・メール・報告書・議事録・コンプライアンス", course: "d", ...PADS[1][3] },
    chal(0, 4, "収支を記録する", "お金の基本"),
    chal(0, 5, "未来の理想年収を書き出す", "お金の基本"),
    chal(0, 6, "1年後の理想の自分を書く", "先を決める"),
    chal(0, 7, "将来やりたいことを10個書く", "先を決める"),
    { id: "x_pr_roleplay", kind: "practice", title: "ロープレ", note: "相手を決めてロープレをする", ...PADS[2][0] },
    { id: "x_pr_recfb", kind: "practice", title: "録音FB", note: "録音を聞いてもらい、FBをもらう", ...PADS[2][1] },
    chal(1, 2, "20年後の理想の自分を書く", "長い目で考える"),
    chal(1, 3, "自分の美学を言語化する", "自分の軸"),
    { id: "x_test", kind: "practice", link: "test", title: "テスト", note: "試練の間でテストを受けて、合格する", ...PADS[2][4] },
    chal(1, 5, "AI授業 Lv.1 受講", "AIの道"),
    chal(1, 6, "AI授業 Lv.2 講師", "教える側に回る"),
    { id: "x_es", kind: "practice", link: "es", title: "総合ES", note: "自分の経験・軸・将来像を言葉にして完成させる", ...PADS[2][7] },
];
export const PLAZA_SIGN: Pt = pp(430, 28);   // アカデミーからの道が広場の上のまん中に入るので、看板は左へ寄せる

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
    const [cs, cc, chs, sub, claims, cleared, tests, es] = await Promise.all([
        sb.from("contents").select("id, course_code, course_no").eq("is_active", true),
        sb.from("content_completions").select("content_id, status").eq("user_id", uid),
        sb.from("challenges").select("id, title"),
        sb.from("challenge_submissions").select("challenge_id, status").eq("user_id", uid),
        sb.from("stage_claims").select("stage_id, status, comment, created_at").eq("user_id", uid).in("stage_id", caIds).order("created_at", { ascending: true }),
        sb.from("user_stages").select("stage_id").eq("user_id", uid).in("stage_id", caIds),
        sb.from("test_attempts").select("test_key, passed").eq("user_id", uid).eq("passed", true),
        sb.from("user_es").select("first_completed_at").eq("user_id", uid).maybeSingle(),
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
        } else if (d.link === "test") {
            // テスト：合格した種類の数を出す（受験と採点は今までどおり試練の間で行う）
            if (tests.error) { spots[d.id] = { state: "soon" }; return; }
            const n = new Set((tests.data ?? []).map((t: any) => t.test_key)).size;
            spots[d.id] = { state: n > 0 ? "doing" : "todo", done: n, href: "/tests" };
        } else if (d.link === "es") {
            // 総合ES：はじめて完成させた記録があればクリア（記入と保存は今までどおりESのページで行う）
            if (es.error) { spots[d.id] = { state: "soon" }; return; }
            spots[d.id] = { state: (es.data as any)?.first_completed_at ? "done" : "todo", href: "/es" };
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
  { f: "deco_windmill", x: 1925, y: 1385, w: 120 },
  { f: "deco_gazebo", x: 2905, y: 1790, w: 112 },
  { f: "deco_grove", x: 1915, y: 1700, w: 104 },
  { f: "deco_pond", x: 2222, y: 900, w: 128 },
  { f: "deco_fountain", x: 2608, y: 884, w: 112 },
  { f: "deco_flowerbed", x: 2735, y: 918, w: 112 },
];

// ---------- 王立アカデミー（広場の北）と 未知への冒険（広場の南）。絵はすべてChatGPT製 ----------
/** 学院の土地の絵（1200×777）を置く位置 */
export const ACADEMY_LAND = { x: 2080, y: -128, w: 760 };
const AS = ACADEMY_LAND.w / 1200;
/** 学院の建物の入口あたり（押す場所・看板の位置） */
export const ACADEMY_DOOR: Pt = { x: Math.round(ACADEMY_LAND.x + 600 * AS), y: Math.round(ACADEMY_LAND.y + 300 * AS) };
export const ACADEMY_SIGN: Pt = { x: Math.round(ACADEMY_LAND.x + 600 * AS), y: Math.round(ACADEMY_LAND.y + 520 * AS) };

/** 未知への冒険の土地の絵（1400×913）を置く位置 */
export const LIFE_LAND = { x: 1960, y: 1385, w: 980 };
const LS = LIFE_LAND.w / 1400;
const lp = (x: number, y: number): Pt => ({ x: Math.round(LIFE_LAND.x + x * LS), y: Math.round(LIFE_LAND.y + y * LS) });
export const LIFE_COMPASS: Pt = lp(698, 342);
export const LIFE_SIGN: Pt = lp(698, 250);
export type LifeKey = "world" | "connect" | "culture" | "break" | "give";
/** 5つの施設。pos は絵の丸い空き地の中心、w は施設の絵の横幅 */
export const LIFE_FACS: { key: LifeKey; name: string; place: string; note: string; img: string; pos: Pt; w: number }[] = [
  { key: "culture", name: "教養を深める", place: "博物館", note: "本・映画・展示にふれて、知らない世界を知る", img: "fac_museum", pos: lp(330, 178), w: 234 },
  { key: "break", name: "自分の限界を広げる", place: "冒険者ギルド", note: "苦手なこと・はじめてのことに挑む", img: "fac_guild", pos: lp(1046, 178), w: 260 },
  { key: "connect", name: "人との出会い", place: "交流広場", note: "ふだん会わない人と話す", img: "fac_plaza", pos: lp(284, 466), w: 238 },
  { key: "give", name: "誰かのために行動する", place: "支援施設", note: "自分の力を、ほかの人のために使う", img: "fac_support", pos: lp(1116, 485), w: 252 },
  { key: "world", name: "世界を広げる", place: "港・気球乗り場", note: "行ったことのない場所へ行く", img: "fac_port", pos: lp(698, 612), w: 240 },
];
/** 太い南北の道（絵は 420×1098。上下の端がラッパ状に広がり、横の道と三叉路になる）。
 *  cx＝道の中心のx、y〜y+h＝見せる範囲。絵は長いので、keep で指定した側（top＝上の端／bottom＝下の端）を残して切り取って見せる */
export const WIDE_ROADS: { cx: number; y: number; h: number; w: number; keep: "top" | "bottom" }[] = [
  { cx: 2460, y: 340, h: 150, w: 172, keep: "bottom" },    // 王立アカデミー → 学びの広場
  { cx: 2150, y: 856, h: 296, w: 172, keep: "bottom" },    // 学びの広場 → メインストリート
  { cx: 2452, y: 1176, h: 240, w: 172, keep: "top" },      // メインストリート → 未知への冒険
  { cx: 2940, y: 1200, h: 245, w: 150, keep: "top" },      // CAへの道の入口 → 未知への冒険
];
/** 王立図書館（学びの広場の目印。押すと学習ページへ） */
export const LIBRARY = { x: 2352, y: 838, w: 236 };
/** 思考力・計画力トレーニングの訓練場（図書館の右どなり。絵は 1081×650。押すとトレーニングの画面へ） */
export const TRAINING_HALL = { x: 2632, y: 792, w: 168 };
/** トレーニングの丘（東南に広げた土地。絵は 1129×1018 に切り出したもの。段は下が第1章） */
export const TRAINING_LAND = { x: 3012, y: 1262, w: 505 };
const TS = TRAINING_LAND.w / 1129;
const tp = (x: number, y: number): Pt => ({ x: Math.round(TRAINING_LAND.x + (x - 193) * TS), y: Math.round(TRAINING_LAND.y + (y - 6) * TS) });
/** 丘のマス。[思考力（左・青い旗）, 計画力（右・金の旗）] を第1章から順に。
 *  絵の土台は6段（12個）しかないので、第7章の2つは、いちばん上の門の左右に置いている */
export const TRAINING_PADS: [Pt, Pt][] = [
    [tp(567, 775), tp(967, 772)], [tp(572, 640), tp(955, 638)], [tp(603, 535), tp(937, 533)],
    [tp(620, 430), tp(928, 428)], [tp(650, 335), tp(917, 333)], [tp(675, 240), tp(915, 238)],
    [tp(628, 150), tp(942, 150)],
];
export const TRAINING_SIGN: Pt = tp(250, 60);
/** MANAGEMENTの奥の岩山（絵は 1456×775。山頂の台地は絵の左から48%・上から10%のあたり） */
export const MGMT_MOUNTAIN = { x: 1500, y: 70, w: 720 };
/** 遠くの空に置く飾り（地図より奥。遊べる場所ではない） */
export const FAR_DECOS: { f: string; x: number; y: number; w: number; t: number }[] = [
  { f: "far_castle", x: 420, y: 1420, w: 300, t: 9 },
  { f: "far_island_1", x: 1180, y: 1760, w: 230, t: 7 },
  { f: "far_island_2", x: 60, y: 1180, w: 160, t: 8 },
  { f: "far_island_3", x: 3180, y: 1860, w: 100, t: 6 },
];

/** いまあるチャレンジを、5つの区画に振り分ける表（題名で照合する。チャレンジ自体は書き換えない）。
 *  ここに無いチャレンジは地図には出さない（今までどおりチャレンジの一覧から挑戦できる） */
export const LIFE_TITLES: Record<LifeKey, string[]> = {
  world: ["ドバイ旅行", "アイ・アム・ブリティッシュ", "私は道産子", "私はうみんちゅ", "浪速のトリックスター", "韓国旅行", "アメリカ", "築地で朝活する", "コワーキングスペースで作業"],
  connect: ["上司と1対1でご飯行く", "初対面とご飯行く", "お土産のセンスいいねって言われる"],
  culture: ["ブランド人になれ! 会社の奴隷解放宣言 (NewsPicks Book)", "ゼロ―――なにもない自分に小さなイチを足していく", "伝説の新人 20代でチャンスをつかみ突き抜ける人の10の違い", "起業のリアル", "多動力 (NewsPicks Book)", "死ぬこと以外かすり傷",
    "ワールドトリガー", "ドラゴン桜", "メジャー", "エンゼルバンク", "インベスターZ", "マイ・インターン", "イエスマン “YES”は人生のパスワード", "国宝", "会社は学校じゃねえ", "地獄に堕ちるわよ", "半沢直樹2", "半沢直樹", "魔法少女まどか☆マギカ", "美術館や展示に行く"],
  break: ["プライドを捨てる", "覚悟を決める", "逃げちゃダメだ", "親を説得する", "サウナ1人で行く", "朝活カフェ（8時前）", "スカッシュをデビューする", "万バズする", "起業", "賃貸を契約する", "家事をやり切る", "毎日の楽しみを作る", "バイトを辞めてドットだけで生計を立てる", "おしゃれに気を遣う", "自慢の部屋を作る"],
  give: ["依頼される人間になる", "お年玉をあげる"],
};
export type LifeItem = { title: string; points: number; state: "done" | "pending" | "todo" };
export type LifeState = { items: LifeItem[]; done: number };
export type AcademyCourse = { id: string; name: string; description: string | null; maxLevel: number; attendPoints: number; teachPoints: number; attended: number; taught: number; pending: number };
export type MapExtra = { life: Record<LifeKey, LifeState>; academy: AcademyCourse[]; academyOk: boolean };

/** 未知への冒険と王立アカデミーの状態を読む（読み取りのみ。読めない表があっても地図は止めない） */
export async function loadMapExtra(sb: SupabaseClient, uid: string): Promise<MapExtra> {
  const safe = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<{ rows: T[]; ok: boolean }> => { try { const r = await q; return { rows: r.data ?? [], ok: !r.error }; } catch { return { rows: [], ok: false }; } };
  const [chs, sub, cos, sts] = await Promise.all([
    safe<any>(sb.from("challenges").select("id, title, points, is_active")),
    safe<any>(sb.from("challenge_submissions").select("challenge_id, status").eq("user_id", uid)),
    safe<any>(sb.from("courses").select("*").order("sort_order")),
    safe<any>(sb.from("course_stamps").select("course_id, level, stamp_type, status").eq("user_id", uid)),
  ]);
  const st: Record<string, string> = {};
  sub.rows.forEach((s) => { if (s.status === "approved" || (st[s.challenge_id] !== "approved" && s.status === "pending") || !st[s.challenge_id]) st[s.challenge_id] = s.status; });
  const byTitle = new Map<string, any>(); chs.rows.forEach((c) => { if (c.is_active !== false) byTitle.set(c.title, c); });
  const life = {} as Record<LifeKey, LifeState>;
  (Object.keys(LIFE_TITLES) as LifeKey[]).forEach((k) => {
    const items: LifeItem[] = [];
    LIFE_TITLES[k].forEach((t) => { const c = byTitle.get(t); if (!c) return; const s = st[c.id]; items.push({ title: c.title, points: Number(c.points) || 0, state: s === "approved" ? "done" : s === "pending" ? "pending" : "todo" }); });
    life[k] = { items, done: items.filter((i) => i.state === "done").length };
  });
  const academy: AcademyCourse[] = cos.rows.filter((c) => c.is_active !== false).map((c) => {
    const mine = sts.rows.filter((s) => s.course_id === c.id);
    const lv = (type: string) => new Set(mine.filter((s) => s.status === "approved" && s.stamp_type === type).map((s) => s.level)).size;
    return { id: c.id, name: c.name, description: c.description ?? null, maxLevel: Number(c.max_level) || 1, attendPoints: Number(c.attend_points) || 0, teachPoints: Number(c.teach_points) || 0, attended: lv("受講"), taught: lv("講師"), pending: mine.filter((s) => s.status === "pending").length };
  });
  return { life, academy, academyOk: cos.ok };
}
