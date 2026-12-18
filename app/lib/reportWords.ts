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

// ───────── アドバイス（AIは使わない。数えた結果を7つの見方に分け、その組み合わせで文を選ぶ）─────────
// ・見方ごとに段階があり、組み合わせは 4×3×4×3×3×3×2 ＝ 2,592通り。そこに本人の数字と言葉が入る。
// ・書きはじめた時期は人によって違う（アプリの日報は年の途中から。入社したばかりの人もいる）ので、
//   量は「本数」ではなく「書きはじめてからの週あたりの本数」で見る。書きはじめて日が浅い人には、前半・後半の比較や月ごとのムラは言わない。
// ・アドバイスは「事実（数字）→ 理由 → やること」の3点で出す。人の性格や成績の評価はしない。
const sec = (t: string, ...labels: string[]) => { for (const l of labels) { const v = sectionOf(t, l); if (v) return v; } return ""; };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export type Advice = { title: string; fact: string; why: string; todo: string };
type Axis = { key: string; score: number; fact: string; strong: string; advice: Advice | null };

export function ruleComment(rows: ReportRow[], a: { months: number[]; top: { word: string; count: number }[]; up: { word: string }[] }, nowMs: number = Date.now()) {
    const n = rows.length;
    const labeled = rows.filter((r) => /【[^】]+】/.test(r.content));
    const L = labeled.length;
    const hasNum = (s: string) => /[0-9０-９]/.test(s);
    const numN = rows.filter((r) => hasNum(sec(r.content, "今日の成果", "今日のGood") || r.content.replace(/【[^】]*】/g, ""))).length;
    const nextN = labeled.filter((r) => sec(r.content, "明日の一手", "明日のQuest").length >= 8).length;
    const issueRows = labeled.filter((r) => r.content.includes("【今日の課題】"));
    const lens = rows.map((r) => r.content.replace(/【[^】]*】/g, "").replace(/\s+/g, "").length);
    const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((x, y) => x + y, 0) / xs.length) : 0);
    const half = Math.floor(n / 2);
    const len1 = avg(lens.slice(0, half)), len2 = avg(lens.slice(half)), lenAll = avg(lens);
    const pNum = pct(numN, n), pNext = pct(nextN, L);
    // 書きはじめてからの期間（最初の日報〜今）。量はこの期間でならして見る
    // 「書きはじめ」は、はじめて月10本以上書いた月から数える。その前の、ためしに数本だけ書いた月（アプリが本格的に始まる前など）は、
    // 量やムラの判断に入れない。月10本以上の月が1つもない人は、最初の日報から数える。
    const fullIdx = a.months.findIndex((m) => m >= 10);
    const counted = fullIdx >= 0 ? rows.filter((r) => jstMonth(r.created_at) >= fullIdx) : rows;
    const nC = counted.length;
    const firstMs = Math.min(...counted.map((r) => new Date(r.created_at).getTime()));
    const days = Math.max(1, Math.round((nowMs - firstMs) / 86400000) + 1);
    const weeks = Math.max(1, Math.round(days / 7));
    const perWeek = Math.round((nC / (days / 7)) * 10) / 10;
    const short = days < 60;                                        // 書きはじめて2か月たっていない
    const firstMonth = jstMonth(new Date(firstMs).toISOString()) + 1;
    const first = fullIdx >= 0 ? fullIdx : a.months.findIndex((m) => m > 0), last = 11 - [...a.months].reverse().findIndex((m) => m > 0);
    const thin = a.months.map((m, i) => ({ m, i })).filter((x) => x.i > first && x.i < last && x.m < 10).map((x) => `${x.i + 1}月`);
    const iw: Record<string, number> = {};
    issueRows.forEach((r) => wordsOf(sectionOf(r.content, "今日の課題")).forEach((w) => { iw[w] = (iw[w] || 0) + 1; }));
    const issueTop = Object.entries(iw).sort((x, y) => y[1] - x[1])[0];
    const repeat = !!issueTop && issueRows.length >= 10 && issueTop[1] >= issueRows.length * 0.3;
    const t1 = a.top[0]?.word, t2 = a.top[1]?.word;
    const pick = <T,>(lv: number, xs: T[]) => xs[Math.min(lv, xs.length - 1)];
    const span = `書きはじめてから約${weeks}週で${nC}本（週に約${perWeek}本）`;

    const lvA = perWeek >= 5 ? 3 : perWeek >= 3 ? 2 : perWeek >= 1.5 ? 1 : 0;       // ① 量（週あたり）
    const lvB = pNum >= 60 ? 2 : pNum >= 30 ? 1 : 0;                                 // ② 数字
    const lvC = L < 10 ? 3 : pNext >= 70 ? 2 : pNext >= 40 ? 1 : 0;                  // ③ 明日の一手（見出しつきが10本未満なら「分からない」）
    const lvD = lenAll >= 200 ? 2 : lenAll >= 80 ? 1 : 0;                            // ④ くわしさ
    const lvE = short ? 3 : len1 > 0 && len2 >= len1 * 1.2 ? 2 : a.up.length > 0 ? 1 : 0;   // ⑤ 変化（日が浅い人は見ない）
    const lvF = short ? 3 : thin.length === 0 ? 2 : thin.length <= 2 ? 1 : 0;        // ⑥ 続け方（日が浅い人は見ない）

    const axes: Axis[] = [
        { key: "vol", score: [0, 1, 2, 2][lvA],
          fact: `${firstMonth}月から本格的に書きはじめて、約${weeks}週で${nC}本（週に約${perWeek}本）です。`,
          strong: pick(lvA, ["", "", `週に約${perWeek}本のペースで書けていること`, `週に約${perWeek}本。ほぼ毎日書けていること`]),
          advice: pick<Advice | null>(lvA, [
              { title: "本数をふやす", fact: `${span}です。`, why: "本数が少ないと、あとで見返すときに、何が変わったかをくらべる材料が足りません。", todo: "稼働した日は、3行でよいので必ず出す。書く時間を「稼働が終わってすぐ」に決める。" },
              { title: "書かない日をへらす", fact: `${span}です。`, why: "書く日と書かない日があると、うまくいかなかった日の記録だけが抜けやすくなります。", todo: "うまくいかなかった日ほど短く出す。「3行だけ」の日があってよい、と先に決めておく。" },
              null, null]) },
        { key: "num", score: lvB,
          fact: `数字が入っている日報は${pNum}%です。`,
          strong: pick(lvB, ["", "", `成果を数字で書けていること（${pNum}%）`]),
          advice: pick<Advice | null>(lvB, [
              { title: "数字を入れる", fact: `数字が入っている日報は${pNum}%です。`, why: "数字がないと、昨日の自分とくらべられず、何がよくなったのかが分かりません。", todo: "成果の欄に「何件中、何件」を1つ書く。件数・時間・回数のどれか1つで十分。" },
              { title: "数字を入れる日をふやす", fact: `数字が入っている日報は${pNum}%です。`, why: "数字のない日は、うまくいかなかった日に多くなりがちです。そこが見えないと、どこで止まったかが分かりません。", todo: "結果が出なかった日こそ、「何件やって、どこで止まったか」を数字で書く。" },
              null]) },
        { key: "next", score: [0, 1, 2, 1][lvC],
          fact: lvC === 3 ? "" : `「明日の一手」を書いている日報は${pNext}%です。`,
          strong: pick(lvC, ["", "", `次の日にやることを決めてから終えていること（${pNext}%）`, ""]),
          advice: pick<Advice | null>(lvC, [
              { title: "明日の一手を書く", fact: `「明日の一手」を書いている日報は${pNext}%です。`, why: "次の日の最初の動きが決まっていないと、始めるまでに時間がかかり、同じ課題をくり返しやすくなります。", todo: "「いつ・何を・どれだけ」を1行で書く。例：「午前中に、切り返しのトークを5回声に出す」。" },
              { title: "明日の一手を、やれたか分かる形にする", fact: `「明日の一手」を書いている日報は${pNext}%です。`, why: "「意識する」「がんばる」では、次の日にやれたかどうかを確かめられません。", todo: "回数か時間を必ず入れる。次の日の日報の最初に、やれたかを一言書く。" },
              null, null]) },
        { key: "len", score: lvD,
          fact: `1本あたり、およそ${lenAll}字です。`,
          strong: pick(lvD, ["", "", `場面が伝わるくわしさで書けていること（1本およそ${lenAll}字）`]),
          advice: pick<Advice | null>(lvD, [
              { title: "場面を1つ書く", fact: `1本あたり、およそ${lenAll}字です。`, why: "何が起きたかが書かれていないと、読み返しても次に使えず、先輩も具体的に助言できません。", todo: "毎回1つだけ、「だれに・何を言って・どうなったか」を書く。" },
              { title: "会話のまま書く", fact: `1本あたり、およそ${lenAll}字です。`, why: "まとめた言葉だけだと、どこで流れが変わったのかが残りません。", todo: "うまくいった場面か止まった場面を1つ選び、「相手がこう言った → 自分はこう返した」の形で書く。" },
              null]) },
        { key: "chg", score: [0, 1, 2, 1][lvE],
          fact: pick(lvE, ["前半と後半で、よく使う言葉はほとんど同じです。", a.up[0] ? `後半は「${a.up[0].word}」という言葉が増えました。` : "", "後半のほうが、1本あたりの文が長くなっています。", ""]),
          strong: pick(lvE, ["", "後半に新しい言葉が増えていること", "後半のほうがくわしく書けていること", ""]),
          advice: pick<Advice | null>(lvE, [
              { title: "新しいことを1つためす", fact: "前半と後半で、よく使う言葉がほとんど変わっていません。", why: "同じ言葉が何か月も続くのは、やり方が変わっていない合図であることが多いです。", todo: "月の最初に「今月ためすこと」を1つ決めて日報に書き、月末にどうだったかを1行で書く。" },
              null, null, null]) },
        { key: "gap", score: [0, 1, 2, 1][lvF],
          fact: pick(lvF, [`本数が少ない月が${thin.length}回ありました（${thin.slice(0, 3).join("・")}など）。`, `本数が少ない月がありました（${thin.join("・")}）。`, "", ""]),
          strong: pick(lvF, ["", "", "月ごとのムラなく続けられていること", ""]),
          advice: pick<Advice | null>(lvF, [
              { title: "切らさず続ける", fact: `本数が少ない月が${thin.length}回ありました（${thin.slice(0, 3).join("・")}など）。`, why: "一度止まると、再開するのに力がいります。止まった理由が分からないままだと、同じ時期にまた止まります。", todo: "止まった月の前後の日報を読み返して、きっかけを1つ書き出す。いそがしい時期は「3行だけ」に切りかえる。" },
              { title: "いそがしい月の決まりを作る", fact: `本数が少ない月がありました（${thin.join("・")}）。`, why: "テスト期間や予定が入る月は、何も決めていないと日報から先に止まります。", todo: "予定が入ると分かった月は、先に「この月は3行だけ」と決めておく。" },
              null, null]) },
    ];
    // ⑦ 課題のくり返し（当てはまるときは、いちばん先に伝える）
    const repeatAdvice: Advice | null = repeat ? {
        title: "同じ課題をぬけ出す",
        fact: `課題の欄に「${issueTop![0]}」が${issueTop![1]}本出てきます（課題を書いた日報の${pct(issueTop![1], issueRows.length)}%）。`,
        why: "同じ課題が続くのは、対策が効いていないか、対策をまだ試していないかのどちらかです。",
        todo: "次に課題を書くとき、「原因を1つ」と「ためすことを1つ」を足す。原因が分からないときは、うまくいった日の日報とくらべる。",
    } : null;

    const strongest = axes.filter((x) => x.strong).sort((x, y) => y.score - x.score);
    const weakest = axes.filter((x) => x.advice).sort((x, y) => x.score - y.score);
    const advice: Advice[] = [repeatAdvice, ...weakest.map((x) => x.advice)].filter((x): x is Advice => !!x);
    for (const f of [
        { title: "月に1回、読み返す", fact: "日報は、書いたあとに読み返してはじめて次の行動につながります。", why: "書きっぱなしだと、同じ気づきを何度も書くことになります。", todo: "月の終わりに、その月の日報を読み返し、いちばん大きな変化を1行で書く。" },
        { title: "うまくいった理由を残す", fact: "うまくいった日は、理由を書かないまま終わりがちです。", why: "理由が言葉になっていないと、同じ結果をもう一度出せません。", todo: "結果がよかった日の日報に、「何がちがったか」を1つ書き足す。" },
        { title: "一手をふり返る", fact: "「明日の一手」は、やれたかを確かめてはじめて意味が出ます。", why: "確かめないと、書くことが目的になってしまいます。", todo: "次の日の日報の最初に、前の日の一手をやれたかどうか一言書く。" },
    ] as Advice[]) { if (advice.length >= 3) break; advice.push(f); }

    const top1 = advice[0];
    const headline = short ? `まずは「${top1.title}」から始めよう` : `次は「${top1.title}」をやってみよう`;
    // 今のようす：数えた事実だけ
    const summary = [axes[0].fact, t1 ? `いちばん多く出てきた言葉は「${t1}」${t2 ? `「${t2}」` : ""}です。` : "", axes[1].fact, axes[2].fact, axes[4].fact, short ? "書きはじめて日が浅いので、前半と後半のくらべや、月ごとの波は出していません。" : ""].filter(Boolean).join("");
    const good = strongest.filter((x) => x.score >= 2).slice(0, 2).map((x) => x.strong.replace(/こと(（[^）]*）)?$/, "$1"));
    if (good.length === 0) good.push(short ? "日報を書く習慣を作りはじめている" : "日報を書いて、記録を残している");
    const question = repeat ? `「${issueTop![0]}」を課題に書かなくてよくするために、最初の1か月でためすことは何ですか？`
        : t1 ? `これからの日報で、「${t1}」の次にいちばん多く書きたい言葉は何ですか？` : "これからの日報に、いちばん多く書きたい言葉は何ですか？";
    return { headline, summary, good, advice: advice.slice(0, 3), question };
}
