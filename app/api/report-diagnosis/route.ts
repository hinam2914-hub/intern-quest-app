// 今年の日報診断。本人の1年分の日報から、よく使った言葉を数え、AIにひとこととアドバイスを書いてもらう。
// ・言葉の回数はこちらで数える（AIには数えさせない）。AIに渡すのは、数えた結果と、月ごとの短い抜き書きだけ。
// ・読むのも保存するのも、本人のログイン情報で行う（ほかの人の日報は読めない）。ポイントは付けない。
// ・作った結果は report_diagnoses に保存し、7日以内は作り直さない（開くたびにAIを呼ばない）。
// ・AIには、性格の決めつけや点数づけをさせない。言葉の傾向という事実と、行動の提案だけを書かせる。
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { analyzeReports } from "../../lib/reportWords";

export const runtime = "nodejs";
export const maxDuration = 60;

const MIN_REPORTS = 10;
const KEEP_DAYS = 7;
async function callOpenAI(messages: { role: string; content: string }[]) {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("OPENAI_API_KEY is not set");
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", temperature: 0.5, response_format: { type: "json_object" }, messages }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status} ${(await res.text()).slice(0, 80)}`);
    const j = await res.json();
    return JSON.parse(j.choices[0].message.content);
}

const SYSTEM = `あなたは、インターン生が1年分の日報をふり返るのを手伝う相手です。渡されるのは「よく使った言葉の集計」と「月ごとの短い抜き書き」です。
ルール：
- 書いてよいのは、言葉の傾向という事実と、そこから言える行動の提案だけ
- 性格・能力・タイプの決めつけはしない（「あなたは○○な人」「○○タイプ」は禁止）。点数や順位もつけない
- 営業成績や数字を推測しない。集計と抜き書きに無いことを作らない
- 本人に話しかける、やわらかい「です・ます」。むずかしい言葉は使わない
- adviceは、明日からできる具体的な行動にする（「意識する」「がんばる」で終わらせない）
出力はJSONのみ：
{"summary":"この1年の日報の特徴（80字以内）","good":["続けるとよい書き方・取り組み（40字以内）","もう1つ（40字以内）"],"advice":["来年に向けた具体的な行動（60字以内）","もう1つ","もう1つ"],"question":"来年の自分への問い（50字以内・1つ）"}`;

export async function POST(req: Request) {
    try {
        const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
        const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { global: { headers: { Authorization: `Bearer ${token}` } } });
        const { data: { user }, error } = await sb.auth.getUser(token);
        if (error || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

        const year = new Date(Date.now() + 9 * 3600 * 1000).getUTCFullYear();
        const prev = await sb.from("report_diagnoses").select("result, updated_at").eq("user_id", user.id).eq("year", year).maybeSingle();
        if (prev.error) return NextResponse.json({ error: "not_ready" }, { status: 503 });
        // 7日以内に作った結果があれば、それを返す。ただしAIのひとことが作れていない結果は、作り直す
        if (prev.data && (prev.data.result as any)?.ai && Date.now() - new Date(prev.data.updated_at).getTime() < KEEP_DAYS * 86400000) return NextResponse.json({ result: prev.data.result, updated_at: prev.data.updated_at, cached: true });

        const from = new Date(Date.UTC(year, 0, 1) - 9 * 3600 * 1000).toISOString(), to = new Date(Date.UTC(year + 1, 0, 1) - 9 * 3600 * 1000).toISOString();
        const rows: { content: string; created_at: string }[] = [];
        for (let p = 0; p < 3; p++) {
            const r = await sb.from("submissions").select("content, created_at").eq("user_id", user.id).gte("created_at", from).lt("created_at", to).order("created_at", { ascending: true }).range(p * 1000, p * 1000 + 999);
            if (r.error) return NextResponse.json({ error: "read_failed", detail: String(r.error.message).slice(0, 120) }, { status: 500 });
            rows.push(...((r.data ?? []) as any[]).filter((x) => typeof x.content === "string" && x.content.trim()));
            if ((r.data ?? []).length < 1000) break;
        }
        if (rows.length < MIN_REPORTS) return NextResponse.json({ error: "few", count: rows.length, need: MIN_REPORTS });

        const { months, top, up, down, picks } = analyzeReports(rows);
        // AIのひとこと。AIが使えないときも、数えた結果（言葉・本数）は保存して見せる
        let ai: any = null; let aiError = "";
        try {
            ai = await callOpenAI([
            { role: "system", content: SYSTEM },
            { role: "user", content: `【日報の本数】${rows.length}本（${year}年）\n【よく使った言葉（出てきた日報の本数）】\n${top.map((t) => `${t.word}：${t.count}`).join("、")}\n【後半に増えた言葉】${up.map((x) => x.word).join("、") || "なし"}\n【後半に減った言葉】${down.map((x) => x.word).join("、") || "なし"}\n【月ごとの抜き書き】\n${picks.join("\n")}` },
            ]);
        } catch (e: any) { aiError = String(e?.message || e).slice(0, 160); }
        const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
        const list = (v: unknown, k: number, n: number) => (Array.isArray(v) ? v.map((x) => str(x, n)).filter(Boolean).slice(0, k) : []);
        const result = {
            year, count: rows.length, months, top: top.slice(0, 10), up, down,
            ai: ai ? { summary: str(ai.summary, 120), good: list(ai.good, 2, 70), advice: list(ai.advice, 3, 90), question: str(ai.question, 80) } : null,
        };
        const now = new Date().toISOString();
        const sv = await sb.from("report_diagnoses").upsert({ user_id: user.id, year, result, updated_at: now }, { onConflict: "user_id,year" });
        if (sv.error) return NextResponse.json({ error: "save_failed", detail: String(sv.error.message).slice(0, 120) }, { status: 500 });
        await sb.rpc("report_diag_done", { p_year: year });   // 人事クエストに「日報診断」があれば達成にする（無ければ何も起きない）
        return NextResponse.json({ result, updated_at: now, cached: false, ai_error: aiError || undefined });
    } catch (e: any) {
        return NextResponse.json({ error: "failed", detail: String(e?.message || e).slice(0, 160) }, { status: 500 });
    }
}
