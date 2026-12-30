// Nintendo Store のページと同じ環境（MAIN world）で動く。
//  1. 商品データから「商品ID → メーカー名」を集めて store.js に渡す（画面にはメーカー名が出ないため）
//  2. セール一覧の検索結果から非表示メーカーを抜き、続きのページから補充して1ページ分を埋める
//     （主要メーカーだけを表示するときは、社数が多すぎなければ検索条件で限定し、補充はしない）
(() => {
  const PAGE_SIZE = 18;
  const STATE_KEY = "makerHiderStore";
  const MAX_VALUES_LENGTH = 6000; // メーカー名を並べる条件の長さの上限（URLが長すぎるとエラーになる）
  const originalFetch = window.fetch;

  const notify = (type, detail) =>
    document.dispatchEvent(new CustomEvent(type, { detail: JSON.stringify(detail) }));

  // 表示の条件は store.js が保存領域から読んで渡してくる
  let filter = new Promise((resolve) => {
    document.addEventListener("maker-hider-list", (event) => {
      const received = JSON.parse(event.detail);
      resolve(received);
      filter = Promise.resolve(received);
    });
  });

  function publish(data) {
    const found = {};
    const walk = (value) => {
      if (!value || typeof value !== "object") return;
      if (typeof value.manufacturerName === "string" && value.id) found[value.id] = value.manufacturerName.trim();
      Object.values(value).forEach(walk);
    };
    walk(data);
    if (Object.keys(found).length > 0) notify("maker-hider-products", found);
  }

  // ---- 検索条件 ----

  // c_prefn1=isSale&c_prefv1=true のような「名前と値の組」を読む
  function refinements(url) {
    const result = new Map();
    for (const [key, name] of url.searchParams) {
      const number = key.match(/^c_prefn(\d+)$/)?.[1];
      if (number) result.set(name, { number: Number(number), value: url.searchParams.get(`c_prefv${number}`) });
    }
    return result;
  }

  // メーカーを指定した絞り込みは、本人がそのメーカーを見たい場合なので対象外
  function isTarget(url) {
    const conditions = refinements(url);
    return conditions.get("isSale")?.value === "true"
      && !conditions.has("manufacturerName") && !url.searchParams.has("c_manufacturerName");
  }

  // ---- 取得 ----

  async function getJson(args, url) {
    const [input, init] = args;
    const response = await originalFetch(input instanceof Request ? new Request(url, input) : String(url), init);
    if (!response.ok) throw new Error(`検索に失敗しました（${response.status}）`);
    return response.json();
  }

  // 条件の一番後ろに、メーカーの指定を加えたURLを作る
  function withMakers(url, list) {
    const next = Math.max(...[...refinements(url).values()].map((r) => r.number)) + 1;
    const query = new URL(url);
    query.searchParams.set(`c_prefn${next}`, "manufacturerName");
    query.searchParams.set(`c_prefv${next}`, list.join("|"));
    return query;
  }

  // 決まったメーカーだけの一覧
  async function searchOnly(args, url, list) {
    // 1社も残らないときも条件が空にならないよう、存在しない名前で検索して0件にする
    const data = await getJson(args, withMakers(url, list.length > 0 ? list : ["該当なし"]));
    const lastPage = Math.ceil(data.pagingInfo.totalCount / PAGE_SIZE);
    if (lastPage > 0 && Number(url.searchParams.get("c_page") ?? 1) > lastPage) notify("maker-hider-last-page", lastPage);
    // 応答の「選択中の条件」に入ったメーカーを除く。残すと、一覧の上に全社分のタグが並んでしまう
    data.refineList = data.refineList?.filter(({ key }) => key !== "manufacturerName");
    return data;
  }

  // 指定したメーカーの商品が全部で何件あるか
  async function countOf(args, url, list) {
    const chunks = [[]];
    let length = 0;
    for (const maker of list) {
      const size = encodeURIComponent(`${maker}|`).length;
      if (length + size > MAX_VALUES_LENGTH) {
        chunks.push([]);
        length = 0;
      }
      chunks.at(-1).push(maker);
      length += size;
    }
    const counts = await Promise.all(chunks.map(async (chunk) => {
      const query = withMakers(url, chunk);
      query.searchParams.set("c_page", "1");
      return (await getJson(args, query)).pagingInfo.totalCount;
    }));
    return counts.reduce((sum, count) => sum + count, 0);
  }

  // ---- 詰め直し ----

  // 各ページが元の一覧の何件目から何件目までを使ったか。「戻る」や再読み込みでも同じ内容になるよう残す
  function loadState(key, total) {
    try {
      const state = JSON.parse(sessionStorage.getItem(STATE_KEY));
      if (state?.key === key && state.total === total) return state;
    } catch { /* 壊れていたら作り直す */ }
    return { key, total, hidden: null, ranges: {} };
  }

  async function refill(args, url, { makers, only }) {
    const pageNumber = Number(url.searchParams.get("c_page") ?? 1);
    const base = new URL(url);
    base.searchParams.delete("c_page");

    const cache = new Map();
    const getPage = (number) => {
      if (!cache.has(number)) {
        const query = new URL(base);
        query.searchParams.set("c_page", String(number));
        cache.set(number, getJson(args, query));
      }
      return cache.get(number);
    };

    const original = await getPage(pageNumber);
    const total = original.pagingInfo.totalCount;
    const state = loadState(JSON.stringify([base.search, [...makers].sort(), only && [...only].sort()]), total);
    state.hidden ??= only ? total - await countOf(args, url, only) : await countOf(args, url, makers);

    const visible = Math.max(0, total - state.hidden);
    const lastPage = Math.ceil(visible / PAGE_SIZE);
    const finish = (products) => {
      original.resultProducts = products;
      Object.assign(original.pagingInfo, {
        totalCount: visible,
        maxPage: Math.max(0, lastPage - 1),
        isEmpty: visible === 0,
      });
      if (original.productSearch) original.productSearch.count = visible;
      return original;
    };

    if (pageNumber > lastPage) {
      if (lastPage > 0) notify("maker-hider-last-page", lastPage);
      return finish([]);
    }

    const isVisible = (product) => {
      const maker = product.manufacturerName?.trim();
      return only ? only.includes(maker) : !makers.includes(maker);
    };
    const rawPage = (offset) => Math.floor(offset / PAGE_SIZE) + 1;
    // まとめて先に取りに行くページ数。隠す割合が高いほど多く必要になる
    const batch = Math.min(6, Math.ceil(total / visible) + 1);

    // start から順に、表示する商品を count 件集める
    async function forward(start, count) {
      const products = [];
      let offset = start;
      while (products.length < count && offset < total) {
        const number = rawPage(offset);
        if (!cache.has(number)) {
          for (let i = 0; i < batch && (number + i - 1) * PAGE_SIZE < total; i++) getPage(number + i).catch(() => {});
        }
        const product = (await getPage(number)).resultProducts[offset % PAGE_SIZE];
        offset++;
        if (product && isVisible(product)) products.push(product);
      }
      return { products, range: [start, offset] };
    }

    // end の手前から逆順に、表示する商品を count 件集める
    async function backward(end, count) {
      const products = [];
      let offset = end;
      while (products.length < count && offset > 0) {
        offset--;
        const number = rawPage(offset);
        if (!cache.has(number)) {
          for (let i = 0; i < batch && number - i > 0; i++) getPage(number - i).catch(() => {});
        }
        const product = (await getPage(number)).resultProducts[offset % PAGE_SIZE];
        if (product && isVisible(product)) products.unshift(product);
      }
      return { products, range: [offset, end] };
    }

    const ranges = { 0: [0, 0], ...state.ranges, [lastPage + 1]: [total, total] };
    const known = Object.keys(ranges).map(Number);
    let result;
    if (ranges[pageNumber]) {
      result = await forward(ranges[pageNumber][0], PAGE_SIZE);
    } else if (ranges[pageNumber - 1]) {
      result = await forward(ranges[pageNumber - 1][1], PAGE_SIZE);
    } else if (ranges[pageNumber + 1]) {
      const count = pageNumber === lastPage ? visible - (lastPage - 1) * PAGE_SIZE : PAGE_SIZE;
      result = await backward(ranges[pageNumber + 1][0], count);
    } else {
      // 離れたページへ飛んだとき。全ページは数えず、わかっている前後のページから位置を見積もる
      const before = Math.max(...known.filter((n) => n < pageNumber));
      const after = Math.min(...known.filter((n) => n > pageNumber));
      const from = ranges[before][1];
      const ratio = (pageNumber - before - 1) / (after - before - 1);
      result = await forward(Math.round(from + (ranges[after][0] - from) * ratio), PAGE_SIZE);
    }

    state.ranges[pageNumber] = result.range;
    sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
    return finish(result.products);
  }

  window.fetch = async function (...args) {
    const address = args[0] instanceof Request ? args[0].url : String(args[0]);
    if (!address.includes("/api/custom/search/")) return originalFetch.apply(this, args);

    const url = new URL(address, location.href);
    const { makers, only } = isTarget(url) ? await filter : { makers: [], only: null };
    if (only || makers.length > 0) {
      try {
        const allowed = only && only.filter((maker) => !makers.includes(maker));
        const data = allowed && encodeURIComponent(allowed.join("|")).length <= MAX_VALUES_LENGTH
          ? await searchOnly(args, url, allowed)
          : await refill(args, url, { makers, only: allowed });
        publish(data);
        return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
      } catch (error) {
        // 補充できなくても、元の一覧から store.js が隠すので非表示自体は効く
        if (error?.name !== "AbortError") console.error("[メーカー非表示]", error);
      }
    }

    const response = await originalFetch.apply(this, args);
    try {
      publish(await response.clone().json());
    } catch { /* 読めない応答は無視し、ページにはそのまま渡す */ }
    return response;
  };

  // 最初の1ページ分はHTMLに埋め込まれている。新しいデータだとページは検索し直さず、補充の機会がないため、
  // セール一覧では取得日時を消して「古い」扱いにし、必ず検索させる
  function expire(value) {
    if (!value || typeof value !== "object") return;
    if (value.state?.data?.resultProducts) value.state.dataUpdatedAt = 0;
    Object.values(value).forEach(expire);
  }

  const observer = new MutationObserver(() => {
    const element = document.getElementById("mobify-data");
    if (!element) return;
    let data;
    try {
      data = JSON.parse(element.textContent);
    } catch {
      return; // まだ途中までしか届いていない
    }
    observer.disconnect();
    publish(data);
    if (new URLSearchParams(location.search).get("isSale") === "true") {
      expire(data);
      element.textContent = JSON.stringify(data);
    }
  });
  observer.observe(document, { childList: true, subtree: true, characterData: true });

  document.addEventListener("DOMContentLoaded", () => {
    observer.disconnect();

    // Reactの準備前に要素を足すと描画が壊れうるため、完了を待って知らせる
    const timer = setInterval(() => {
      const tile = document.querySelector('[data-testid="ProductList_ProductTile"]');
      if (!tile || !Object.keys(tile).some((key) => key.startsWith("__react"))) return;
      clearInterval(timer);
      notify("maker-hider-ready", true);
    }, 100);
  });
})();
