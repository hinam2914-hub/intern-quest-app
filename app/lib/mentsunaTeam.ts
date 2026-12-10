// チーム別メンツナ数（管理者が入力する数字）。表：mentsuna_team_counts（mentsuna_team_20261210.sql）
// ・ランキングの「チーム別メンツナ(今月)」はこの数字を出す。アプリの報告（HRキャンペーン）の件数は、ランキングには入れない。
// ・チームの分け方は日報提出率のランキングと同じ（チルビー①②・ランフリー①②は1チームにまとめる）。
export const MT_STRAY = "流れ弾";   // どのチームにも入らない件数
export const MT_GOAL = "目標";      // その月の目標件数

/** チルビー①②・ランフリー①② は1チームにまとめる。ほかは null（そのまま） */
export const mergedTeamName = (name: string): string | null => {
    const n = (name || "").replace(/\s/g, "");
    if (n.startsWith("チルビー")) return "チルビー";
    if (n.startsWith("ランフリー")) return "ランフリー";
    return null;
};
/** 表のキー。空白を取り、①②③…と全角数字を半角の数字にそろえる（ロジャー① → ロジャー1） */
export const teamKey = (name: string): string =>
    (mergedTeamName(name) ?? name ?? "").replace(/\s/g, "")
        .replace(/[①-⑨]/g, (c) => String(c.charCodeAt(0) - 0x2460 + 1))
        .replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10));
/** 今月の1日（日本時間）。YYYY-MM-01 */
export const monthStartJST = (): string => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 8) + "01";
