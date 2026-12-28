# 開発の手引き

コードを変える人とエージェントのための入口  
詳しい説明は、それぞれを担当する文書と設定ファイルに置く

## 読むところ

- 画面の処理は`src/app/app.routes.ts`から該当するコンポーネントへ進み、隣のテストで仕様を確かめる
- 構成は[docs/architecture.md](docs/architecture.md)、検査は[docs/quality.md](docs/quality.md)、依存の更新は[docs/dependency-updates.md](docs/dependency-updates.md)
- 方針を変えたくなったら、先に[docs/decisions.md](docs/decisions.md)で理由を確かめる
- コマンドと版は`package.json`、`.node-version`、`pnpm-lock.yaml`が正で、文書には写さない

## 頼まれない限り変えないもの

- 公開中のURL、文言、記事の内容と順序
- 画面の切り替え中に出る、読み込みのアニメーション
- `angular.json`の`budgets`、lintの規則、テストの期待値（CIを通すために緩めない）

マージ、`master`と`develop`へのpush、本番の設定の変更は、管理者の指示を受けてから行う

## 考え方

- **標準を先に使う**：HTML、CSS、ブラウザー、Angularにある機能で足りるなら、自作も依存の追加もしない
- **同じ問題を探す**：指摘や不具合を1つ直したら、同じ書き方をコード全体で探して揃える
- **減らす**：使われていないもの、理由を説明できないフォールバックや設定は消す
- **近くに置く**：スタイル、定数、テストは使う場所の隣に置き、2か所以上で使うものだけを共有する
- **仕組みで守る**：人が気を付けて揃える決まりは、できるだけlint、型、テストにする
- **正は1つ**：同じ値や説明を2か所に書かず、担当するファイルを参照する
- **記録を残さない**：作業の経過や検証の結果は、コード、文書、PRに書かない

## 作業ごとの手引き

作業に合うものを、始める前に読む

| 作業 | 手引き |
| --- | --- |
| 画面やサービスのコードを書く、直す | [.claude/skills/app-code/SKILL.md](.claude/skills/app-code/SKILL.md) |
| テストを書く、直す | [.claude/skills/writing-tests/SKILL.md](.claude/skills/writing-tests/SKILL.md) |
| 監査する、レビューの指摘に対応する | [.claude/skills/audit/SKILL.md](.claude/skills/audit/SKILL.md) |
| 文書、コミット、PRの説明文を書く | [.claude/skills/writing-docs/SKILL.md](.claude/skills/writing-docs/SKILL.md) |

## 検査

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run format
corepack pnpm run check
corepack pnpm run build
corepack pnpm run docs:check
```

- 画面の動きを変えたら、ビルドしてから`test:browser`も実行する
- 実行できなかった検査と、実機やスクリーンリーダーで確かめていないことは、成功と分けて伝える
