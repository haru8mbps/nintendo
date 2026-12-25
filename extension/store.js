// Nintendo Store のセール一覧（isSale=true）で、非表示メーカーの商品を隠す。
// 空いた分の補充は store-page.js が行う。ここでは補充が届くまでの間も含めて画面上で隠す。

const TILE = '[data-testid="ProductList_ProductTile"]';
const makerOf = new Map(); // 商品ID → メーカー名
let makers = null;
let ready = false;
let changed = false; // このページを開いた後に設定が変わったか

const style = document.createElement("style");
const idOf = (tile) => tile.querySelector("a[id]")?.id.match(/^ProductList_ProductTile_(.+)_Link$/)?.[1];

// メーカーを指定した絞り込みは、本人がそのメーカーを見たい場合なので対象外
function isSaleList() {
  const params = new URLSearchParams(location.search);
  return location.pathname.startsWith("/list/") && params.get("isSale") === "true" && !params.has("manufacturerName");
}

function refresh() {
  if (!makers) return;
  const active = isSaleList();

  // 設定が変わったら、補充し直すために読み直す。別のページにいる間の変更は、一覧に戻ったときに反映する
  if (active && changed) {
    changed = false;
    reloadKeepingScroll();
    return;
  }

  // Reactが管理する要素は書き換えず、スタイルだけで隠す
  const hidden = active ? [...makerOf].filter(([, maker]) => makers.includes(maker)) : [];
  const css = hidden
    .map(([id]) => `${TILE}:has(> a[id="ProductList_ProductTile_${CSS.escape(id)}_Link"]){display:none!important}`)
    .join("\n");
  if (style.textContent !== css) style.textContent = css;
  if (!style.isConnected) document.documentElement.append(style);

  if (!ready) return;
  if (active) restoreScroll(5000); // 補充が届くまで数秒かかることがある
  for (const tile of document.querySelectorAll(TILE)) {
    const maker = active ? makerOf.get(idOf(tile)) : undefined;
    let row = tile.querySelector(".maker-hider-row");
    if (!maker) {
      row?.remove();
      continue;
    }
    if (!row) row = createRow(tile);
    const [name, button] = row.children;
    // 同じ枠が別の商品に使い回されることがあるため、毎回合わせる
    if (button.dataset.maker !== maker) {
      button.dataset.maker = maker;
      name.textContent = maker;
      button.textContent = "非表示";
      button.title = `「${maker}」を非表示にする`;
    }
  }
}

// ストアの画面にはメーカー名が出ないので、名前とボタンを並べた行を足す
function createRow(tile) {
  const row = document.createElement("div");
  row.className = "maker-hider-row";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "maker-hider-button";
  button.addEventListener("click", hide);
  row.append(document.createElement("span"), button);
  tile.append(row);
  return row;
}

async function hide(event) {
  const button = event.currentTarget;
  try {
    const result = await chrome.runtime.sendMessage({ type: "hide", maker: button.dataset.maker });
    if (!result?.ok) throw new Error(result?.error);
  } catch (error) {
    console.error("[メーカー非表示]", error);
    button.textContent = "失敗";
  }
}

document.addEventListener("maker-hider-products", (event) => {
  for (const [id, maker] of Object.entries(JSON.parse(event.detail))) makerOf.set(id, maker);
  refresh();
});
document.addEventListener("maker-hider-ready", () => {
  ready = true;
  refresh();
});

// 非表示の結果なくなったページを開いていたら、最後のページへ移る
document.addEventListener("maker-hider-last-page", (event) => {
  const url = new URL(location.href);
  url.searchParams.set("page", JSON.parse(event.detail));
  location.replace(url);
});

const isSame = (a, b) => a.length === b.length && a.every((m) => b.includes(m));

async function load() {
  let list = [];
  try {
    list = (await chrome.storage.local.get({ makers: [] })).makers;
  } catch (error) {
    console.error("[メーカー非表示]", error);
  }
  if (makers && !isSame(makers, list)) changed = true;
  makers = list;
  document.dispatchEvent(new CustomEvent("maker-hider-list", { detail: JSON.stringify(list) }));
  refresh();
}
chrome.storage.onChanged.addListener(load);
addEventListener("pageshow", (event) => { if (event.persisted) load(); });
load();

new MutationObserver(refresh).observe(document, {
  childList: true, subtree: true, attributes: true, attributeFilter: ["id"],
});
