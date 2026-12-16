"use client";
// マネージャーテストの「履歴を見る」。自分が受けた回の、問題・自分の答え・○✕・記述の回答を出す。
// ・読むのは自分の回答だけ（manager_test_choice_answers / manager_test_written_answers）。何も書きこまない。
// ・まちがえた問題の正解は出さない（合格には全問正解が必要で、再受験できるため）。正解した問題は、自分の答えがそのまま正解。
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { CHOICE_QUESTIONS, WRITTEN_QUESTIONS } from "../manager-test/questions";

export default function ManagerReview({ testId }: { testId: string }) {
    const [choice, setChoice] = useState<Record<number, { sel: string; ok: boolean }> | null>(null);
    const [written, setWritten] = useState<Record<number, string>>({});
    useEffect(() => { let dead = false; setChoice(null); (async () => {
        const [c, w] = await Promise.all([
            supabase.from("manager_test_choice_answers").select("question_num, selected_answer, is_correct").eq("test_id", testId),
            supabase.from("manager_test_written_answers").select("question_num, answer").eq("test_id", testId),
        ]);
        if (dead) return;
        const cm: Record<number, { sel: string; ok: boolean }> = {}; (c.data ?? []).forEach((r: any) => { cm[r.question_num] = { sel: r.selected_answer, ok: !!r.is_correct }; });
        const wm: Record<number, string> = {}; (w.data ?? []).forEach((r: any) => { wm[r.question_num] = r.answer; });
        setChoice(cm); setWritten(wm);
    })(); return () => { dead = true; }; }, [testId]);

    if (!choice) return <div className="tq-note">読みこみ中…</div>;
    const hasChoice = Object.keys(choice).length > 0;
    return (
        <div className="mr">
            <style>{CSS}</style>
            {!hasChoice && <div className="tq-note">この回の自分の答えは読みこめませんでした。問題だけ表示します。</div>}
            <h4>選択式（{CHOICE_QUESTIONS.length}問）</h4>
            {CHOICE_QUESTIONS.map((q) => { const a = choice[q.num]; return (
                <div key={q.num} className={"q" + (a ? (a.ok ? " ok" : " ng") : "")}>
                    <p><b>Q{q.num}</b>{q.question}{a && <em>{a.ok ? "○ 正解" : "✕ 不正解"}</em>}</p>
                    <ul>{q.options.map((o) => <li key={o.key} className={a?.sel === o.key ? "sel" : ""}><i>{o.key}</i>{o.text}{a?.sel === o.key && <span>あなたの答え</span>}</li>)}</ul>
                </div>
            ); })}
            <h4>記述式（{WRITTEN_QUESTIONS.length}問）</h4>
            {WRITTEN_QUESTIONS.map((q) => (
                <div key={q.num} className="q">
                    <p><b>Q{q.num}</b>{q.question}</p>
                    {written[q.num] ? <div className="w">{written[q.num]}</div> : <div className="w none">{hasChoice ? "この回は記述の回答がありません" : "—"}</div>}
                </div>
            ))}
        </div>
    );
}

const CSS = `
.mr{display:grid;gap:8px}
.mr h4{margin:8px 0 0;font-size:13px;font-weight:900;color:#fff;background:linear-gradient(180deg,#3b70d4,#1d3f96);border-radius:10px;padding:5px 12px}
.mr .q{background:#fff;border:2px solid #e3dcc6;border-radius:14px;padding:10px 12px;display:grid;gap:6px}
.mr .q.ok{border-color:#9fd8b3}
.mr .q.ng{border-color:#f0a3ae;background:#fff7f8}
.mr .q p{margin:0;font-size:14px;font-weight:800;color:#19356A;line-height:1.6}
.mr .q p b{display:inline-block;margin-right:8px;color:#8a6207}
.mr .q p em{display:inline-block;margin-left:8px;font-style:normal;font-size:11.5px;font-weight:900;border-radius:999px;padding:1px 10px;color:#fff;background:#1c9a4e;white-space:nowrap}
.mr .q.ng p em{background:#d42a4c}
.mr ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.mr li{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#44506e;border:1.5px solid #ece6d4;border-radius:10px;padding:6px 10px;line-height:1.5}
.mr li i{flex:none;font-style:normal;width:22px;height:22px;border-radius:50%;background:#ece6d4;color:#5a4a1a;font-size:11.5px;font-weight:900;display:flex;align-items:center;justify-content:center}
.mr li.sel{border-color:#2455B8;background:#eef4ff;color:#19356A;font-weight:900}
.mr li.sel i{background:#2455B8;color:#fff}
.mr li span{margin-left:auto;flex:none;font-size:10.5px;font-weight:900;color:#2455B8;white-space:nowrap}
.mr .w{font-size:13.5px;font-weight:700;color:#19356A;line-height:1.7;background:#f8f5ea;border-radius:10px;padding:8px 10px;white-space:pre-wrap;overflow-wrap:anywhere}
.mr .w.none{color:#8a93a6}
`;
