// 非表示メーカーと主要メーカーの保存、アイコンの色の切り替えを担当する。検索への反映は page.js などが行う。
importScripts("filter.js");

// 連続操作で更新が前後しないよう、1件ずつ順番に処理する
let queue = Promise.resolve();

// extra は一緒に保存する値
function update(key, change, extra = {}) {
  const run = queue.then(async () => {
    const before = (await loadSettings())[key];
    const after = change(before);
    await chrome.storage.local.set({ [key]: after, ...extra });
    return { ...extra, [key]: after, added: after.filter((m) => !before.includes(m)).length };
  });
  queue = run.catch(() => {});
  return run;
}

const add = (list, maker) => [...list.filter((m) => m !== maker), maker];
const remove = (list, maker) => list.filter((m) => m !== maker);

const ACTIONS = {
  hide: ({ maker }) => update("makers", (list) => add(list, maker)),
  show: ({ maker }) => update("makers", (list) => remove(list, maker)),
  // 非表示は今の一覧に追加し、主要メーカーはファイルの内容に置き換える（外した状態も再現するため）
  import: ({ makers, majors }) =>
    update("makers", (list) => [...new Set([...list, ...makers])], majors ? { majors } : {}),
  addMajor: ({ maker }) => update("majors", (list) => add(list, maker)),
  removeMajor: ({ maker }) => update("majors", (list) => remove(list, maker)),
  resetMajors: () => update("majors", () => DEFAULT_MAJORS),
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const action = ACTIONS[message.type];
  if (!action) return false;
  action(message).then(
    (result) => sendResponse({ ok: true, ...result }),
    (error) => sendResponse({ ok: false, error: String(error) }),
  );
  return true; // 非同期で応答する
});

// 普段はグレー（manifest の default_icon）、任天堂のサイトを表示中のタブだけ赤にする
async function loadIcon(size) {
  const response = await fetch(chrome.runtime.getURL(`icons/active-${size}.png`));
  const bitmap = await createImageBitmap(await response.blob());
  const context = new OffscreenCanvas(size, size).getContext("2d");
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, size, size);
}

chrome.runtime.onInstalled.addListener(async () => {
  const imageData = { 16: await loadIcon(16), 32: await loadIcon(32) };
  chrome.declarativeContent.onPageChanged.removeRules(undefined, () => {
    chrome.declarativeContent.onPageChanged.addRules([{
      conditions: [new chrome.declarativeContent.PageStateMatcher({
        pageUrl: { hostSuffix: ".nintendo.com", schemes: ["https"] },
      })],
      actions: [new chrome.declarativeContent.SetIcon({ imageData })],
    }]);
  });
});
