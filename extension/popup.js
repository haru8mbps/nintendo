const $ = (id) => document.getElementById(id);
const MAX_FOUND = 30; // 検索結果を一度に出す数
const FAILED = "変更できませんでした。もう一度お試しください。";

let makers = [];
let majors = [];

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
  $("error").textContent = result?.ok ? "" : FAILED;
  if (result?.ok) {
    makers = result.makers ?? makers;
    majors = result.majors ?? majors;
    render();
  }
}

// 非表示リストと主要メーカーの一覧は、同じ形で表示する
const HIDDEN = {
  list: "list", query: "query", note: "note", get: () => makers,
  add: "hide", addLabel: "非表示にする", remove: "show", removeLabel: "再表示する",
};
const MAJOR = {
  list: "majorList", query: "majorQuery", note: "majorNote", get: () => majors,
  add: "addMajor", addLabel: "主要メーカーに加える", remove: "removeMajor", removeLabel: "主要メーカーから外す",
};

// 登録済みのメーカーを並べる。検索中は、まだ登録していないメーカーも候補として出す
function renderList(kind, registered) {
  const text = $(kind.query).value.trim();
  const query = normalize(text);
  let shown = registered;
  let note = "";
  if (query) {
    const rank = (maker) => {
      const name = normalize(maker);
      return name === query ? 0 : name.startsWith(query) ? 1 : 2;
    };
    const found = [...new Set([...registered, ...ALL_MAKERS])]
      .filter((maker) => normalize(maker).includes(query))
      .sort((a, b) => rank(a) - rank(b));
    shown = found.slice(0, MAX_FOUND);
    if (found.length > MAX_FOUND) note = `${found.length}件のうち${MAX_FOUND}件を表示しています。`;
    if (found.length === 0) {
      shown = [text];
      note = "候補にない名前です。任天堂のサイトと同じ表記なら、このまま追加できます。";
    }
  }
  $(kind.note).textContent = note;
  $(kind.list).replaceChildren(...shown.map((maker, index) => createChip(kind, maker, index)));
}

function createChip(kind, maker, index) {
  const isRegistered = kind.get().includes(maker);
  const li = document.createElement("li");
  li.classList.toggle("candidate", !isRegistered);
  const name = document.createElement("span");
  name.textContent = maker;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = isRegistered ? "×" : "＋";
  button.title = isRegistered ? kind.removeLabel : kind.addLabel;
  button.setAttribute("aria-label", `${maker}：${button.title}`);
  button.addEventListener("click", async () => {
    await send({ type: isRegistered ? kind.remove : kind.add, maker });
    // キーボード操作を続けられるよう、同じ位置のボタンへ移る
    const buttons = $(kind.list).querySelectorAll("button");
    buttons[Math.min(index, buttons.length - 1)]?.focus({ preventScroll: true });
  });
  li.append(name, button);
  return li;
}

function render() {
  $("count").textContent = makers.length;
  // 直前に隠したものをすぐ戻せるよう、新しい順に並べる
  renderList(HIDDEN, [...makers].reverse());
  $("list").hidden = $("list").children.length === 0;
  $("empty").hidden = !$("list").hidden;

  $("majorCount").textContent = majors.length;
  $("resetMajors").hidden = isSameList(majors, DEFAULT_MAJORS);
  renderList(MAJOR, majors);
}

// 一覧をまとめて変える操作は、2回押しで実行する
function confirmTwice(button, getMessage, action) {
  const label = button.textContent;
  const reset = () => {
    button.classList.remove("confirm");
    button.textContent = label;
  };
  button.addEventListener("click", () => {
    if (button.classList.contains("confirm")) {
      reset();
      action();
      return;
    }
    button.classList.add("confirm");
    button.textContent = getMessage();
  });
  button.addEventListener("blur", reset);
}
confirmTwice($("resetMajors"), () => "もう一度押すと初期のリストに戻します", () => send({ type: "resetMajors" }));

$("query").addEventListener("input", render);
$("majorQuery").addEventListener("input", render);

$("export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ makers, majors }, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `maker-hider-${new Date().toLocaleDateString("sv-SE")}.json`; // 2026-01-31 の形
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
$("import").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("import.html") }));

// 一覧の開閉は、次に開いたときも同じにする。一度に開くのは片方だけ
const sections = [...document.querySelectorAll("details")];
const opened = localStorage.getItem("openedList") ?? "list";
for (const details of sections) {
  const { id } = details.querySelector(".chips");
  details.open = id === opened;
  details.addEventListener("toggle", () => {
    if (details.open) for (const other of sections) if (other !== details) other.open = false;
    const current = sections.find((d) => d.open);
    localStorage.setItem("openedList", current ? current.querySelector(".chips").id : "");
  });
}

// スイッチの id は、保存する設定の名前と同じ
for (const id of ["majorOnly", "hideOn"]) {
  $(id).addEventListener("change", async () => {
    const { checked } = $(id);
    render();
    try {
      await chrome.storage.local.set({ [id]: checked });
      $("error").textContent = "";
    } catch (error) {
      console.error(error);
      $(id).checked = !checked;
      render();
      $("error").textContent = FAILED;
    }
  });
}

loadSettings().then((saved) => {
  makers = saved.makers;
  majors = saved.majors;
  $("majorOnly").checked = saved.majorOnly;
  $("hideOn").checked = saved.hideOn;
  render();
});
