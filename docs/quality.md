---
description: "コード、ブラウザー、ファイルサイズ、配信の検査範囲を説明する"
tags: ["testing", "quality", "verification"]
---

# テストと検証

このサイトでは、コードの検査とブラウザー上の動作確認を組み合わせてテストする  
画面の表示や操作に加え、ファイルサイズとローカル配信の応答も確認する

## 開発中のチェック

通常の開発では、依存パッケージをインストールした後に`check`を実行する

```sh
corepack pnpm run check
```

型検査、lint、単体テストをまとめて実行するコマンド

個別に確認したい場合は、次のコマンドを使う

| コマンド | 対象 |
| --- | --- |
| `corepack pnpm run typecheck` | TypeScriptの型 |
| `corepack pnpm run lint` | TypeScriptとAngularテンプレートのコード規約 |
| `corepack pnpm run test` | コンポーネントと共通処理 |

直していない不具合を見つけたときは、あるべき動作をVitestの`it.fails`で書いておく  
通常のテストと一緒に実行され、直ると失敗するので、消し忘れに気付ける

## ブラウザーでの動作確認

ブラウザーテストは、ビルドしたサイトをChromiumで開いて操作する  
CMSと支援者APIにはテスト用の応答を使い、同じデータで画面を確認する

```sh
corepack pnpm run build
corepack pnpm run test:browser
```

テストは、対象の画面と同じ場所に`*.browser.test.mjs`として置く

- **画面遷移と操作**

  ブログや作品一覧への移動、記事の閲覧、戻る操作を確認する  
  テーマ切替、モバイルメニュー、キーボード操作とフォーカスも対象

- **画面幅とモーション設定**

  モバイル表示での折り返しや、動きを減らす設定での表示を確認する

- **アクセシビリティと実行時エラー**

  主な画面をaxeで検査し、記録済みのもの以外の違反があれば失敗させる  
  ページやコンソールのエラー、想定していない通信も失敗として扱う

スクリーンリーダーの使い勝手や、外部プレーヤーの実際の再生は手動で確認する

## ファイルサイズの上限

`angular.json`の`budgets`に、初回表示で読み込むファイルと、すべてのJavaScriptとCSSの合計サイズの上限を書いている  
圧縮前のサイズで比べ、超えるとビルドが失敗する

上限に近づいたら、まず`ng build --stats-json`で増えた原因を調べる  
通信量や表示にかかる時間は測らない

## ローカル配信の確認

`deploy:check`は、ビルド済みのサイトをローカルのNodeサーバーで配信して応答を確認する

```sh
corepack pnpm run build
corepack pnpm run deploy:check
```

ページへの直接アクセス、APIのJSON応答、存在しないアセットの404を検査する  
APIに対してSPAのHTMLが返らないことも確認する

Cloudflareのランタイムは使わないため、実際のAPIと配信設定は配信先で別に確認する

## 文書生成とテスト結果

コードの説明はTypeDocでHTMLとして生成する  
出力対象と生成先は`typedoc.json`で管理する

```sh
corepack pnpm run docs:check
```

生成した文書とテスト結果は、Git管理対象外の`.artifacts/`へ保存する
