const $ = (id) => document.getElementById(id);
const SEARCH_FROM = 8; // この件数以上で検索欄を出す

let makers = [];

// 大文字小文字、全角半角、ひらがなカタカナの違いを無視して探す
const normalize = (text) => text.normalize("NFKC").toLowerCase()
  .replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

async function send(message) {
  let result;
  try {
    result = await chrome.runtime.sendMessage(message);
  } catch (error) {
    console.error(error);
  }
  $("error").textContent = result?.ok ? "" : "変更できませんでした。もう一度お試しください。";
  if (result?.ok) {
    makers = result.makers;
    render();
  }
}

function createRow(maker, index) {
  const li = document.createElement("li");
  const name = document.createElement("span");
  name.textContent = maker;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "再表示";
  button.setAttribute("aria-label", `${maker} を再表示`);
  button.addEventListener("click", async () => {
    await send({ type: "show", maker });
    // キーボード操作を続けられるよう、同じ位置の行へ移る
    const buttons = $("list").querySelectorAll("button");
    buttons[Math.min(index, buttons.length - 1)]?.focus({ preventScroll: true });
  });
  li.append(name, button);
  return li;
}

function render() {
  $("count").textContent = makers.length;
  $("footer").hidden = makers.length === 0;
  resetConfirm();

  // 絞り込み中に件数が減っても、検索欄を途中で消さない
  $("search").hidden = makers.length < SEARCH_FROM && !$("query").value;
  const query = normalize($("query").value.trim());

  // 直前に隠したものをすぐ戻せるよう、新しい順に並べる
  const shown = makers.filter((maker) => normalize(maker).includes(query)).reverse();
  $("list").replaceChildren(...shown.map(createRow));
  $("list").hidden = shown.length === 0;
  $("empty").hidden = shown.length > 0;
  $("empty").textContent = makers.length > 0
    ? "見つかりませんでした。"
    : "まだありません。セール一覧の各ソフトにある非表示ボタンを押すと、ここに追加されます。";
}

// 「すべて再表示」は元に戻せないので、2回押しで実行する
function resetConfirm() {
  $("all").classList.remove("confirm");
  $("all").textContent = "すべて再表示";
}
$("all").addEventListener("click", () => {
  if ($("all").classList.contains("confirm")) {
    $("query").value = "";
    send({ type: "showAll" });
    return;
  }
  $("all").classList.add("confirm");
  $("all").textContent = `もう一度押すと${makers.length}件すべて再表示します`;
});
$("all").addEventListener("blur", resetConfirm);

$("query").addEventListener("input", render);

chrome.storage.local.get({ makers: [] }).then((saved) => {
  makers = saved.makers;
  render();
});
