"use client";
// 年間の大会スケジュール。大会の一覧（名前・内容・時期・ポスター）を見るだけの画面。
// ・中身は app/lib/tournaments.ts。日付が決まっていない大会は「日程は調整中」と出す。
// ・ポスターは ChatGPT 製。押すと大きく見られる。まだ無い大会は、青い札に名前だけ出す。
// ・背景・ナビは、ホームやメニューと同じ今ある素材。
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { TOURNAMENTS, TOURNAMENT_YEAR, type Tournament } from "../lib/tournaments";

export default function TournamentsPage() {
    const router = useRouter();
    const [zoom, setZoom] = useState<Tournament | null>(null);
    useEffect(() => { supabase.auth.getUser().then(({ data: { user } }) => { if (!user) router.push("/login"); }); }, [router]);
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const stateOf = (t: Tournament) => !t.from || !t.to ? "" : today < t.from ? "soon" : today <= t.to ? "on" : "done";

    return (
        <main className="tn-root">
            <style>{CSS}</style>
            <div className="tn-col">
                <button className="tn-back" onClick={() => router.push("/menu")}>← メニュー</button>
                <header className="tn-title"><img src="/home/title_plate.webp" alt="" /><div><small>INTERN QUEST {TOURNAMENT_YEAR}</small><h1>年間大会スケジュール</h1></div></header>
                <p className="tn-lead">1年のあいだに開かれる大会の一覧です。日程は、決まったものから順に入ります。</p>

                <div className="tn-grid">
                    {TOURNAMENTS.map((t, i) => { const st = stateOf(t); return (
                        <article key={t.key} className={"tn-card" + (st === "on" ? " on" : "")}>
                            {t.img
                                ? <button className="ps" onClick={() => setZoom(t)} aria-label={`${t.name}のポスターを大きく見る`}><img src={t.img} alt={`${t.name}のポスター`} loading="lazy" /></button>
                                : <div className="ps none"><span>{String(i + 1).padStart(2, "0")}</span><b>{t.name}</b><small>ポスターは準備中</small></div>}
                            <div className="bd">
                                <h2>{t.name}{st === "on" && <em>開催中</em>}{st === "done" && <em className="g">終了</em>}</h2>
                                <p>{t.sub}</p>
                                <span className={"pd" + (t.period ? "" : " tbd")}>{t.period ?? "日程は調整中"}</span>
                            </div>
                        </article>
                    ); })}
                </div>
            </div>

            {zoom?.img && <div className="tn-ov" onClick={() => setZoom(null)}><img src={zoom.img} alt={`${zoom.name}のポスター`} /><button aria-label="閉じる">×</button></div>}

            <div className="tn-nav">
                <div className="band" />
                {[
                    { key: "home", label: "ホーム", href: "/home" },
                    { key: "ranking", label: "ランキング", href: "/ranking" },
                    { key: "house", label: "おうち", href: "/mypage" },
                    { key: "menu", label: "メニュー", href: "/menu" },
                ].map((t) => (
                    <button key={t.href} onClick={() => router.push(t.href)}>
                        {t.key === "home" && <img src="/home/nav_home_active.webp" alt="" style={{ height: 46, marginBottom: -2, filter: "drop-shadow(0 3px 5px rgba(30,40,90,.4))" }} />}
                        {t.key === "ranking" && <img src="/home/nav_trophy.webp" alt="" style={{ height: 34 }} />}
                        {t.key === "house" && <img src="/home/nav_house.webp" alt="" style={{ height: 30 }} />}
                        {t.key === "menu" && <div style={{ fontSize: 20, lineHeight: "30px" }}>☰</div>}
                        <div className="lbl">{t.label}</div>
                    </button>
                ))}
            </div>
        </main>
    );
}

const CSS = `
.tn-root{position:relative;min-height:100vh;background:#eaf2fd;padding:0 0 120px;color:#19356A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.tn-root::before{content:"";position:fixed;inset:0;background:url(/home/bg_mobile.webp) center top/cover no-repeat;z-index:0;pointer-events:none}
@media(min-width:900px){.tn-root::before{background-image:url(/home/bg_pc.webp)}}
.tn-col{position:relative;z-index:1;max-width:1040px;margin:0 auto;padding:12px 12px 0;display:grid;gap:12px;box-sizing:border-box}
.tn-back{justify-self:start;border:2px solid #D4A63C;background:rgba(255,255,255,.93);color:#2455B8;font-weight:900;border-radius:999px;padding:6px 14px;cursor:pointer;font-size:13px;font-family:inherit}
.tn-title{position:relative;width:min(100%,460px);margin:-2px auto 0;aspect-ratio:1200/321}
.tn-title img{position:absolute;inset:0;width:100%;height:100%}
.tn-title div{position:absolute;inset:27% 12% 14%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 2px 3px rgba(8,22,66,.6)}
.tn-title small{font-size:clamp(7.5px,2vw,10px);font-weight:800;letter-spacing:.2em;line-height:1.1}
.tn-title h1{margin:0;font-size:clamp(17px,5.2vw,25px);font-weight:900;letter-spacing:.06em;line-height:1.2;white-space:nowrap}
.tn-lead{margin:-4px auto 0;background:rgba(255,252,242,.94);border:1.5px solid #ead9a8;border-radius:16px;padding:6px 16px;font-size:12.5px;font-weight:800;color:#44506e;line-height:1.6;text-align:center}
.tn-grid{display:grid;grid-template-columns:1fr;gap:12px}
@media(min-width:620px){.tn-grid{grid-template-columns:repeat(2,1fr)}}
@media(min-width:940px){.tn-grid{grid-template-columns:repeat(3,1fr)}}
.tn-card{display:grid;grid-template-columns:112px 1fr;gap:12px;align-items:center;background:linear-gradient(180deg,#fffefa,#FFFCF2 60%,#fbf4e2);border:2.5px solid #e6cf8f;border-radius:20px;padding:10px;box-shadow:0 0 0 1px rgba(255,255,255,.9) inset,0 4px 0 rgba(160,125,45,.2),0 10px 22px rgba(30,60,130,.14)}
.tn-card.on{border-color:#D4A63C;border-width:3px;box-shadow:0 0 0 3px rgba(245,220,145,.7),0 4px 0 rgba(160,125,45,.25),0 10px 22px rgba(30,60,130,.18)}
.tn-card .ps{display:block;width:112px;aspect-ratio:1200/1312;border-radius:12px;overflow:hidden;border:2px solid #D4A63C;padding:0;background:#fff;cursor:pointer;box-shadow:0 3px 8px rgba(20,40,94,.25)}
.tn-card .ps img{display:block;width:100%;height:100%;object-fit:cover;object-position:center top}
.tn-card .ps.none{cursor:default;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;padding:6px;box-sizing:border-box;background:linear-gradient(180deg,#4285E8,#2455B8 55%,#1a3f8e);color:#fff;box-shadow:inset 0 0 0 2px rgba(245,220,145,.55),0 3px 8px rgba(20,40,94,.25)}
.tn-card .ps.none span{font-size:11px;font-weight:900;color:#F5DC91;letter-spacing:.14em}
.tn-card .ps.none b{font-size:14px;font-weight:900;line-height:1.25;letter-spacing:.03em;text-shadow:0 2px 3px rgba(8,22,66,.5);word-break:break-word}
.tn-card .ps.none small{font-size:9px;font-weight:800;color:#dbe7ff}
.tn-card .bd{min-width:0}
.tn-card h2{margin:0 0 4px;font-size:17px;font-weight:900;color:#2455B8;display:flex;align-items:center;gap:6px;flex-wrap:wrap;line-height:1.3}
.tn-card h2 em{font-style:normal;font-size:11px;font-weight:900;background:linear-gradient(180deg,#F5DC91,#D4A63C);color:#3d2a00;border-radius:999px;padding:2px 9px}
.tn-card h2 em.g{background:#eef1f7;color:#66728e}
.tn-card p{margin:0 0 8px;font-size:12.5px;font-weight:800;color:#44506e;line-height:1.55}
.tn-card .pd{display:inline-block;background:linear-gradient(180deg,#fff6d8,#f3dc95);border:1.5px solid #D4A63C;border-radius:999px;padding:2px 11px;font-size:12px;font-weight:900;color:#6e4a00}
.tn-card .pd.tbd{background:#eef1f7;border-color:#d9dfeb;color:#66728e}
.tn-ov{position:fixed;inset:0;z-index:90;background:rgba(10,20,50,.82);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;cursor:zoom-out}
.tn-ov img{max-width:100%;max-height:100%;border-radius:14px;border:3px solid #D4A63C;box-shadow:0 12px 40px rgba(0,0,0,.5)}
.tn-ov button{position:fixed;right:14px;top:14px;width:42px;height:42px;border-radius:50%;border:2px solid #F5DC91;background:#fff;color:#19356A;font-size:20px;font-weight:900;cursor:pointer}
.tn-nav{position:fixed;left:0;bottom:0;width:100%;max-width:100vw;box-sizing:border-box;z-index:50;display:flex;height:calc(86px + env(safe-area-inset-bottom));padding:0 10px calc(10px + env(safe-area-inset-bottom));overflow:hidden}
.tn-nav .band{position:absolute;inset:6px 8px calc(8px + env(safe-area-inset-bottom));background:url(/home/nav_bar.webp);background-size:100% 100%;pointer-events:none}
.tn-nav button{position:relative;z-index:1;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;padding-bottom:calc(17px + env(safe-area-inset-bottom));background:transparent;border:none;cursor:pointer;color:#fff;text-shadow:0 1px 2px rgba(70,40,10,.7);-webkit-tap-highlight-color:transparent}
.tn-nav .lbl{font-size:10.5px;font-weight:800}
`;
