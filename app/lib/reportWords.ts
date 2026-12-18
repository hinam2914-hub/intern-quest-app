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

// ───────── ひとこと（AIは使わない。数えた結果を7つの見方に分け、その組み合わせで文を選ぶ）─────────
// 見方ごとに段階があり、組み合わせは 4×3×4×3×3×3×2 ＝ 2,592通り。そこに本人の数字と言葉が入る。
// 書くのは「日報の書き方」についての事実と、こうするとよいという行動の提案だけ（人の性格や成績の評価はしない）。
const sec = (t: string, ...labels: string[]) => { for (const l of labels) { const v = sectionOf(t, l); if (v) return v; } return ""; };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

type Axis = { key: string; name: string; level: number; score: number; fact: string; strong: string; advice: string };

export function ruleComment(rows: ReportRow[], a: { months: number[]; top: { word: string; count: number }[]; up: { word: string }[] }) {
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
    const active = a.months.filter((m) => m > 0).length;
    const first = a.months.findIndex((m) => m > 0), last = 11 - [...a.months].reverse().findIndex((m) => m > 0);
    const thin = a.months.map((m, i) => ({ m, i })).filter((x) => x.i > first && x.i < last && x.m < 10).map((x) => `${x.i + 1}月`);
    const iw: Record<string, number> = {};
    issueRows.forEach((r) => wordsOf(sectionOf(r.content, "今日の課題")).forEach((w) => { iw[w] = (iw[w] || 0) + 1; }));
    const issueTop = Object.entries(iw).sort((x, y) => y[1] - x[1])[0];
    const repeat = !!issueTop && issueRows.length >= 10 && issueTop[1] >= issueRows.length * 0.3;
    const t1 = a.top[0]?.word, t2 = a.top[1]?.word;
    const pick = <T,>(lv: number, xs: T[]) => xs[Math.min(lv, xs.length - 1)];

    // ① 量
    const lvA = n >= 200 ? 3 : n >= 120 ? 2 : n >= 50 ? 1 : 0;
    // ② 数字
    const lvB = pNum >= 60 ? 2 : pNum >= 30 ? 1 : 0;
    // ③ 明日の一手（見出しつきの日報が10本未満なら「分からない」＝3）
    const lvC = L < 10 ? 3 : pNext >= 70 ? 2 : pNext >= 40 ? 1 : 0;
    // ④ くわしさ（1本あたりの文字数）
    const lvD = lenAll >= 200 ? 2 : lenAll >= 80 ? 1 : 0;
    // ⑤ 変化（後半に増えた言葉があるか、後半のほうがくわしいか）
    const lvE = len1 > 0 && len2 >= len1 * 1.2 ? 2 : a.up.length > 0 ? 1 : 0;
    // ⑥ ムラ（本数が少なかった月）
    const lvF = thin.length === 0 ? 2 : thin.length <= 2 ? 1 : 0;

    const axes: Axis[] = [
        { key: "vol", name: "書く量", level: lvA, score: [0, 1, 2, 2][lvA],
          fact: pick(lvA, [`今年の日報は${n}本でした。`, `今年は${n}本の日報を書きました。`, `今年は${n}本。週に何本も書く習慣があります。`, `今年は${n}本。ほぼ毎日書きつづけています。`]),
          strong: pick(lvA, ["", "", `${n}本を書きつづけたこと`, `${n}本をほぼ毎日書きつづけたこと`]),
          advice: pick(lvA, [
              "まずは本数をふやしましょう。3行でよいので、稼働した日は必ず出す、と決めるのがおすすめです。書く時間（終わってすぐ、など）を先に決めると続きます",
              "書く日と書かない日の差をなくしましょう。短くてよいので、稼働した日は必ず出す。本数がふえると、あとで見返したときに変化が分かります",
              "", ""]) },
        { key: "num", name: "数字", level: lvB, score: lvB,
          fact: pick(lvB, [`数字が入っている日報は${pNum}%です。`, `${pNum}%の日報に数字が入っています。`, `${pNum}%の日報に数字が入っています。成果を数字で残せています。`]),
          strong: pick(lvB, ["", "", "成果を数字で書けていること"]),
          advice: pick(lvB, [
              `成果の欄に、数字を1つ入れましょう（今は${pNum}%）。「がんばった」ではなく「30件かけて2件」のように書くと、昨日の自分とくらべられます。件数・時間・回数のどれか1つで十分です`,
              `数字を入れる日をふやしましょう（今は${pNum}%）。うまくいかなかった日こそ数字を書くと、どこで止まったかが分かります。「何件中、何件」の形がおすすめです`,
              ""]) },
        { key: "next", name: "明日の一手", level: lvC, score: [0, 1, 2, 1][lvC],
          fact: pick(lvC, [`「明日の一手」が書けている日報は${pNext}%です。`, `${pNext}%の日報で「明日の一手」を書いています。`, `${pNext}%の日報で「明日の一手」を書けています。`, ""]),
          strong: pick(lvC, ["", "", "次の日にやることを決めてから終えていること", ""]),
          advice: pick(lvC, [
              `「明日の一手」を毎回書きましょう（今は${pNext}%）。「いつ・何を・どれだけ」の3つを1行で。例：「午前中に、切り返しのトークを5回声に出す」。決めて終わると、次の日の最初の動きが速くなります`,
              `「明日の一手」を、やったかどうか分かる形にしましょう（今は${pNext}%）。「意識する」「がんばる」ではなく、回数や時間を入れます。次の日の日報の最初に、やれたかを一言書くとさらによいです`,
              "", ""]) },
        { key: "len", name: "くわしさ", level: lvD, score: lvD,
          fact: pick(lvD, [`1本あたり、およそ${lenAll}字です。`, `1本あたり、およそ${lenAll}字です。`, `1本あたり、およそ${lenAll}字。くわしく書けています。`]),
          strong: pick(lvD, ["", "", "場面が伝わるくわしさで書けていること"]),
          advice: pick(lvD, [
              `毎回1つだけ、具体的な場面を書きましょう（今は1本およそ${lenAll}字）。「だれに・何を言って・どうなったか」を1つ入れるだけで、あとで読み返したときに使える記録になります`,
              "うまくいった場面か、止まった場面のどちらか1つを、会話のまま書いてみましょう。「相手がこう言った → 自分はこう返した」の形にすると、次に同じ場面が来たときの材料になります",
              ""]) },
        { key: "chg", name: "変化", level: lvE, score: lvE,
          fact: pick(lvE, ["前半と後半で、使う言葉はあまり変わっていません。", a.up[0] ? `後半は「${a.up[0].word}」という言葉が増えました。` : "", "後半のほうが、1本あたりの文が長くなっています。"]),
          strong: pick(lvE, ["", "後半に新しい言葉が増えていること", "後半のほうがくわしく書けていること"]),
          advice: pick(lvE, [
              "来年は、新しく取り組むことを1つ決めて、その言葉を日報に書きつづけましょう。同じ言葉が何か月も続くときは、やり方を1つ変える合図です。月の最初に「今月ためすこと」を1行書くのがおすすめです",
              "", ""]) },
        { key: "gap", name: "続け方", level: lvF, score: lvF,
          fact: pick(lvF, [`本数が少ない月が${thin.length}回ありました（${thin.slice(0, 3).join("・")}など）。`, `本数が少ない月がありました（${thin.join("・")}）。`, "書きはじめてから、月ごとの本数が安定しています。"]),
          strong: pick(lvF, ["", "", "月ごとのムラなく続けられていること"]),
          advice: pick(lvF, [
              `書く本数に波があります（${thin.slice(0, 3).join("・")}など）。いそがしい時期ほど、3行だけの日報でよいので切らさないようにしましょう。止まった月の前後を見返すと、くずれるきっかけが分かります`,
              `本数が少ない月がありました（${thin.join("・")}）。テスト期間や予定が入る月は、先に「この月は3行だけ」と決めておくと切れません`,
              ""]) },
    ];
    // ⑦ 課題のくり返し（当てはまるときだけ、いちばん優先して伝える）
    const repeatAdvice = repeat ? `課題の欄に「${issueTop![0]}」が${issueTop![1]}本出てきます。同じ課題が続いているので、次に書くときは「原因を1つ」と「ためすことを1つ」を足しましょう。原因が分からないときは、うまくいった日とくらべるのが近道です` : "";

    const strongest = [...axes].filter((x) => x.strong).sort((x, y) => y.score - x.score || axes.indexOf(x) - axes.indexOf(y));
    const weakest = [...axes].filter((x) => x.advice).sort((x, y) => x.score - y.score || axes.indexOf(x) - axes.indexOf(y));
    const S = strongest[0], W = weakest[0];

    // 見出し：いちばんできているところ × 次にのばすところ
    const HEAD: Record<string, string> = { vol: "コツコツ書きつづける", num: "数字で残す", next: "次の一手を決める", len: "場面をくわしく書く", chg: "書くことが変わっていく", gap: "ムラなく続ける" };
    const NEXT: Record<string, string> = { vol: "本数をふやす", num: "数字を入れる", next: "明日の一手を書く", len: "場面を1つ書く", chg: "新しいことを1つためす", gap: "切らさず続ける" };
    const headline = S ? `「${HEAD[S.key]}」日報${repeat ? "。次は「同じ課題をぬけ出す」" : W ? `。次は「${NEXT[W.key]}」` : ""}` : repeat ? "次は「同じ課題をぬけ出す」" : W ? `次は「${NEXT[W.key]}」` : "1年の記録が残りました";

    const summary = [axes[0].fact, t1 ? `いちばん多く出てきた言葉は「${t1}」${t2 ? `「${t2}」` : ""}です。` : "", axes[4].fact].filter(Boolean).join("")
        + (S ? `とくによいのは、${S.strong}です。` : "")
        + (repeat ? "来年は、同じ課題が続いているところから手をつけるのがおすすめです。" : W ? `来年は、「${NEXT[W.key]}」から始めるのがおすすめです。` : "");

    const good = strongest.filter((x) => x.score >= 2).slice(0, 2).map((x) => x.strong.replace(/こと$/, ""));
    if (good.length === 0) good.push(active >= 2 ? `${active}か月のあいだ、日報を書いて記録を残しました` : "日報を書いて、記録を残しはじめました");

    const advice = [repeatAdvice, ...weakest.map((x) => x.advice)].filter(Boolean);
    for (const f of [
        "月に1回、その月の日報を読み返して、いちばん大きな変化を1行で書きましょう。書きっぱなしにしないことで、日報が次の行動につながります",
        "うまくいった日の日報に印をつけて、何がちがったかを1つ書き足しましょう。うまくいった理由を言葉にしておくと、くり返せます",
        "書いた「明日の一手」を、次の日の日報の最初で、やれたかどうか一言ふり返りましょう",
    ]) { if (advice.length >= 3) break; advice.push(f); }

    const question = repeat ? `「${issueTop![0]}」を来年の課題に書かなくてよくするために、最初の1か月でためすことは何ですか？`
        : t1 ? `来年の日報で、「${t1}」の次にいちばん多く書きたい言葉は何ですか？` : "来年の日報に、いちばん多く書きたい言葉は何ですか？";
    return { headline, summary, good: good.slice(0, 2), advice: advice.slice(0, 3), question };
}
