---
description: "コード、ブラウザー、ファイルサイズの検査範囲を説明する"
tags: ["testing", "quality", "verification"]
---

# テストと検証

このサイトでは、コードの検査とブラウザー上の動作確認を組み合わせてテストする  
画面の表示や操作に加え、ファイルサイズも確認する

## 開発中のチェック

通常の開発では、依存パッケージをインストールした後に`check`を実行する

```sh
corepack pnpm run check
```

整形、型検査、lint、単体テストをまとめて実行するコマンド

個別に確認したい場合は、次のコマンドを使う

| コマンド | 対象 |
| --- | --- |
| `corepack pnpm run format:check` | インデントや改行などの整形 |
| `corepack pnpm run typecheck` | TypeScriptの型 |
| `corepack pnpm run lint` | TypeScriptとAngularテンプレートのコード規約 |
| `corepack pnpm run test` | コンポーネントと共通処理 |

整形にはOxfmtを使い、`corepack pnpm run format`で直す  
インデントはタブにし、表示する幅は開く人の設定に任せる（YAML、Markdown、Nixはスペース）  
整形だけの変更を`git blame`で飛ばすには、`git config blame.ignoreRevsFile .git-blame-ignore-revs`を一度実行する

直していない不具合を見つけたときは、あるべき動作をVitestの`test.fails`で書いておく  
通常のテストと一緒に実行され、直ると失敗するので、消し忘れに気付ける

## ブラウザーでの動作確認

ブラウザーテストは、ビルドしたサイトをChromiumで開いて操作する  
CMSと支援者APIにはテスト用の応答を使い、同じデータで画面を確認する

```sh
corepack pnpm run build
corepack pnpm run test:browser
```

テストは、対象の画面と同じ場所に`*.browser.test.ts`として置く

- **画面遷移と操作**

  ブログや作品一覧への移動、記事の閲覧、戻る操作を確認する  
  テーマ切替、モバイルメニュー、キーボード操作とフォーカスも対象

- **画面幅とモーション設定**

  モバイル表示での折り返しや、動きを減らす設定での表示を確認する

- **アクセシビリティと実行時エラー**

  すべての画面を、ライトとダーク、パソコンとスマートフォンの幅で、axeを使って検査する  
  読み込み中、通信の失敗、記事がないとき、メニューや通知を出したときの表示も対象  
  記録済みのもの以外の違反があれば失敗し、画面の名前、違反した要素、理由をログに出す  
  ページやコンソールのエラー、想定していない通信も失敗として扱う

画面や一時的な表示を足したら、`src/app/accessibility.browser.test.ts`の表にも加える

axeが見つけられるのは、アクセシビリティの問題の一部に限られる  
画像やグラデーションに重なる文字の読みやすさ、スクリーンリーダーの使い勝手、外部プレーヤーの実際の再生は手動で確認する

## ファイルサイズの上限

`angular.json`の`budgets`に、初回表示で読み込むファイルと、すべてのJavaScriptとCSSの合計サイズの上限を書いている  
圧縮前のサイズで比べ、超えるとビルドが失敗する

上限に近づいたら、まず`ng build --stats-json`で増えた原因を調べる  
通信量や表示にかかる時間は測らない

## 文書生成とテスト結果

コードの説明はTypeDocでHTMLとして生成する  
出力対象と生成先は`typedoc.json`で管理する

```sh
corepack pnpm run docs:check
```

生成した文書とテスト結果は、Git管理対象外の`.artifacts/`へ保存する
