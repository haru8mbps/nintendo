// 各カードに「非表示」ボタンを付け、一覧が変わったらページを読み直す。

const LIST = ".nc3-as-result__listContainer";
const ITEM = ".nc3-as-result__listItem";

let makers = null; // このページを表示した時点の非表示メーカー

const nameOf = (item) => item.querySelector(".nc3-c-softCard__company")?.textContent.trim() ?? "";

function decorate() {
  if (!makers) return;
  for (const item of document.querySelectorAll(`${LIST} ${ITEM}`)) {
    const maker = nameOf(item);
    if (!maker) continue;
    // 通常は検索の時点で除外済み。サイト側の変更で効かなくなったときの保険
    item.classList.toggle("maker-hider-hidden", makers.includes(maker));

    if (item.querySelector(".maker-hider-button")) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "maker-hider-button";
    button.textContent = "非表示";
    button.title = `「${maker}」を非表示にする`;
    button.addEventListener("click", (event) => {
      // カード全体がリンクなので、詳細ページへ移動しないようにする
      event.preventDefault();
      event.stopPropagation();
      hide(maker, button);
    });
    item.querySelector(".nc3-c-softCard__company").after(button);
  }
}

async function hide(maker, button) {
  button.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({ type: "hide", maker });
    if (!result?.ok) throw new Error(result?.error);
    // 読み直しは storage.onChanged が行う
  } catch (error) {
    console.error("[メーカー非表示]", error);
    button.disabled = false;
    button.textContent = "失敗";
  }
}

// 非表示にした結果ページ数が減り、今のページが存在しなくなったら最後のページへ移る
function leaveMissingPage() {
  if (!document.querySelector(".nc3-as-result__list.is-notFound")) return;
  const url = new URL(location.href);
  const last = Number(document.querySelector(".nc3-c-pagination__numAll")?.textContent);
  if (!(last > 0 && Number(url.searchParams.get("spage")) > last)) return;
  url.searchParams.set("spage", String(last));
  location.replace(url);
}

const isSame = (a, b) => a.length === b.length && a.every((m) => b.includes(m));
const load = async () => (await chrome.storage.local.get({ makers: [] })).makers;

async function reloadIfChanged() {
  if (makers && !isSame(makers, await load())) reloadKeepingScroll();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.makers) reloadIfChanged();
});

// 「戻る」で以前の画面がそのまま復元されたとき、その間の変更を反映する
addEventListener("pageshow", (event) => {
  if (event.persisted) reloadIfChanged();
});

new MutationObserver(() => {
  decorate();
  if (document.querySelector(`${LIST} ${ITEM}`)) restoreScroll();
  leaveMissingPage();
}).observe(document, { childList: true, subtree: true });

// 読み込みに失敗しても一覧自体は表示されるよう、そのときは空の一覧を渡す
load().catch((error) => {
  console.error("[メーカー非表示]", error);
  return [];
}).then((list) => {
  makers = list;
  document.dispatchEvent(new CustomEvent("maker-hider-list", { detail: JSON.stringify(list) }));
  decorate();
});
