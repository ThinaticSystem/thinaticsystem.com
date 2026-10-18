---
description: '既知不具合レポーターの失敗分類を検証する負例fixture'
tags: [testing, reporter, fixtures]
---

# レポーターの負例fixture

このディレクトリの5 fixtureは製品の不具合試験ではなく、失敗の発生箇所を分類するadapterのcanaryとして使う
通常の製品specには含めず、[probe runner](../verify-known-defect-runner-probes.mjs)が各fixtureを個別に起動する

AssertionError、test内TypeError、beforeEach、afterEach、未処理の非同期失敗を実際に発生させ、終了状態とorigin・test名の一致を親runnerが検査する
fixture単体は非zeroで終わり、全ての拒否条件を確認した親だけが正常終了する

[synthetic report検証](../verify-known-defects-fixtures.mjs)は欠損・重複・未知の失敗も拒否する
製品の既知不具合と解消済みwitnessは[manifest](../../test/known-defects.json)で別に管理する
