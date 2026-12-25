// 非表示メーカーの保存と、アイコンの色の切り替えを担当する。検索への反映は page.js が行う。

async function getMakers() {
  return (await chrome.storage.local.get({ makers: [] })).makers;
}

// 連続操作で更新が前後しないよう、1件ずつ順番に処理する
let queue = Promise.resolve();

function update(change) {
  const run = queue.then(async () => {
    const before = await getMakers();
    const makers = change(before);
    await chrome.storage.local.set({ makers });
    return makers;
  });
  queue = run.catch(() => {});
  return run;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const { type, maker } = message;
  let change;
  if (type === "hide") change = (list) => [...list.filter((m) => m !== maker), maker];
  else if (type === "show") change = (list) => list.filter((m) => m !== maker);
  else if (type === "showAll") change = () => [];
  else return false;

  update(change).then(
    (makers) => sendResponse({ ok: true, makers }),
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
