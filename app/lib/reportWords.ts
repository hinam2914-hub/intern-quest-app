// 今年の日報診断の「数える」部分。AIは使わない。サーバー側（app/api/report-diagnosis）から呼ぶ。
// 日報の見出しや、だれでも使う言葉は数えない
export const STOP = new Set(["今日", "明日", "本日", "昨日", "今回", "今後", "今週", "来週", "今月", "来月", "成果", "課題", "学び", "一手", "自分", "以上", "以下", "必要", "部分", "場合", "感じ", "予定", "最後", "最初", "一番", "一つ", "二つ", "三つ", "何か", "大事", "大切", "重要", "本当", "少し", "全て", "全体", "内容", "時間", "今日中", "的", "こと", "もの", "ため", "よう", "ところ"]);

export const jstMonth = (ts: string) => new Date(new Date(ts).getTime() + 9 * 3600 * 1000).getUTCMonth();   // 0〜11

/** 日報1本から言葉を取り出す（カタカナ2字以上・漢字2〜6字・英字2字以上）。同じ日報の中の重複は1回と数える */
export function wordsOf(text: string): Set<string> {
    // 見出しと、数字＋数え方（50件・3回 など）は先に外す
    const body = text.replace(/【[^】]*】/g, " ").replace(/[0-9０-９]+\s*[件回本人名個日月年時分円%％]?/g, " ");
    const out = new Set<string>();
    const re = /[ァ-ヴー]{2,}|[一-龠々]{2,6}|[A-Za-zＡ-Ｚａ-ｚ]{2,}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(body))) {
    let w = m[0].replace(/[Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (/^[A-Za-z]+$/.test(w)) w = w.toUpperCase();
    if (/^ー+$/.test(w) || STOP.has(w)) continue;
    out.add(w);
    }
    return out;
}
export const sectionOf = (text: string, label: string) => { const m = text.match(new RegExp(`【${label}】\\s*([\\s\\S]*?)(?=【|$)`)); return (m?.[1] ?? "").trim(); };


export type ReportRow = { content: string; created_at: string };
/** 1年分の日報を数える。top：よく使った言葉（出てきた日報の本数）、up/down：前半と後半でかわった言葉、picks：AIに渡す月ごとの抜き書き */
export function analyzeReports(rows: ReportRow[]) {
    // 数える：その言葉が出てきた日報の本数
    const all: Record<string, number> = {}, h1: Record<string, number> = {}, h2: Record<string, number> = {};
    const months = Array.from({ length: 12 }, () => 0);
    const half = Math.floor(rows.length / 2);
    rows.forEach((r, i) => { months[jstMonth(r.created_at)] += 1; wordsOf(r.content).forEach((w) => { all[w] = (all[w] || 0) + 1; const h = i < half ? h1 : h2; h[w] = (h[w] || 0) + 1; }); });
    const top = Object.entries(all).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20).map(([word, count]) => ({ word, count }));
    const n1 = Math.max(1, half), n2 = Math.max(1, rows.length - half);
    const diff = Object.keys(all).filter((w) => all[w] >= 4).map((w) => ({ word: w, d: (h2[w] || 0) / n2 - (h1[w] || 0) / n1, a: h1[w] || 0, b: h2[w] || 0 }));
    const up = diff.filter((x) => x.d > 0.08).sort((a, b) => b.d - a.d).slice(0, 5).map((x) => ({ word: x.word, before: x.a, after: x.b }));
    const down = diff.filter((x) => x.d < -0.08).sort((a, b) => a.d - b.d).slice(0, 5).map((x) => ({ word: x.word, before: x.a, after: x.b }));

    // AIに渡す抜き書き：月ごとに1本、課題と学びを短く
    const picks: string[] = [];
    for (let m = 0; m < 12; m++) {
    const inM = rows.filter((r) => jstMonth(r.created_at) === m); if (!inM.length) continue;
    const r = inM[Math.floor(inM.length / 2)];
    const t = [sectionOf(r.content, "今日の課題"), sectionOf(r.content, "今日の学び"), sectionOf(r.content, "明日の一手")].filter(Boolean).join(" ／ ") || r.content.replace(/【[^】]*】/g, " ");
    picks.push(`${m + 1}月：${t.replace(/\s+/g, " ").slice(0, 220)}`);
    }
    return { months, top, up, down, picks };
}
