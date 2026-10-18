---
description: "性能比較runner、policy、fixtureの責務と証拠範囲を説明する"
tags: ["performance", "runner", "policy"]
---

# 性能検証

## 役割

このディレクトリには、候補版の性能変化を比較するrunnerと、その判定・記録を検証するテストを置く
同じfixtureとharnessで取得した測定値を、相対的な回帰検出に使う
フィールドUXやSLOの成立を示すものではない

## 構成

`contract.mjs`は入力を検証し、固定ポリシーを純粋な関数で評価する
`run.mjs` はブラウザー、ビルド、子プロセスをつなぐ
`fixtures/` はポリシーとbaselineの固定値を持つ
v2/v3は履歴契約として保持し、現行runnerでは追加版v4を使う
規範仕様は `*.spec.test.mjs` に、具体的な回帰証人は `*.regression.test.mjs` に置く

## v4 noise decision

v4はraw range/MADを診断として全値出力し、A/Aのpaired medianまたはside median bias、固定2-pair blockの矛盾、paired/side aggregate signal mismatchだけをノイズ由来の `INCONCLUSIVE` とする
paired medianとside medianの両方が閾値を超える候補悪化は、raw varianceにかかわらず `REVIEW_REQUIRED` として保持する
固定cap、identity、receipt、cleanup、source invarianceの検査は、不整合を検出した時点で失敗させる

## 必要な詳細

固定anchor、absolute cap、warm scopeのhashはreview済みの値として扱う
fixture、harness、readiness、browser、exit、cleanupがずれた場合は `INVALID_EVIDENCE` として結果を保存する
v4の実行結果は `.artifacts/performance-v4/` に保存し、過去のv2/v3結果を上書きしない
