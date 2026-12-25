// 設定変更に伴う読み直しで、見ていた位置を保つ（content.js と store.js の共通処理）

const SCROLL_KEY = "makerHiderScroll";

function reloadKeepingScroll() {
  sessionStorage.setItem(SCROLL_KEY, String(scrollY));
  location.reload();
}

// 一覧が描画されたら呼ぶ。描画直後は一覧がまだ伸びて位置がずれるため、
// 落ち着くまで合わせ続ける（ユーザーが操作したらやめる）
function restoreScroll(duration = 2000) {
  const saved = sessionStorage.getItem(SCROLL_KEY);
  if (saved === null) return;
  sessionStorage.removeItem(SCROLL_KEY);

  const align = () => scrollTo({ top: Number(saved), behavior: "instant" });
  const timer = setInterval(align, 50);
  const events = ["wheel", "touchstart", "pointerdown", "keydown"];
  const stop = () => {
    clearInterval(timer);
    for (const type of events) removeEventListener(type, stop, true);
  };
  for (const type of events) addEventListener(type, stop, { capture: true, passive: true });
  setTimeout(stop, duration);
  align();
}
