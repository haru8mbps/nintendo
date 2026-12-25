# メーカー非表示 for Nintendo

任天堂のセール一覧から、選んだメーカーのソフトを非表示にするChrome拡張機能です。

> [!IMPORTANT]
> これは**非公式**の拡張機能です。任天堂株式会社とは関係がなく、同社の承認や提携を受けたものではありません。Nintendo、Nintendo Switch は任天堂の商標です。

![管理画面](docs/screenshot.png)

## できること

- メーカー名の横の「非表示」ボタンで、そのメーカーのソフトを一覧から除外
- 除外した分は続きのソフトで埋まるので、一覧に空きができない
- 詳細ページから「戻る」で戻っても、同じ位置から続きを見られる
- ツールバーのアイコンから、いつでも検索・再表示できる

## 対応ページ

- [キャンペーン・セール情報](https://www.nintendo.com/jp/games/campaign/index.html)（任天堂ホームページ）
- [セール中のソフト一覧](https://store-jp.nintendo.com/list/software?isSale=true&page=1)（Nintendo Store）

## 入れ方

1. このリポジトリをダウンロードします（Code → Download ZIP）。
2. Chromeで `chrome://extensions` を開き、「デベロッパーモード」をオンにします。
3. 「パッケージ化されていない拡張機能を読み込む」で `extension` フォルダを選びます。

## 仕組み

| ページ | 方法 |
|---|---|
| 任天堂ホームページ | 一覧の検索に、メーカーを除外する条件を加える |
| Nintendo Store | 検索結果から対象のメーカーを抜き、続きのページから補充する |

サイトの変更により、動作しなくなることがあります。

## プライバシー

非表示にしたメーカーの一覧は、ブラウザの中にだけ保存されます。詳しくは[プライバシーポリシー](https://haru8mbps.github.io/nintendo/)をご覧ください。

## ライセンス

[MIT License](LICENSE)
