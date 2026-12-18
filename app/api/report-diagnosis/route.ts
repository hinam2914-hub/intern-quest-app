// 今年の日報診断。本人の1年分の日報から、よく使った言葉を数え、ひとこととアドバイスを出す。
// ・AIは使わない。言葉の回数も、ひとこと・アドバイスも、こちらで数えた結果から決まったルールで作る（app/lib/reportWords.ts）。
// ・読むのも保存するのも、本人のログイン情報で行う（ほかの人の日報は読めない）。ポイントは付けない。
// ・作った結果は report_diagnoses に保存し、7日以内は作り直さない。
// ・書くのは数えた事実と行動の提案だけ。性格や成績の評価はしない。
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { analyzeReports, ruleComment } from "../../lib/reportWords";

export const runtime = "nodejs";
export const maxDuration = 60;

const MIN_REPORTS = 10;
const KEEP_DAYS = 7;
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
        // 7日以内に作った結果があれば、それを返す。前の作り方のころの結果は、作り直す
        if (prev.data && (prev.data.result as any)?.by === "rule4" && Date.now() - new Date(prev.data.updated_at).getTime() < KEEP_DAYS * 86400000) return NextResponse.json({ result: prev.data.result, updated_at: prev.data.updated_at, cached: true });

        const from = new Date(Date.UTC(year, 0, 1) - 9 * 3600 * 1000).toISOString(), to = new Date(Date.UTC(year + 1, 0, 1) - 9 * 3600 * 1000).toISOString();
        const rows: { content: string; created_at: string }[] = [];
        for (let p = 0; p < 3; p++) {
            const r = await sb.from("submissions").select("content, created_at").eq("user_id", user.id).gte("created_at", from).lt("created_at", to).order("created_at", { ascending: true }).range(p * 1000, p * 1000 + 999);
            if (r.error) return NextResponse.json({ error: "read_failed", detail: String(r.error.message).slice(0, 120) }, { status: 500 });
            rows.push(...((r.data ?? []) as any[]).filter((x) => typeof x.content === "string" && x.content.trim()));
            if ((r.data ?? []).length < 1000) break;
        }
        if (rows.length < MIN_REPORTS) return NextResponse.json({ error: "few", count: rows.length, need: MIN_REPORTS });

        const { months, top, up, down } = analyzeReports(rows);
        // ひとこと・アドバイスは、数えた結果から決まったルールで作る（AIは使わない＝費用がかからず、毎回同じ結果になる）
        const ai = ruleComment(rows, { months, top, up });
        const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
        const list = (v: unknown, k: number, n: number) => (Array.isArray(v) ? v.map((x) => str(x, n)).filter(Boolean).slice(0, k) : []);
        const result = {
            year, count: rows.length, months, top: top.slice(0, 10), up, down,
            ai: { headline: str(ai.headline, 60), summary: str(ai.summary, 320), good: list(ai.good, 2, 80), advice: ai.advice.slice(0, 3).map((x) => ({ title: str(x.title, 40), fact: str(x.fact, 160), why: str(x.why, 200), todo: str(x.todo, 200) })), question: str(ai.question, 100) }, by: "rule4",
        };
        const now = new Date().toISOString();
        const sv = await sb.from("report_diagnoses").upsert({ user_id: user.id, year, result, updated_at: now }, { onConflict: "user_id,year" });
        if (sv.error) return NextResponse.json({ error: "save_failed", detail: String(sv.error.message).slice(0, 120) }, { status: 500 });
        await sb.rpc("report_diag_done", { p_year: year });   // 人事クエストに「日報診断」があれば達成にする（無ければ何も起きない）
        return NextResponse.json({ result, updated_at: now, cached: false });
    } catch (e: any) {
        return NextResponse.json({ error: "failed", detail: String(e?.message || e).slice(0, 160) }, { status: 500 });
    }
}
