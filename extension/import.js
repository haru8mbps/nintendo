// 書き出したJSONから非表示リストと主要メーカーの対象を読み込む。
// ポップアップはファイル選択の画面を開くと閉じることがあるため、専用のタブで行う。

const file = document.getElementById("file");
const result = document.getElementById("result");

// { "makers": [非表示メーカー], "majors": [主要メーカー] } の形だけを受け付ける。majors は省略できる
function parse(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch { /* 下でまとめて扱う */ }
  const isValid = (list) =>
    Array.isArray(list) && list.every((m) => typeof m === "string" && m.trim() && m.length <= 200);
  if (!isValid(data?.makers) || (data.majors !== undefined && !isValid(data.majors))) {
    throw new Error("このファイルは読み込めません。この拡張機能で書き出したJSONファイルを選んでください。");
  }
  const clean = (list) => [...new Set(list.map((m) => m.trim()))];
  return { makers: clean(data.makers), majors: data.majors && clean(data.majors) };
}

file.addEventListener("change", async () => {
  if (!file.files[0]) return;
  result.classList.remove("failed");
  try {
    const { makers, majors } = parse(await file.files[0].text());
    const response = await chrome.runtime.sendMessage({ type: "import", makers, majors });
    if (!response?.ok) throw new Error("保存できませんでした。もう一度お試しください。");
    result.textContent = `読み込みました。非表示リスト：${response.added}社を追加（合計${response.makers.length}社）、`
      + `主要メーカーの対象：${majors ? `${majors.length}社に置き換え` : "変更なし"}`;
  } catch (error) {
    result.classList.add("failed");
    result.textContent = error.message;
  }
  file.value = ""; // 同じファイルをもう一度選べるようにする
});
