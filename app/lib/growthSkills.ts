// 思考力・計画力トレーニング（試験導入の2スキル）。
// ・学ぶ（教材）→ 現実で試す（トレーニングの画面で登録。日報の「明日の実験」でスキルを選んでもよい）→ 振り返る → 管理者が認定、の流れ。
// ・判定とポイントはサーバー側の関数（growth_claim / growth_decide）が行う。ここは表示用の定義と、読み取りだけ。
// ・教材のリンクは growth_training_20261204.sql の growth__links と同じ一覧。変えるときは両方そろえる。
import type { SupabaseClient } from "@supabase/supabase-js";

export type GrowthSkill = { key: string; area: "思考力" | "計画力"; name: string; what: string; tryHow: string; examples: string[]; reflectHint: string; links: string[] };

export const GROWTH_SKILLS: GrowthSkill[] = [
    {
        key: "fact_feeling", area: "思考力", name: "事実と感情を分ける",
        what: "起きたこと（事実）と、自分がどう受け取ったか（解釈・気持ち）を分けて考える力。",
        tryHow: "日報や報告で、「事実」と「自分の解釈」を分けて書いてみる。",
        examples: ["今日のアポ結果を、数字と相手の言葉だけで書く。そのあとに自分の解釈を書く", "「うまくいかなかった」と感じた場面を1つ選び、実際に起きたことを3つ書き出す", "上司への報告を「事実 → 解釈 → 次にやること」の順で送る"],
        reflectHint: "事実として書けたことは何か。解釈が混ざっていた所はどこか。",
        links: ["https://dev.classmethod.jp/articles/facts-and-interpretations/", "https://dime.jp/genre/1505141/"],
    },
    {
        key: "backward_plan", area: "計画力", name: "期限から逆算する",
        what: "締切を先に決めて、そこから「いつまでに何をやるか」を逆向きに決める力。",
        tryHow: "締切のある仕事を1つ選び、締切から逆算して途中の予定を決め、そのとおりに動く。",
        examples: ["月末の業務報告書を、締切の3日前に下書き・前日に見直し、と決めてカレンダーに入れる", "来週の商談に向けて、準備を「いつ・何を」まで分けて予定に入れる", "25日の目標設定に向けて、数字の確認をいつやるか決めておく"],
        reflectHint: "決めた予定どおりに進んだか。ずれた所と、その理由は何か。",
        links: ["https://www.kaonavi.jp/dictionary/mokuhyo_gyakusan/", "https://www.lifehacker.jp/article/2206-backwards-planning/"],
    },
];
/** 育成ロードマップ（設計書の7章・14スキル）。公開中は GROWTH_SKILLS にある2つだけ。ほかは名前だけ見せて「準備中」にする */
export const GROWTH_ROADMAP: { no: number; title: string; think: string; plan: string }[] = [
    { no: 1, title: "自己管理", think: "事実と感情を分ける", plan: "予定を管理する" },
    { no: 2, title: "仕事の基本", think: "結論から伝える", plan: "期限から逆算する" },
    { no: 3, title: "目標達成", think: "数字で状況を把握する", plan: "目標を行動に分解する" },
    { no: 4, title: "自立", think: "原因を深掘りする", plan: "優先順位を決める" },
    { no: 5, title: "成果の向上", think: "仮説を立てて検証する", plan: "事前に準備する" },
    { no: 6, title: "責任", think: "根拠を持って判断する", plan: "進捗を管理する" },
    { no: 7, title: "自律", think: "指摘を改善につなげる", plan: "約束を守り、完遂する" },
];
export const GROWTH_NAME: Record<string, string> = Object.fromEntries(GROWTH_SKILLS.map((s) => [s.key, s.name]));
export const TRY_NEED = 3;

/** src＝どこで登録したか（report：日報の「明日の実験」／training：トレーニングの画面）。canFinish＝結果を書ける（登録の次の日以降） */
export type GrowthTry = { id: string; plan: string; target_date: string | null; result: string | null; reflection: string | null; reviewed: boolean; src: "report" | "training"; canFinish?: boolean };
export type GrowthState = {
    learnDone: number; learnTotal: number; learnHref: string | null;
    tries: GrowthTry[]; counted: number;           // counted＝結果と振り返りまで書いた回数
    claim: "none" | "pending" | "approved" | "rejected"; comment: string | null;
    rank: 0 | 1 | 2;                               // 0 未習得／1 理解者（教材を見た）／2 実践者（認定ずみ）
};
export type GrowthResult = { ready: boolean; triesReady: boolean; by: Record<string, GrowthState> };
const jstDay = (d: Date | string) => new Date(new Date(d).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

/** いまの記録から、スキルごとの進み具合を読む（読み取りのみ）。SQLがまだなら ready=false */
export async function loadGrowth(sb: SupabaseClient, uid: string): Promise<GrowthResult> {
    const allLinks = GROWTH_SKILLS.flatMap((s) => s.links);
    const [cs, cc, ex, cl, tr] = await Promise.all([
        sb.from("contents").select("id, body, is_active").in("body", allLinks),
        sb.from("content_completions").select("content_id, status").eq("user_id", uid),
        sb.from("experiments").select("id, plan, target_date, result, reflection, reviewed_at, skill_key").eq("user_id", uid).not("skill_key", "is", null).order("target_date", { ascending: false }),
        sb.from("growth_rank_claims").select("skill_key, status, comment").eq("user_id", uid).eq("rank", 2),
        sb.from("growth_tries").select("id, skill_key, plan, created_at, result, reflection, done_at").eq("user_id", uid).order("created_at", { ascending: false }),
    ]);
    const today = jstDay(new Date());
    const ready = !ex.error && !cl.error;
    const approved = new Set((cc.data ?? []).filter((r: any) => r.status === "approved").map((r: any) => r.content_id));
    const waiting = new Set((cc.data ?? []).filter((r: any) => r.status === "pending").map((r: any) => r.content_id));
    const by: Record<string, GrowthState> = {};
    GROWTH_SKILLS.forEach((s) => {
        const list = (cs.data ?? []).filter((c: any) => c.is_active !== false && s.links.includes(c.body));
        const done = list.filter((c: any) => approved.has(c.id)).length;
        const next = list.find((c: any) => !approved.has(c.id) && !waiting.has(c.id)) ?? list.find((c: any) => !approved.has(c.id));
        const tries: GrowthTry[] = [
            ...(tr.data ?? []).filter((e: any) => e.skill_key === s.key).map((e: any): GrowthTry => ({ id: e.id, plan: e.plan, target_date: jstDay(e.created_at), result: e.result, reflection: e.reflection, reviewed: !!e.done_at, src: "training", canFinish: !e.done_at && jstDay(e.created_at) < today })),
            ...(ex.data ?? []).filter((e: any) => e.skill_key === s.key).map((e: any): GrowthTry => ({ id: e.id, plan: e.plan, target_date: e.target_date, result: e.result, reflection: e.reflection, reviewed: !!e.reviewed_at, src: "report" })),
        ].sort((a, b) => (b.target_date ?? "").localeCompare(a.target_date ?? ""));
        const counted = tries.filter((t) => t.reviewed && t.result && (t.reflection ?? "").trim().length > 0).length;
        const c = (cl.data ?? []).find((r: any) => r.skill_key === s.key) as any;
        const claim = (c?.status ?? "none") as GrowthState["claim"];
        const learned = list.length > 0 && done === list.length;
        by[s.key] = { learnDone: done, learnTotal: list.length, learnHref: next ? `/learn?open=${next.id}` : null, tries, counted, claim, comment: c?.comment ?? null, rank: claim === "approved" ? 2 : learned ? 1 : 0 };
    });
    return { ready, triesReady: !tr.error, by };
}
