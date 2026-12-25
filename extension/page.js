// ページ本体と同じ環境（MAIN world）で動き、セール一覧の検索に除外条件（xopt_maker[]）を足す。
// 元の GET のままだとURLが約8KBを超えた時点で 414 エラーになるため、
// 条件を本文に入れる POST で送り、除外メーカーが何社でも1回で取得する。
(() => {
  const API = "https://search.nintendo.jp/nintendo_soft/search.json";

  // 非表示メーカーは content.js が保存領域から読み、イベントで渡してくる
  const makersReady = new Promise((resolve) => {
    document.addEventListener("maker-hider-list", (e) => resolve(JSON.parse(e.detail)), { once: true });
  });

  const { open, send, abort } = XMLHttpRequest.prototype;
  const pending = new WeakMap(); // 対象の通信 → 元のURLの検索条件

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    pending.delete(this);
    const [base, query = ""] = String(url).split("?");
    const isSaleList = String(method).toUpperCase() === "GET" && base === API
      && new URLSearchParams(query).get("opt_sale_flg") === "1";
    if (!isSaleList) return open.call(this, method, url, ...rest);
    pending.set(this, query);
    return open.call(this, "POST", API, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    const query = pending.get(this);
    if (query === undefined) return send.call(this, body);
    makersReady.then((makers) => {
      if (pending.get(this) !== query) return; // 待っている間に中止・再利用された
      pending.delete(this);
      this.setRequestHeader("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
      send.call(this, query + makers.map((m) => `&xopt_maker[]=${encodeURIComponent(m)}`).join(""));
    });
  };

  XMLHttpRequest.prototype.abort = function () {
    pending.delete(this);
    return abort.call(this);
  };
})();
