// 年間の大会スケジュール（2027年）。画面は app/tournaments/page.tsx。
// ・period は決まっている大会だけ書く。null のあいだは、画面に「日程は調整中」と出る（決まっていない日付は出さない）。
// ・from / to（YYYY-MM-DD・日本時間）を書くと、その期間だけ「開催中」の印が付く。
// ・img はポスターの絵（ChatGPT製。public/tournaments/ に置く）。まだ無い大会は null で、名前の札だけ出る。
export type Tournament = { key: string; name: string; sub: string; period: string | null; from?: string; to?: string; img: string | null };

export const TOURNAMENT_YEAR = 2027;
export const TOURNAMENTS: Tournament[] = [
    { key: "newyear_cup", name: "ニューイヤー杯", sub: "全社・目標達成バトル", period: "1月1日〜1月31日", from: "2027-01-01", to: "2027-01-31", img: "/tournaments/newyear_cup.webp" },
    { key: "oukasho", name: "桜花賞", sub: "インフラ春の商戦期", period: null, img: "/tournaments/oukasho.webp" },
    { key: "satsukisho", name: "皐月賞", sub: "春の採用強化大会", period: null, img: null },
    { key: "es_contest", name: "ES CONTEST", sub: "ESの完成度を競う", period: null, img: null },
    { key: "3on3", name: "3 ON 3", sub: "3人1組の営業対抗戦", period: null, img: null },
    { key: "duo_cup", name: "DUO CUP", sub: "2人1組のリファラル大会", period: null, img: null },
    { key: "rookie_cup", name: "ROOKIE CUP", sub: "新人限定大会", period: null, img: null },
    { key: "all_star", name: "ALL STAR", sub: "各部門の選抜メンバーによる大会", period: null, img: null },
    { key: "survival", name: "SURVIVAL", sub: "毎週の目標達成による勝ち残り戦", period: null, img: null },
    { key: "quest_masters", name: "QUEST MASTERS", sub: "学習・知識・スキル選手権", period: null, img: null },
    { key: "draft_cup", name: "DRAFT CUP", sub: "リーダーがメンバーを指名するチーム戦", period: null, img: null },
    { key: "career_cup", name: "CAREER CUP", sub: "模擬面接・就活力選手権", period: null, img: null },
    { key: "summer_league", name: "SUMMER LEAGUE", sub: "夏休み期間のリーグ戦", period: null, img: null },
    { key: "club_world_cup", name: "CLUB WORLD CUP", sub: "事業部・グループ会社対抗戦", period: null, img: null },
    { key: "grand_prix", name: "GRAND PRIX", sub: "年末の年間総合表彰", period: null, img: null },
];
