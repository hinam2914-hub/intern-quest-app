// マネージャーテストの問題。受験画面（app/manager-test）と、テスト一覧の「履歴を見る」（app/tests/ManagerReview）の両方で使う。
export type ChoiceQuestion = { num: number; question: string; options: { key: string; text: string }[]; answer: string };
export type WrittenQuestion = { num: number; question: string };

export const CHOICE_QUESTIONS: ChoiceQuestion[] = [
    { num: 1, question: "メンバーの成果が出ていないとき、最優先で考えるべきは？", options: [{ key: "A", text: "本人のやる気" }, { key: "B", text: "能力不足" }, { key: "C", text: "運" }, { key: "D", text: "自分のマネジメントの問題" }], answer: "D" },
    { num: 2, question: "チームの数字が未達のときの正しい行動は？", options: [{ key: "A", text: "メンバーを叱る" }, { key: "B", text: "様子を見る" }, { key: "C", text: "気合いで押す" }, { key: "D", text: "原因分解→改善施策実行" }], answer: "D" },
    { num: 3, question: "マネージャーの役割として最も重要なのは？", options: [{ key: "A", text: "自分が結果を出す" }, { key: "B", text: "部下と仲良くする" }, { key: "C", text: "指示を出す" }, { key: "D", text: "チームで結果を出す" }], answer: "D" },
    { num: 4, question: "優秀なメンバーに対する適切な対応は？", options: [{ key: "A", text: "放置する" }, { key: "B", text: "仕事を減らす" }, { key: "C", text: "評価だけする" }, { key: "D", text: "さらに成長機会を与える" }], answer: "D" },
    { num: 5, question: "メンバーがミスしたときの最適な対応は？", options: [{ key: "A", text: "感情的に叱る" }, { key: "B", text: "放置する" }, { key: "C", text: "本人に任せる" }, { key: "D", text: "原因を一緒に分析し再発防止" }], answer: "D" },
    { num: 6, question: "マネージャーに必要なスキルは？", options: [{ key: "A", text: "カリスマ性" }, { key: "B", text: "センス" }, { key: "C", text: "経験" }, { key: "D", text: "再現性のある仕組み化" }], answer: "D" },
    { num: 7, question: "チームの雰囲気が悪いときは？", options: [{ key: "A", text: "無視" }, { key: "B", text: "メンバー任せ" }, { key: "C", text: "誰かのせいにする" }, { key: "D", text: "自分が空気を変える" }], answer: "D" },
    { num: 8, question: "メンバーが指示待ち状態のときは？", options: [{ key: "A", text: "放置" }, { key: "B", text: "注意するだけ" }, { key: "C", text: "怒る" }, { key: "D", text: "主体性が出る設計にする" }], answer: "D" },
    { num: 9, question: "評価制度の目的は？", options: [{ key: "A", text: "順位をつけること" }, { key: "B", text: "モチベーション管理" }, { key: "C", text: "給料を決めること" }, { key: "D", text: "成長と成果を最大化すること" }], answer: "D" },
    { num: 10, question: "マネージャーの成果とは？", options: [{ key: "A", text: "自分の売上" }, { key: "B", text: "努力量" }, { key: "C", text: "チームの雰囲気" }, { key: "D", text: "チームの数字" }], answer: "D" },
    { num: 11, question: "メンバーがサボっていると感じたときは？", options: [{ key: "A", text: "怒る" }, { key: "B", text: "放置" }, { key: "C", text: "指摘だけ" }, { key: "D", text: "原因（仕組み・環境・目標）を分析" }], answer: "D" },
    { num: 12, question: "トップとボトムの差が大きいときは？", options: [{ key: "A", text: "トップを褒める" }, { key: "B", text: "ボトムを叱る" }, { key: "C", text: "何もしない" }, { key: "D", text: "ボトムの底上げ施策を作る" }], answer: "D" },
    { num: 13, question: "チームのKPIが不明確なときは？", options: [{ key: "A", text: "現状維持" }, { key: "B", text: "上司に任せる" }, { key: "C", text: "適当にやる" }, { key: "D", text: "分解して明確にする" }], answer: "D" },
    { num: 14, question: "メンバーが辞めそうなときは？", options: [{ key: "A", text: "引き止める" }, { key: "B", text: "無視" }, { key: "C", text: "気合い論" }, { key: "D", text: "原因ヒアリング→改善" }], answer: "D" },
    { num: 15, question: "成果が出ないメンバーへの対応は？", options: [{ key: "A", text: "切る" }, { key: "B", text: "放置" }, { key: "C", text: "怒る" }, { key: "D", text: "教育 or 配置転換" }], answer: "D" },
];

export const WRITTEN_QUESTIONS: WrittenQuestion[] = [
    { num: 16, question: "チームで成果を出すために必要な要素を3つ書いてください" },
    { num: 17, question: "メンバーが成長しない原因とその解決策を書いてください" },
    { num: 18, question: "良いマネージャーとは何かを定義してください" },
    { num: 19, question: "自分のマネジメントの弱点と改善策を書いてください" },
    { num: 20, question: "チームの数字を上げるためにやるべきことを具体的に書いてください" },
    { num: 21, question: "離職を防ぐために必要なことを書いてください" },
];
