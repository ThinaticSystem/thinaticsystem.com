---
description: "Renovateによる依存更新の方針、互換性検査、運用を説明する"
tags: ["dependencies", "renovate", "maintenance"]
---

# Renovateによる依存関係の更新

依存パッケージの更新は、Renovateの更新PRをCIとレビューで確認してから採用する  
更新先は`develop`に限定し、自動マージは行わない

`renovate.json`は、ホスト型のRenovate GitHub Appに更新方針を指定する設定ファイル  
更新の予定と承認待ちは、AppがIssueに作るDependency Dashboardで確認できる

## 更新方針

通常のPRは、月曜00:00–05:59 Asia/Tokyoに作成を許可する  
未完了PRは最大3件、新規PRは1時間に2件までとし、実際の実行時刻はホストサービス側のスケジュールに従う

major更新は、PR作成前にDependency Dashboardで承認する  
その後、更新内容をCIとレビューで確認してマージする

Appがセキュリティアラートを取得できる場合は、Renovateの脆弱性対応を利用する  
通常の時間帯やPR数の制限を迂回する場合があり、定期更新のスケジュールとは別に対応状況を確認する

| 更新対象 | 方針 |
| --- | --- |
| npm依存関係とpnpm | npm managerで依存関係とintegrity固定の`packageManager`を更新し、通常のnpmリリースは7日待つ |
| Angular関連パッケージ | framework・build・template-lintを同じグループにまとめ、major/minorはRenovate標準の規則で分ける |
| TypeScript ESLint | Angularとは別グループにまとめる |
| GitHub Actions | SHA digest固定を維持する |
| CIで使うツール | Corepackと設定のvalidatorの版をworkflowで固定し、専用の正規表現で更新を検出する |
| lockfile maintenance | 毎月1日00:00–05:59 JSTを実施時間帯とし、Dashboardで承認する |
| Nixのinput/lock | 更新前に承認し、マージ時にもレビューする |

validatorはアプリの依存関係とは分けて管理する

pnpmのpeer、engine、build-script、release-ageチェックを維持する  
release-ageの除外設定は自動追加せず、グループ化した更新もfrozen installとテストで互換性を確認する

## 互換性の制約

パッケージ同士の対応範囲は、pnpmがインストール時に検査する  
合わない組み合わせはインストールに失敗するため、CIで止まる

TypeScriptとVitestは、`@angular/build`の対応範囲を`renovate.json`の更新上限にも書き、使えない版のPRが作られないようにする  
Angularを更新して範囲が変わると`deps:check`が失敗するので、次のコマンドで上限を揃える

```sh
corepack pnpm run deps:sync
```

Nodeの許可範囲は、更新の影響が大きいため人が決める

### NodeとNixの更新

npmの`engines.node`だけを自動更新しないよう、その更新を無効にしている  
Nodeを上げるときは、次の3つを同じ版に揃える

- `.node-version`
- `package.json`の`engines.node`
- `flake.lock`が指すnixpkgsのNode

flakeは、提供するNodeが`.node-version`と違うと起動に失敗する  
NixのPRでは、次のコマンドで版が揃っていることを確かめる

```sh
nix develop -c node --version
```

Cloudflare Pagesに`NODE_VERSION`を設定している環境では、その値も合わせる

## Appの有効化

GitHubのデフォルトブランチは`master`で、Renovateは通常ここから設定を読む  
設定の読み取り元は`master`、更新PRの反映先は`develop`として分けて扱う

1. **対象リポジトリへのAppアクセスを確認**

   既存のインストールを確認し、必要な場合のみ[Mend Renovate][renovate-app]を
   `ThinaticSystem/thinaticsystem.com`だけにインストールする  
   リポジトリまたは組織の管理者による承認が必要な場合がある

   アクセス権はこのリポジトリに限定し、PATは追加しない  
   Appのsecretはリポジトリやブラウザーのバンドルに置かない

2. **`master`の設定をレビュー**

   `master`にも`renovate.json`を配置し、
   `baseBranchPatterns: ["develop"]`と`useBaseBranchConfig: "merge"`を維持する  
   フレームワーク固有の方針は、対応する移行が`develop`に入った後に有効化する

   設定だけの変更でも、`master`への反映が既存サイトのデプロイを起動するかを確認してから承認する

3. **最初の更新PRで動作を確認**

   Appのonboarding PR、Dependency Dashboard、最初の実更新PRを確認する  
   更新先が`develop`で自動マージが無効になっていること、
   lockfileの生成が成功し、アプリケーションCIが実行されることを確かめる

## 設定の検証

`Renovate configuration` workflowは、バージョンを固定した公式validatorで設定を検証する  
Appの稼働確認は、上記の有効化手順で行う

workflowのvalidator package versionと実行引数は`.github/workflows/renovate-config.yml`を正本とする
同じworkflow commandを使って検証し、versionを文書へ複製しない

依存関係の抽出を確認する場合は、隔離したコピーで同じRenovateバージョンを使い、
`--platform=local --dry-run=extract`を指定する  
これは抽出のみの実行で、ブランチやPRの作成、lockfileの再生成は行わない

Appの権限や実際の更新先は、最初の更新PRで確認する

## 公式資料

- [設定](https://docs.renovatebot.com/configuration-options/)
- [Nix manager](https://docs.renovatebot.com/modules/manager/nix/)
- [onboarding](https://docs.renovatebot.com/getting-started/installing-onboarding/)
- [検証](https://docs.renovatebot.com/config-validation/)

[renovate-app]: https://github.com/apps/renovate
