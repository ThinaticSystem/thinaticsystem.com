---
description: 現行の性能比較テストが測る範囲と結果の読み方を説明する
tags: [performance, testing]
---

# 現行の性能比較テスト

`perf:current`は、固定した比較元と候補版を同じ環境・操作・テストデータで測り、変更による性能差を調べる
結果は回帰検出のための比較であり、実利用時の応答時間やSLOの達成を示すものではない

## 測定内容

トップページ、記事、作品詳細の初回表示と、代表的なページ遷移・操作を比較する
ブラウザーの通信、生成物、表示準備の記録を分けて扱い、操作を妨げない装飾の完了は待たない

HTTPキャッシュを無効にした新規ページの表示と、読み込み済みモジュールを使う遷移は別のjourneyとして記録する
テスト用CMS応答は実サービスの通信量や応答速度を再現しない

## 実行と判定

開発環境またはCIで実行する

```sh
corepack pnpm run perf:current
```

実行結果は`.artifacts/performance-v4/`に保存する
実行に使うfixture、harness、readiness、policy、baselineの識別情報も結果と合わせて確認する

判定条件と固定値は[`scripts/performance/fixtures/performance-policy-v4.json`](../scripts/performance/fixtures/performance-policy-v4.json)と同じ場所のbaselineに置く
この文書では数値を複製せず、比較条件の意味を説明する

`PASS_WITH_NOTES`は定義済みの比較条件を満たしたことを示し、実利用の絶対的なUX受入れを意味しない
`REVIEW_REQUIRED`は候補悪化が確認された状態、`INCONCLUSIVE`は比較から判定できない状態、`INVALID_EVIDENCE`は入力・実行記録・測定条件に問題がある状態を表す

## 実装と検証

[`scripts/performance/`](../scripts/performance/)にrunner、policy、fixture、記録器を置く
runnerの契約と記録器は次のテストで確認する

```sh
corepack pnpm run test:performance-contract
corepack pnpm run test:performance-recorder
```

ブラウザー操作とアクセシビリティの範囲は[テストと検証](quality.md)を参照
旧方式の測定とサイズ上限は[旧方式の性能ベースライン](functional-performance-budget.md)で説明する
