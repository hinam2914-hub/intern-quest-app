// SKILL WORLD 2.0（入社〜キャリアアドバイザー）の道の定義。表示専用。
// ここに並べた順に、地図の下から上へマスを置く。判定できるのは course / test / challenge のみ。
// practice / ca / skill は記録の仕組みがまだ無いため「準備中」と表示する（達成扱いにはしない）。

export type TierKey = "rookie" | "player" | "manager" | "admin" | "ca";
export type NodeKind = "course" | "contents" | "test" | "challenge" | "practice" | "ca";
export type RouteNode = {
    id: string; kind: NodeKind; title: string; note: string;
    course?: string;                 // course: contents.course_code
    contentTitles?: string[];        // contents: 個別の教材（題名で特定）
    flag?: string; script?: string;  // test: profiles の合格フラグ／script_test_progress の列
    href?: string;                   // 押したときの行き先
    challenge?: string;              // challenge: challenges.title
    dept?: DeptKey | "center";       // 島のどの地区に置くか
};
export type DeptKey = "sales" | "work" | "comm" | "human" | "think" | "mgmt" | "ai";
export type Tier = { key: TierKey; name: string; en: string; lead: string; field: string; nodes: RouteNode[] };

/** マスを置く地区（島の絵の建物に合わせる） */
const AT: Record<string, DeptKey | "center"> = {"r_s1": "center", "r_s2": "work", "r_t1": "comm", "r_t2": "sales", "r_p1": "sales", "r_c1": "think", "r_c2": "human", "r_c3": "comm", "p_s3": "work", "p_s4": "sales", "p_s5": "think", "p_t1": "think", "p_p1": "sales", "p_p2": "sales", "p_p3": "work", "p_c1": "think", "p_c2": "human", "p_c3": "human", "p_c4": "human", "p_c5": "comm", "p_a": "ai", "p_c6": "ai", "m_s6": "human", "m_k": "mgmt", "m_t1": "mgmt", "m_t2": "think", "m_t3": "think", "m_p1": "sales", "m_p2": "comm", "m_p3": "sales", "m_c1": "ai", "m_c2": "comm", "m_c3": "human", "m_c4": "human", "a_t1": "mgmt", "a_p1": "mgmt", "a_p2": "work", "a_c1": "human"};
const T = (id: string, title: string, flag: string, href: string, note: string, script?: string): RouteNode => ({ id, kind: "test", title, flag, href, note, script, dept: AT[id] });
const C = (id: string, challenge: string, note: string): RouteNode => ({ id, kind: "challenge", title: challenge, challenge, note, href: "/challenge", dept: AT[id] });
const P = (id: string, title: string, note: string): RouteNode => ({ id, kind: "practice", title, note, dept: AT[id] });

export const TIERS: Tier[] = [
    {
        key: "rookie", name: "新人", en: "ROOKIE", lead: "社会人としての土台をつくる", field: "/world/sw2/field_rookie.webp",
        nodes: [
            { id: "r_s1", kind: "course", title: "はじめの必修", course: "s1", note: "仕事への向き合い方の土台", dept: AT["r_s1"] },
            { id: "r_s2", kind: "course", title: "社会人の当たり前", course: "s2", note: "挨拶・言葉遣い・敬語・報連相", dept: AT["r_s2"] },
            T("r_t1", "常識・デリカシーテスト", "common_sense_passed", "/tests/common-sense", "合格するとクリア"),
            T("r_t2", "スクリプトテスト／営業テスト", "sales_passed", "/tests", "IPはスクリプトテスト①、CBは営業テストに合格", "test1_passed"),
            P("r_p1", "ロープレ 通算3回", "相手を決めてロープレをする"),
            C("r_c1", "今の悩みを言語化する", "頭の中を言葉にする"),
            C("r_c2", "自分の強みを10個書く", "自分を知る"),
            C("r_c3", "上司と1対1でご飯行く", "現実で話す"),
        ],
    },
    {
        key: "player", name: "プレイヤー", en: "PLAYER", lead: "自分で成果を出せるようになる", field: "/world/sw2/field_player.webp",
        nodes: [
            { id: "p_s3", kind: "course", title: "社会人基礎", course: "s3", note: "人間関係・議事録・資料", dept: AT["p_s3"] },
            { id: "p_s4", kind: "course", title: "営業の基本", course: "s4", note: "基本・実践・心構え", dept: AT["p_s4"] },
            { id: "p_s5", kind: "course", title: "思考法・仕事術", course: "s5", note: "時間・目的と手段・PDCA・言語化", dept: AT["p_s5"] },
            T("p_t1", "本質思考テスト", "essence_thinking_passed", "/tests/essence-thinking", "合格するとクリア"),
            P("p_p1", "ロープレ 通算10回", "回数を重ねる"),
            P("p_p2", "録音FB 通算3回", "録音を聞いてもらい、FBをもらう"),
            P("p_p3", "議事録と文章を出す", "実際に書いたものを出して合格をもらう"),
            C("p_c1", "1年後の理想の自分を書く", "先を決める"),
            C("p_c2", "将来やりたいことを10個書く", "先を決める"),
            C("p_c3", "収支を記録する", "お金の基本"),
            C("p_c4", "未来の理想年収を書き出す", "お金の基本"),
            C("p_c5", "初対面とご飯行く", "現実で話す"),
            { id: "p_a", kind: "course", title: "AI・スキル", course: "a", note: "AIを仕事で使う入口", dept: AT["p_a"] },
            C("p_c6", "AI授業 Lv.1 受講", "AIの道"),
        ],
    },
    {
        key: "manager", name: "マネージャー", en: "MANAGER", lead: "人を育て、チームで成果を出す", field: "/world/sw2/field_manager.webp",
        nodes: [
            { id: "m_s6", kind: "course", title: "マインド", course: "s6", note: "姿勢・量と努力・立て直し方", dept: AT["m_s6"] },
            { id: "m_k", kind: "contents", title: "人を育てる2本", contentTitles: ["ワールドトリガーに学ぶ人材育成術", "「笑顔で肯定し、笑顔で見捨てる上司」が令和のマネジメント！？上司は部下に平等に接するべきなのか。"], note: "育成とマネジメントの考え方", dept: AT["m_k"] },
            T("m_t1", "メンターテスト", "mentor_passed", "/tests/mentor", "合格するとクリア"),
            T("m_t2", "長期思考テスト", "long_term_thinking_passed", "/tests/long-term-thinking", "合格するとクリア"),
            T("m_t3", "利益思考テスト", "profit_thinking_passed", "/tests/profit-thinking", "合格するとクリア"),
            P("m_p1", "録音FB 通算5回", "FBをもらい続ける"),
            P("m_p2", "FBを10件返す", "人の成長を手伝う"),
            P("m_p3", "後輩のロープレ相手をする", "教える側に回る"),
            C("m_c1", "AI授業 Lv.2 講師", "教える"),
            C("m_c2", "依頼される人間になる", "信頼の証"),
            C("m_c3", "自分の美学を言語化する", "自分の軸"),
            C("m_c4", "20年後の理想の自分を書く", "長い目で考える"),
        ],
    },
    {
        key: "admin", name: "管理者", en: "ADMIN", lead: "仕組みをつくり、次の人を育てる", field: "/world/sw2/field_admin.webp",
        nodes: [
            T("a_t1", "マネージャーテスト", "manager_certified", "/manager-test", "合格するとクリア"),
            P("a_p1", "研修を1回実施する", "自分で研修をする"),
            P("a_p2", "手順書を出す", "自分の仕事を、他の人ができる形にする"),
            C("a_c1", "兼務する", "役割を広げる"),
        ],
    },
    {
        key: "ca", name: "CAへの道", en: "CAREER ADVISOR", lead: "学生の就活を、内定承諾まで支援できる人になる", field: "/world/sw2/field_ca.webp",
        nodes: [
            { id: "ca_b", kind: "course", title: "就活・キャリア", course: "b", note: "就活市場・軸・自己分析・ES" },
            { id: "ca_01", kind: "ca", title: "Lv.01 自己紹介", note: "経歴・実績・CAをやる理由を伝えられる" },
            { id: "ca_02", kind: "ca", title: "Lv.02 サービス説明", note: "自社を利用するメリットを説明できる" },
            { id: "ca_03", kind: "ca", title: "Lv.03 初回面談", note: "必要な情報を漏れなく回収できる" },
            { id: "ca_04", kind: "ca", title: "Lv.04 学生理解", note: "顕在ニーズから潜在ニーズを深掘りできる" },
            { id: "ca_05", kind: "ca", title: "Lv.05 軸作り", note: "学生の将来像と企業選びの軸を言語化できる" },
            { id: "ca_06", kind: "ca", title: "Lv.06 業界理解", note: "主要業界の構造・特徴・職種を説明できる" },
            { id: "ca_07", kind: "ca", title: "Lv.07 企業理解", note: "主力求人10社を比較して説明できる" },
            { id: "ca_08", kind: "ca", title: "Lv.08 マッチング", note: "学生に合う企業を理由付きで選定できる" },
            { id: "ca_09", kind: "ca", title: "Lv.09 求人提案", note: "学生の納得を得て応募につなげられる" },
            { id: "ca_10", kind: "ca", title: "Lv.10 選考対策", note: "ガクチカ・志望動機・面接を改善できる" },
            { id: "ca_11", kind: "ca", title: "Lv.11 学生管理", note: "複数学生の選考進捗を管理できる" },
            { id: "ca_12", kind: "ca", title: "Lv.12 意思決定支援", note: "内定比較から本人が納得した承諾まで支援できる" },
        ],
    },
];

export const DEPTS: { key: DeptKey; name: string }[] = [
    { key: "sales", name: "営業力" }, { key: "work", name: "実務力" }, { key: "comm", name: "コミュ力" }, { key: "human", name: "人間力" },
    { key: "think", name: "思考力" }, { key: "mgmt", name: "マネジメント" }, { key: "ai", name: "AI" },
];
/** 部門×段階のスキル（確定案の59個）。[スキル名, やること] */
export const DEPT_SKILLS: Record<DeptKey, Record<Exclude<TierKey, "ca">, [string, string][]>> = {
    sales: {
        rookie: [["スクリプトを覚える", "スクリプトテストに合格する"], ["ロープレを重ねる", "決めた回数のロープレをこなす"], ["聞いてメモを取る", "研修や同行で取ったメモを出す"]],
        player: [["初獲得", "初めての獲得を1件"], ["切り返す", "断り文句への切り返しをロープレで通す"], ["数字で話す", "自分の実績を件数・率・前月比で報告する"]],
        manager: [["ロープレを見てFBする", "人のロープレにFBを返す"]],
        admin: [["営業の型を残す", "自分の勝ちパターンを資料にして共有する"]],
    },
    work: {
        rookie: [["レスの仕方", "返信の速さ、既読で終わらせない、結論から返す"], ["上司への言葉遣い", "敬語、依頼・お礼・お詫びの言い方"], ["報連相", "実際に送った報告・連絡・相談を1つずつ出す"]],
        player: [["文章の書き方", "結論→理由→具体例の順で書いた文章を出す"], ["ビジネスメール", "件名・宛名・用件・締めがそろったメールを出す"], ["議事録", "実際のMTGの議事録を出す"], ["ミスの対応", "ミスに気づいたときの報告の順番と再発防止"]],
        manager: [["報告書・資料", "業務報告書か提案資料を1本仕上げる"]],
        admin: [["手順を残す", "自分の仕事を、他の人ができる手順書にする"]],
    },
    comm: {
        rookie: [["自己紹介を整える", "プロフィールを入れる"], ["あいさつ・名乗り・相づち", "気をつけることを学び、メンターと実際に話す"], ["感謝を伝える", "サンキューを送る"]],
        player: [["聞く力", "相手の話を要約して返す会話を実際にする"], ["初対面で話す", "イベントに参加して話す"], ["FBをもらいに行く", "見てほしい点を書いてFBを依頼する"]],
        manager: [["言いにくいことを伝える", "指摘やお願いを、相手に実際に伝える"], ["FBを返す", "人のFB依頼に返す"]],
        admin: [["場を回す", "MTGやイベントの進行役をする"]],
    },
    human: {
        rookie: [["予定はその場でカレンダーへ", "シフト・MTG・締切を入れたカレンダーを見せる"], ["ロードマップを書く", "自分のロードマップを記入する"], ["ライフチャレンジに挑む", "ライフチャレンジを1つ達成する"]],
        player: [["締切から逆算する", "提出日と着手日の両方を予定に入れる"], ["25日に来月の目標を立てる", "25日〜月末のあいだに来月の目標を出す"], ["月末に業務報告書を書く", "締切より前に業務報告書を出す"], ["お金の基本", "給料の見方、税金、貯め方の基本"]],
        manager: [["3か月続ける", "目標と業務報告書を3か月連続で期限内に出す"]],
        admin: [["経験を就活の言葉にする", "ESを書き、ここでの経験を自分の言葉で説明する"]],
    },
    think: {
        rookie: [["毎日ふり返る", "日報を続けて出す"], ["「なぜ？」を1つ書く", "うまくいった・いかなかった理由を記録する"]],
        player: [["仮説を立てて試す", "やり方を1つ決めて試す"], ["ふり返って直す", "試した結果をふり返り、次を変える"], ["事実と感情を分ける", "日報に事実・解釈・次の行動を分けて書く"]],
        manager: [["人に説明できる", "自分のやり方を後輩に教え、伝わったか確認してもらう"], ["問題を分けて考える", "課題を原因・打ち手・優先順位に分けて書く"]],
        admin: [["仕組みで考える", "個人の頑張りではなく、仕組みの改善案を1つ出す"]],
    },
    mgmt: {
        rookie: [["仕事の4段階を知る", "4つの役割の違いと、上がると何が変わるかを学ぶ"]],
        player: [["後輩に1つ教える", "自分ができることを後輩に教える"], ["クエストを出す", "クエストを発行する"]],
        manager: [["メンバーの段取りを見る", "メンバーの目標と報告が出ているかを確認し、声をかける"], ["1対1で話を聞く", "メンバーと1対1の面談をして、内容を記録する"], ["仲間を増やす", "リファラルで1人採用する"]],
        admin: [["人を育てきる", "担当したメンバーが成果を出す"], ["研修をする", "研修を1回、自分で実施する"]],
    },
    ai: {
        rookie: [["AIに聞いてみる", "質問の仕方の基本を学ぶ"], ["入れてはいけない情報", "個人情報・顧客情報・社外秘の扱いを学ぶ"]],
        player: [["AIで文章を直す", "直す前と直した後を出す"], ["AIで試す", "AIを使った実験をする"], ["AIで下書きを作る", "議事録や資料の下書きをAIで作り、自分で仕上げる"]],
        manager: [["AIで仕事を速くする", "AIを使った実験で「良くなった」を出す"], ["使い方を共有する", "自分の使い方をチームに共有する"]],
        admin: [["仕事の流れに組み込む", "チームの決まった作業を1つ、AIを使う手順に変える"]],
    },
};
