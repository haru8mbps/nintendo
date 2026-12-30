// 表示の条件（非表示メーカーと「主要メーカーだけ」）。background.js も含めた共通処理

// 主要メーカーの初期リスト。利用者が増減すると、保存した一覧（majors）が代わりに使われる
// 名前は任天堂のサイトでの表記に合わせる（完全に一致したものだけが対象になる）
const DEFAULT_MAJORS = [
  // 国内
  "任天堂", "ポケモン", "アークシステムワークス", "アイディアファクトリー", "アクワイア", "アトラス",
  "アニプレックス", "イマジニア", "インティ・クリエイツ", "SNK", "カプコン", "KADOKAWA",
  "ガンホー・オンライン・エンターテイメント", "クラウディッドレパードエンタテインメント",
  "コーエーテクモゲームス", "KONAMI", "コロプラ", "サイバーコネクトツー", "Cygames", "集英社ゲームズ",
  "スクウェア・エニックス", "スパイク・チュンソフト", "セガ", "タイトー", "タカラトミー",
  "ディースリー・パブリッシャー", "日本一ソフトウェア", "日本ファルコム", "ハムスター",
  "バンダイナムコエンターテインメント", "ブシロード", "プラチナゲームズ", "フリュー", "フロム・ソフトウェア",
  "マーベラス", "MAGES.", "レベルファイブ", "アートディンク", "株式会社アートディンク", "アクアプラス",
  "エムツー", "カイロソフト", "グラスホッパー・マニファクチュア", "ケムコ", "ゲームフリーク", "講談社",
  "サクセス", "サンソフト", "ジー・モード", "シティコネクション", "小学館", "スティング", "タカラトミーアーツ",
  "(株)タカラトミーアーツ", "D4エンタープライズ", "DMM GAMES", "ニトロプラス", "ハピネット", "PLAYISM",
  "ブロッコリー", "ポケットペア",
  // 国内（同じ会社の別表記・連名）
  "発売元：ポケモン／販売元：任天堂", "ソフト：任天堂  / 絵本：小学館", "Mojang AB/日本マイクロソフト",
  // 海外
  "2K", "Activision", "Blizzard Entertainment", "CD PROJEKT RED", "エレクトロニック・アーツ", "Epic Games",
  "Microsoft Studios", "Mojang/日本マイクロソフト", "PlayStation Publishing", "ROCKSTAR GAMES",
  "テイクツー・インタラクティブ・ジャパン", "THQ Nordic", "THQ Nordic ジャパン", "ユービーアイソフト",
  "ベセスダ・ソフトワークス", "ワーナー", "WB Games", "11 bit studios", "505 Games", "Annapurna Interactive",
  "Atari", "Bloober Team", "Coffee Stain", "ConcernedApe", "コードマスターズ", "Devolver Digital",
  "Disney Electronic Content", "Gearbox Publishing", "Hello Games", "Innersloth", "IO Interactive",
  "Klei Entertainment", "KRAFTON", "Larian Studios", "マイルストーン", "Nacon", "NEOWIZ", "NetEase Games",
  "NEXON", "Owlcat Games", "Paradox Interactive", "PLAION", "Playdead", "QUANTIC DREAM", "Raw Fury",
  "Remedy Entertainment", "SHIFT UP", "StudioMDHR", "Supergiant Games", "Team Cherry", "Team17", "Techland",
  "Tencent Games", "thatgamecompany", "Valve Corporation", "WayForward", "ZA/UM",
];

// 保存されている設定そのもの
const loadSettings = () => chrome.storage.local.get({
  makers: [], // 非表示メーカー
  hideOn: true, // 非表示メーカーを隠すか
  majors: DEFAULT_MAJORS, // 主要メーカー
  majorOnly: false, // 主要メーカーだけを表示するか
});

// 設定から決まる、一覧に使う条件。makers: 隠すメーカー、only: これだけを表示する（null なら制限なし）
const NO_FILTER = { hideOn: true, makers: [], only: null };

async function loadFilter() {
  const { makers, hideOn, majors, majorOnly } = await loadSettings();
  return { hideOn, makers: hideOn ? makers : [], only: majorOnly ? majors : null };
}

const isHidden = (filter, maker) =>
  filter.makers.includes(maker) || (filter.only !== null && !filter.only.includes(maker));

const isSameList = (a, b) => a.length === b.length && a.every((m) => b.includes(m));

// 一覧の表示が同じになるか
const isSameFilter = (a, b) =>
  a.hideOn === b.hideOn && isSameList(a.makers, b.makers)
  && (a.only === null || b.only === null ? a.only === b.only : isSameList(a.only, b.only));
