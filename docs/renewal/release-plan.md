# リニューアル公開の手順（公開作業の正本）

2026-12-03の営業終了後にAstro版を本番に公開し、継続運用と判断しました（結果は [公開結果（2026-12-03）](#公開結果2026-12-03)）。以下の節は、公開前に作った手順と判断の記録です。

公開時の作業はこの文書にまとめます。実装で公開時の作業が増えたら、この文書のチェックリストと該当する節に追記してください。チャットや個別の報告だけに残さないでください。

- 状態の表記
  - 未対応：設定案もコードもまだない
  - 準備済み：設定案またはコードがリポジトリにある。本番には適用していない
  - 実施済み：本番に適用し、確認した
  - 未確認：判断に必要な情報がまだない
- 最終確認：2026-11-17（ブランチ `feat/astro-renewal-20261114`、コミット `f7c66116` の実装と照合）。配信設定（P1・P2・P5）は2026-12-02に更新。公開前の判断（P6・P7・P9・P10・P12〜P14）は2026-12-03に反映。公開の結果は2026-12-03に記録。

## 公開結果（2026-12-03）

### 実施したこと

時刻は日本時間です。手順は [D3](#d3) の1〜20のとおりです。

| 時刻         | 内容                                                                                                                                                                                                                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 18:14        | ブランチ（`8822aeea`）で `dry_run`（Actions #233、run 47074092960）。同期計画は [P3](#p3) と同じ（新規210・内容更新206・時刻だけの更新169・削除0）。`lp`・`oyako-brands/`・`post-cache` は計画に出ない                                                                                                                                 |
| 18:19        | `PRODUCTION_DEPLOY_ENABLED=false`。実行中・待機中の実行なし。タグ `react-final-20261203`（`201cf452`）を push                                                                                                                                                                                                                          |
| 18:19        | 本番のバックアップ（[D2](#d2)）。サーバー：`/home/ishioroshiya/oyakonojikanlabo.jp/.ojl-release-20261203T091942Z/`、手元：`/Volumes/M.2SSD1T/Backups/oyakonojikanlabo/release-20261203T091942Z/`。585ファイル。両方で展開してmd5がすべて一致。旧 `.htaccess` のバックアップ（`(2025.12.16 19.53).htaccess`）を同じ作業フォルダへ移した |
| 18:25        | PR #41をマージ（blue-capybara。mainのルールセットの `update` 規則により、bypassでマージ。マージコミット `98215e98`）。PR #40も同時にマージ済みになった。mainへのpushの実行（#234）は変数が `false` のためスキップ。タグ `astro-release-20261203` を push                                                                               |
| 18:27        | mainで `dry_run`（#235、run 47076225080）。同期計画はブランチと同じ                                                                                                                                                                                                                                                                    |
| 18:35        | `PRODUCTION_DEPLOY_ENABLED=true` に戻し、mainで手動実行（#236、run 47077513391）。成功し、公開後のsmoke 23件がすべて期待どおり                                                                                                                                                                                                         |
| 18:39        | `/oyako-brands/` の正式ページを確かめてから、準備中ページを `.ojl-release-20261203T091942Z/oyako-brands-prelaunch/` へ移した                                                                                                                                                                                                           |
| 19:03〜19:08 | WordPressで公開済みの記事を更新。`repository_dispatch` で #237・#238 が起動し、どちらもビルド・配置・公開後のsmokeが成功。Shopify関連記事の同期ジョブはスキップ                                                                                                                                                                        |

### 確認したこと

- HTTP（[A1](#a1)）：トップ、記事（ASCII・日本語）、連載、一覧（2ページ目を含む）、イベント、固定ページ7件、検索、タグ一覧が200。`/preview/` に `no-store` と `noindex, nofollow`。301（`/privacy`・`/contact-us`・`/company-profile`・`/tags/…`・URLライフサイクルの実例）、302（`/mypage`・`/login`）、404、410が配信表どおり。Reactのまま残すページ（`/culture-school`・`/monzukuri-bu`・`/school-detail/*`・`/admin/reservations`・`/event/*/reserve`）はReact版の入口を返す。
- SEO（[A2](#a2)）：canonicalは本番ドメイン。本番のページにnoindexなし。`robots.txt` は本番用、`sitemap.xml` は236件。
- `/oyako-brands/`（[P13](#p13)）：準備中ページを移した後も200で、正式ページ（h1「親子の時間研究所について」、canonical `https://oyakonojikanlabo.jp/oyako-brands/`）。`/oyako-brands` と `/oyako-brands/index.html` は301（クエリを保持）。
- 別管理のもの：LP 8件（指定の4件、作家紹介 `/lp/artists/koichirokashima/`、オークション `/lp/auction-preview/` など）、独立したディレクトリ、サブドメインの応答と本文が公開前と同じ（shopと `ehonyasan-moe` は動的なページのため本文だけ異なる）。サーバー上の更新日時も変わっていない。
- 計測（[A2](#a2)・[P14](#p14)）：Playwrightで本番を操作し、通信を記録して確認（Claude in Chromeは使えなかったため）。GTMの読み込み、GA4-A・GA4-Bのpage_viewがページの読み込みごとに各1回、`/#goods` への移動・`replaceState`・戻る・進むで余分なpage_viewなし。`navigation_click`・`menu_open`・`menu_close` の送信と、`nav_item`・`nav_location`・`close_method` の値は仕様どおり。Shopifyへ移ってもGA4-Bのcid・sidが変わらない。
- 自動公開（[A3](#a3)）：上の #237・#238。
- 利用者による手動確認：PCでの目視、スマートフォン実機での表示・操作、WordPressで更新した記事の本番での表示。いずれも問題なし。

### 未確認の事項

- `navigation_click` の `link_url` がGA4-Bに届いていない。dataLayerには値があるため、GTMのナビのタグの設定と考えられる（GTMの設定は見ていない）。
- お問い合わせの実送信と `contact_submit` の受信（[A5](#a5)）。
- WordPressの「プレビュー」が、ステージングのReact版で開くこと（[A4](#a4)）。stgの `/preview` が200を返すことだけ確認。
- 印刷物のQRコードのURL（[P13](#p13)）。
- GA4の管理画面での受信の表示。実際のChromeでbfcacheから戻るときの計測。

残課題は [4. 公開後に対応できる改善](#4-公開後に対応できる改善) にまとめています。

## 公開までに残っている必須事項

詳細は各項目のリンク先にあります。2026-12-03の判断で、公開当日・公開後に回した項目は、その旨を書いてチェックを付けています。チェックのない項目がすべて片付くまで公開しません。

### 公開前の残作業（2026-12-03時点）

- [x] [P13](#p13) の切り替えルールを有効にする（2026-12-03。`renewal/deploy/htaccess-production.conf` の3行。ローカルのApacheで確認済み）
- [x] [P13](#p13) 本番の `oyako-brands/` の中身を確かめる（2026-12-03、読み取りのみ：`index.html` 1件だけ。ほかのファイルへの参照なし）
- [ ] [P13](#p13) 印刷物のQRコードが指すURLを確かめる。`/oyako-brands/`・`/oyako-brands`・`/oyako-brands/index.html`（クエリ付きを含む）なら正式ページが開きます。`/oyako-brands/` の下のほかのファイルを指していると、切り替え後は404になります。
- [x] 公開日を決める（2026-12-03決定：2026-12-03の営業終了後。社内への連絡は完了）。
- [ ] お問い合わせの実送信（公開直後、[A5](#a5)）の担当者と、PICO宛てを試す場合の連絡先を決めます。
- [x] 公開用PR [#41](https://github.com/blue-capybara/project-oyakonojikanlabo/pull/41) を Ready for review にする（2026-12-03）。PR #40（`d903604f`）の変更はすべてこのブランチに含まれているため、単独ではマージせず、公開用PRでまとめて統合します（2026-12-03確認）。

### 各項目の状態

- [ ] [P1](#p1) 現行（React）のまま残すページの配信方法を決めて実装する（案Aに決定（2026-12-02）。確認サイトでReact版の配信と転送を確認済み（2026-12-02）。本番での配信は2026-12-03に確認。お問い合わせの実送信は未確認（[A5](#a5)））
- [x] [P2](#p2) 本番 `.htaccess` の新しい内容を確定する（準備済み：`renewal/deploy/htaccess-production.conf`。確認サイトで適用・確認済み（2026-12-02）。P13の3行は2026-12-03に有効化。2026-12-03に本番へ適用）
- [x] [P3](#p3) デプロイスクリプトの管理ディレクトリを新しい出力に合わせる（準備済み。本番への `dry_run` で削除0件・保護対象の変更なしを確認済み（2026-12-02）。2026-12-03に本同期）
- [x] [P4](#p4) 本番ワークフローのビルド・検査・公開後確認をAstro版に切り替える（準備済み。GitHub Actionsで `verify_only`・`dry_run` が成功（2026-12-02）。2026-12-03の公開で公開後確認まで成功）
- [x] [P5](#p5) URLライフサイクルAPIの認証を通した本番ビルドと検査を完了する（2026-12-02、GitHub Actionsの `verify_only` で完了）
- [x] [P6](#p6) Shopify関連記事の同期を、Astro版の記事HTMLに対応させるか、無効のままにするかを決める（2026-12-03決定：無効のまま）
- [x] [P7](#p7) 本番に出す仮の文言と未確定の表記を確定する（2026-12-03：先方のデザイン承認で確定。承認済みページの文言・写真は再承認しない。使用許諾の確認が別に要りうる写真は [P7](#p7) に記録）
- [x] [P8](#p8) 切り替え前のバックアップと切り戻しの手順を用意し、リハーサルする（手順を確定し、確認サイトでリハーサル済み（2026-12-02）。Gitのタグ付けとバックアップは公開当日（[D2](#d2)・[D3](#d3)））
- [x] [P9](#p9) CMS側のプレビュー変更を準備する（2026-12-03決定：公開後に回す。公開時は現行のReact版プレビュー（ステージング）を維持する）
- [x] [P10](#p10) 確認サイトで受け入れテストを行う（2026-12-03決定：過去の表示検証・HTTP検証の結果を使い、網羅的な再検証はしない。残りは公開直後の確認と公開後の項目へ移した）
- [x] [P11](#p11) 現行サイトの保守修正を最後まで取り込む（2026-12-03時点で取り込む差分なし。2026-12-03の公開直前も差分なし（[D1](#d1)））
- [x] [P12](#p12) イベントの開催状態が、ビルド後の時間経過で古くならないようにする（ブラウザーでの更新は実装済み。2026-12-03決定：定期ビルドは今回は導入しない）
- [ ] [P13](#p13) `/oyako-brands/` をAstro版に切り替える（2026-12-03決定：公開当日に切り替える。2026-12-03に切り替え済み。QRコードのURLの確認が残る）
- [x] [P14](#p14) Astro版の計測イベントをGTMからGA4-Bへ送る設定を追加する（2026-12-02にGTMのバージョン13を公開済み。受信の確認は公開直後（[A2](#a2)））

## 守ること

- リニューアルは専用ブランチ `feat/astro-renewal-20261114`、専用worktree、別の出力先 `renewal/dist` で進めます。
- 次の作業は、公開手順として指示があるまで行いません：mainへのマージ、本番Actionsの実行、本番へのアップロード、`PREVIEW_FRONTEND_URL` の切り替え、本番 `.htaccess` の変更。
- 本番のワークフロー（`.github/workflows/production-deploy.yml`）は `main` をビルドして配置します。mainへのマージがそのまま本番の切り替えになります。
- 確認サイトと、編集者向けの記事プレビューは別の用途として扱います。記事プレビューのステージング依存は、公開時に解消します（[cms-preview-changes.md](cms-preview-changes.md)）。

## サイトとブランドの位置づけ

2026-11-17に、ユーザーから次の説明を受けました。デザイン原本や既存の文言と食い違う場合は、この説明を優先します。

- 「絵本のような暮らし」は、大人の女性に絵本グッズのある暮らしを提案するブランド・サイト・ECサービスです。親子の時間研究所の配下のブランドではなく、並行する位置づけです。
- 親子の時間研究所は、親子・キッズ向けの商品・事業・活動を扱います。えほんやさんMOE（実書店への絵本グッズの卸売り・売場展開）、ママサポーター（その書店での陳列などを手伝うパートタイム制度）、サンサンキッズヴィレッジなどは、研究所側の取り組みです。
- PICOは「絵本のような暮らし」の唯一の実店舗です。えほんやさんMOEの取扱書店とは区別します。
- 「親子の時間研究所が絵本のような暮らしに生まれ変わった」「絵本のような暮らしは研究所のブランド」という説明は使いません。
- ドメインは当面 `oyakonojikanlabo.jp` のままです。

2026-11-27に、社内確認で次の内容が確定しました。上の説明や以前の資料と食い違う場合は、こちらを優先します。

- 「絵本のような暮らし」は、コラムとECを共通の名前でシームレスにつなぐブランド・サービスです。コラム（このサイト）とオンラインショップの呼び名は、どちらも「絵本のような暮らし」です。
- 親子の時間研究所は、親子向けの商品ブランドとして紹介します。
- えほんやさんMOEは研究所の配下から外し、「絵本のような暮らし」側の店舗ブランドとします。トップ末尾から公式サイトへ直接案内し、`/oyako-brands/` には載せません。
- ママサポーターの扱いは変えず、引き続き `/oyako-brands/` に載せます。
- PICOページ（`/pico`）は、現在の内容で社内了承済みです。

これに合わせて、トップ末尾の案内を「PICO」「親子の時間研究所」「えほんやさんMOE」の3項目にし、`/oyako-brands/` の冒頭の文と掲載項目、`/contact` のよくある質問の呼び名、プライバシーポリシーの担当部署、`/about` の `/concept` へのリンク文言を変えました。過去の記事・法務原稿・メタ情報（titleの末尾など）にある「親子の時間研究所」は、まとめて名称変更していません。

2026-11-17の説明に合わせて、トップ末尾の案内を「PICO」と「親子の時間研究所」の2枚のカードにし、ヘッダー・フッター・トップ・`/concept` の「Presented by 親子の時間研究所」を外しました。フッターの「親子の時間研究所のブランド」は「親子の時間研究所について」に変えました（リンク先は `/oyako-brands/` のまま）。説明と食い違う既存の表記は [P7](#p7) に記録しています。

## 工程

1. **ローカル確認**（実施中）
   - `npm run build` → `npm test` → `npm run serve:dist` → `node scripts/verify-browser.mjs` の順に実行します（手順は [renewal/README.md](../../renewal/README.md)）。
2. **確認サイトでの関係者レビュー**（成果物と手順は準備済み。アップロードは別途指示）
   - URLは `https://renewal-review.oyakonojikanlabo.jp/` です。配置の手順は [確認サイトへの配置](#確認サイトへの配置) にあります。
   - 本番とは出力先と転送先を分けます。たとえば別のサブドメイン、または別ディレクトリです。
   - アクセス制限（Basic認証など）、noindex、robots.txtの全拒否を設けます。ビルドは `npm run build:review` です。noindexと全拒否は、ビルド側ですでに対応しています。
   - アップロードは本番の `deploy-production.mjs` とは別の手順にします。本番用のsecretsは使いません。
3. **修正**：レビューの指摘を反映し、確認サイトを更新します。
4. **公開手順のリハーサル**：確認サイトで、公開日と同じ手順を最初から最後まで通します（[P8](#p8)）。
5. **公開**：指定日時に自動で切り替えるか、当日に手動で切り替えるかは、公開日が決まってから判断します（[公開当日](#2-公開当日に実施する作業)）。

## 確認サイトへの配置

確認サイト `https://renewal-review.oyakonojikanlabo.jp/` に、関係者が公開時に近い見た目と導線で確認できる状態のリニューアル版を置く手順です。同じサブドメインで、のちに公開手順のリハーサル（[P8](#p8)）も行います。

- 状態：準備済み（2026-11-18）。サブドメインはXserverで作成済みで、反映待ちです。アップロード、Basic認証の設定、Xserver上での確認はまだ行っていません。
- 本番の `.htaccess`・`scripts/deploy-production.mjs`・本番のsecretsは使いません。WordPressのプレビュー先（`PREVIEW_FRONTEND_URL`）も変えません。

### 確認サイトのビルドの内容

`npm run build:review`（`RENEWAL_ENV=review`）の成果物です。

- 全ページnoindex、`robots.txt` は全拒否、GTMは出力しません（`tests/dist.test.mjs` で検査）。
- リンクの「未実装」などの印、右下の「確認用一覧」への入口、404画面の確認用の説明は出しません。確認用一覧 `/review/` は生成するため、作業者はURLを直接開いて使います。ローカル（`RENEWAL_ENV` 未指定）では、これまでどおりすべて表示します（`src/config/env.ts` の `SHOW_REVIEW_MARKS`）。
- トップの号数と「仮」の表示は、確認環境だけの表示として残ります（[P7](#p7)）。
- canonical・`og:url`・`og:image` は公開予定URL（`https://oyakonojikanlabo.jp/…`）のままです。画面内のリンクは相対パスのため、確認サイトの中で移動します。本文中の `https://oyakonojikanlabo.jp/…` と `cms.oyakonojikanlabo.jp/<slug>/` のリンクも、ビルド時に相対パスへ付け替えます（`src/lib/content/links.ts`）。

### 配置するもの

| 配置するもの                                                | 配置先（サブドメインのドキュメントルート）                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `renewal/dist/` の中身すべて（`dist` フォルダ自体ではない） | ドキュメントルート直下                                                                |
| `renewal/deploy/htaccess-review.conf`                       | ドキュメントルート直下の `.htaccess`（下の手順4で、パネルが書いた認証の行と合わせる） |

ドキュメントルートは、サーバーパネルの「サブドメイン設定」で確認します。Xserverの初期設定では `/home/<サーバーID>/oyakonojikanlabo.jp/public_html/renewal-review/` のように、本番の `public_html` の中に作られます（推測。パネルで確認すること）。その場合でも、本番のデプロイは `public_html` 直下の未知のディレクトリを削除しないため（`scripts/deploy-production.mjs`）、確認サイトのファイルは本番の自動公開で消えません。本番の `public_html` 直下のファイルと、本番の `.htaccess` には触れません。

### 手順

1. 最新のデータでビルドと検査をします。
   ```bash
   cd renewal
   npm ci
   npm run build:review
   npm test
   npm run serve:dist                 # 別の端末で npx astro dev も起動して
   node scripts/verify-browser.mjs    # 「ビルド結果（review）」の項目を含めて全件OKを確認
   ```
2. サーバーパネルの「サブドメイン設定」で、`renewal-review.oyakonojikanlabo.jp` のドキュメントルートを確認します。「SSL設定」で、このサブドメインに無料独自SSLが設定されているかも確認します（未確認）。
3. **ファイルを置く前に**、サーバーパネルの「アクセス制限」で、確認サイトのフォルダにユーザーとパスワードを登録し、アクセス制限をONにします。認証情報はリポジトリやチャットに書かず、関係者には別の方法で伝えます。
   - 認証なしで拒否されることを確かめます：`curl -sI https://renewal-review.oyakonojikanlabo.jp/` が `401` と `WWW-Authenticate: Basic` を返すこと。ドキュメントルートが本番の `public_html` の中にある場合は、`curl -sI https://oyakonojikanlabo.jp/renewal-review/` も `401` になること。
4. ドキュメントルートの `.htaccess`（パネルが認証の行を書き込んだもの）をダウンロードし、手元に控えます。その下に `htaccess-review.conf` の内容をそのまま追記します。パネルが書いた行（`AuthUserFile`・`AuthType`・`require valid-user` など）は消しません。合わせたファイルはリポジトリに入れません。
5. `renewal/dist/` の中身をドキュメントルートへアップロードし、手順4の `.htaccess` を置きます。
6. もう一度、認証なしで `401` になることを確かめます（`.htaccess` の置き換えで認証の行が消えていないかの確認）。そのうえで、認証付きで下の「配置後の確認」を行います。

### 配置後の確認

`curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' -u <ユーザー> https://renewal-review.oyakonojikanlabo.jp<パス>` で確認します。ローカルのApache（macOS標準の httpd 2.4）では、2026-11-18にこの表のとおりになることを確認済みです。

| パス                                                                                 | 期待する結果                                                                |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `/`・`/concept`・`/about`・`/pico`・`/contact`・`/privacy-policy`・`/notationbased`  | 200                                                                         |
| `/<記事slug>`（日本語slugを含む）・`/series/toyotakazuhiko`                          | 200（記事が404になる場合は、下の「Xserver上でしか確認できないこと」を参照） |
| `/archive`・`/archive/page/2`・`/tag/<slug>`・`/search?q=絵本`・`/features`          | 200                                                                         |
| `/event`・`/event?category=…`・`/event/<slug>`                                       | 200                                                                         |
| `/oyako-brands/`                                                                     | 200（Astro版。h1「親子の時間研究所について」）                              |
| `/oyako-brands`・`/oyako-brands/index.html`                                          | 301 → `/oyako-brands/`                                                      |
| `/tags/<slug>`                                                                       | 301 → `/tag/<slug>`                                                         |
| `/review`                                                                            | 301 → `/review/`（`/review/` は200）                                        |
| `/`・`/archive`・記事・`/series/<slug>`・`/event`・`/review/` などのHTML             | `Cache-Control: private, max-age=60, must-revalidate`（トップを含む）       |
| `/_astro/*.css`・`/_astro/*.js`・`/_astro/*.webp`                                    | 200、`Cache-Control: private, max-age=31536000, immutable`                  |
| `/robots.txt`                                                                        | 200、`Disallow: /`                                                          |
| すべての応答                                                                         | `X-Robots-Tag: noindex, nofollow`                                           |
| `/no-such-page`・`/a/b/c`・`/archive/page/999`・`/event/<存在しないslug>`・`/series` | 404（Astro版の「ページが見つかりません」）                                  |
| 下の「確認サイトで再現しないURL」                                                    | 404（トップは表示しない）                                                   |

ブラウザーでは、トップからヘッダー・フッター・記事カード・検索結果・イベントのリンクをたどり、アドレスバーが `renewal-review.oyakonojikanlabo.jp` のままであることと、CSS・画像が読み込まれることを確かめます。ShopifyとLINE、外部の予約フォームへのリンクは実際のサービスへ移動します。購入・予約・問い合わせの確定操作はしません。

### Xserver上でしか確認できないこと

ローカルでは、`serve-dist.mjs` とローカルのApacheで確かめました。次の点はXserver上で確認します。2026-12-02の移行リハーサル（[P10](#p10)）で、本番用の `.htaccess` について、ドキュメントルート・認証の維持・前段を通ったヘッダー・HTTPSを確認しました。

- `%{DOCUMENT_ROOT}` がサブドメインのドキュメントルートを指すこと。一覧・連載・記事のルールはこの値でファイルの有無を調べます。違う場合は、`/<記事slug>`・`/series/<slug>`・`/archive/page/2` などが404になります。
- パネルで設定したBasic認証が、`.htaccess` の追記後も全URL（`/_astro/`・`/robots.txt`・404を含む）で効くこと。
- `Header`（`Cache-Control`・`X-Robots-Tag`）が、Xserverの前段のキャッシュを通っても付くこと。
- サブドメインのHTTPS。

### 確認サイトで再現しないURL

この節は、確認サイト用のビルド（Astro版だけ）を置いたときの挙動です。本番用の成果物（`dist/release`。React版とURLライフサイクルを含む）での挙動は、2026-12-02の移行リハーサルで確認しました（[P10](#p10)）。

今回の成果物はAstro版だけです。次のURLは確認サイトでは404になります。トップへ転送して表示したことにはしません。`/contact`・`/privacy-policy`・`/notationbased` はAstro版に移行したため（2026-11-27）、確認サイトでも表示できます（`post-pages` のルール）。確認サイトのお問い合わせフォームは、送信すると本番と同じ宛先へ実際に届くため、関係者に送信しないよう伝えます（[お問い合わせの送信先](#お問い合わせの送信先)）。

| URL                                                                                                                                                                      | 画面内のリンク元                                                                          | 確認サイトでの挙動 | 再現に必要なこと                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------- |
| `/contact-pico`・`/culture-school`                                                                                                                                       | `/pico`、記事本文                                                                         | 404                | [P1](#p1) の方式（案AならReact版の成果物と入口HTMLを同梱し、ルールを追加）      |
| `/event/<slug>/reserve`                                                                                                                                                  | イベント詳細（予約先URLの登録がないイベントで受付中のときだけ。2026-11-18時点は該当なし） | 404                | 同上                                                                            |
| `/school-detail/<id>`・`/admin/reservations`・`/contact-us`・`/privacy`・`/company-profile`・`/mypage`・`/signup`・`/login`・WordPress固定ページ（`/monzukuri-bu` など） | 画面内のリンクなし（`/contact-us` は記事本文に1件）                                       | 404                | 同上                                                                            |
| 削除・変更前の記事の旧URL（本文中に約25件。例：`/24-kinds-of-socks-which-i-want-to-wear-every-day/`）、`/dino-pedia/…`                                                   | 記事本文                                                                                  | 404                | URLライフサイクルAPIの認証（[P5](#p5)）。本番でこれらが301・410になるかは未確認 |
| `/lp/…`（`/lp/sunsunkidsvillage/` など）                                                                                                                                 | `/oyako-brands/`、記事本文、イベント詳細                                                  | 404                | 別管理のため確認サイトには置かない                                              |

- キャンペーン枠（CMSの `campaigns.json`）のリンクは `https://oyakonojikanlabo.jp/lp/ehon-socks-award/` の絶対URLで、本番のLPへ移動します。LPは別管理のため、意図した移動先として扱います。
- 本文の一部の画像は `https://oyakonojikanlabo.jp/wp-content/uploads/…` から読み込みます（現行と同じ。移動ではありません）。
- `/preview/` は配置されますが、CMSのプレビュー先は変えないため、確認サイトでは記事のプレビューは使いません。

### 再ビルドして置き直すとき

1. 手順1のビルドと検査をやり直します。
2. 内部配信用のディレクトリ（`_astro`・`post-pages`・`series-pages`・`list-pages`・`tag-pages`・`event-pages`・`review`・`preview`）は、FTPソフトの同期（ミラーリング）機能などで、手元にないファイルをサーバーからも消します。非公開になった記事・イベントのページを残さないためです。
3. ルート直下のファイル（`index.html`・`404.html`・`robots.txt`・`sitemap.xml` など）は上書きします。`.htaccess` と、パネルが作った認証関係のファイルは消しません。`htaccess-review.conf` を変えたときだけ、手順4と同じ方法で `.htaccess` を作り直します。
4. 認証なしの `401` と、「配置後の確認」をもう一度行います。

## 配信構成

### 公開後の各URLの配信元

ビルド後の配置は `renewal/integrations/pack-output.mjs` が作ります。ローカルでは `renewal/scripts/serve-dist.mjs`（:4322）で同じ対応を確認できます。どちらも本番の `.htaccess` そのものではありません。URLと配置の一覧は [renewal/README.md の「URLと出力の対応」](../../renewal/README.md#urlと出力の対応) を参照してください。

| 公開URL                                                                                                                                                                                | 公開後の配信元                                                                                 | 本番での配信ルール                                                                                                                     | 状態                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `/`                                                                                                                                                                                    | Astro `index.html`                                                                             | 既存（ファイルをそのまま配信）                                                                                                         | ルール変更不要                                     |
| `/<slug>`（記事）・`/concept`・`/about`・`/pico`・`/contact`・`/privacy-policy`・`/notationbased`                                                                                      | Astro `post-pages/<slug>.html`                                                                 | 既存の post-pages ルール。Reactの単一階層ルートより前にあるため、`/about`・`/pico`・問い合わせ・法務ページもAstro版になる              | ルール変更不要                                     |
| `/series/<slug>`                                                                                                                                                                       | Astro `series-pages/<slug>.html`                                                               | 既存の連載ルール。`/series` は現行と同じく404                                                                                          | ルール変更不要                                     |
| `/archive`・`/archive/page/<n>`・`/tag/<slug>`（`/page/<n>`）・`/search`・`/features`・`/features/page/<n>`・`/tags/<slug>`（301）                                                     | Astro `list-pages/`・`tag-pages/`                                                              | [htaccess-production.conf](../../renewal/deploy/htaccess-production.conf)                                                              | 準備済み                                           |
| `/event`・`/event/<slug>`（`?category=`・`?sort=` を含む）                                                                                                                             | Astro `list-pages/event.html`・`event-pages/<slug>.html`                                       | [htaccess-production.conf](../../renewal/deploy/htaccess-production.conf)。公開中でないslugは404                                       | 準備済み                                           |
| `/preview/`                                                                                                                                                                            | Astro `preview/index.html`                                                                     | ディレクトリとして配信。`private, no-store, max-age=0`・`X-Robots-Tag: noindex, nofollow`・`Referrer-Policy: no-referrer`              | 準備済み                                           |
| `/_astro/*`                                                                                                                                                                            | ハッシュ付きのCSS・JS・画像                                                                    | `public, max-age=31536000, immutable`                                                                                                  | 準備済み                                           |
| `/sitemap.xml`・`/robots.txt`                                                                                                                                                          | Astro（ルート）                                                                                | 既存                                                                                                                                   | ルール変更不要                                     |
| 存在しないURL                                                                                                                                                                          | Astro `404.html`                                                                               | `ErrorDocument 404 /404.html`。どのルールにも当たらないURLは最後に404                                                                  | 準備済み                                           |
| `/event/<slug>/reserve`・`/contact-pico`・`/culture-school`・`/school-detail/<id>`・`/admin/reservations`・WordPress固定ページ（`/monzukuri-bu` ほか、`src/routes/staticWpRoutes.ts`） | 現行React                                                                                      | 同梱するReactの入口 `react-app.html` へ渡す（P1 案A）。予約はAstro版に詳細があるイベントだけ。対象外のURLは404                         | 準備済み                                           |
| `/company-profile`→`/about`、`/privacy`→`/privacy-policy`、`/contact-us`→`/contact`、`/mypage`・`/signup`・`/login`→`/`                                                                | 現行Reactの画面内の転送                                                                        | サーバー側で転送：`/company-profile`・`/privacy`・`/contact-us` は301、`/mypage`・`/signup`・`/login` は302（会員機能が無効のため）    | 準備済み                                           |
| `/lp/`                                                                                                                                                                                 | 別管理（サーバー上のファイル）                                                                 | 既存の除外ルールと rsync の保護                                                                                                        | 現行どおり維持                                     |
| `/oyako-brands/`                                                                                                                                                                       | 公開までは別管理（サーバー上の準備中ページ）。切り替え後はAstro `post-pages/oyako-brands.html` | 別管理の除外を残す。切り替え用の3行は [htaccess-production.conf](../../renewal/deploy/htaccess-production.conf) の先頭にコメントで用意 | Astro版は実装済み・配信は未切り替え（[P13](#p13)） |
| 削除・非公開にした記事などの301・410                                                                                                                                                   | CMSのURLライフサイクルAPI                                                                      | `npm run assemble:prod` が `OJL URL LIFECYCLE` ブロックに挿入（既存の `scripts/postbuild.mjs` を使用。CMSの出力を一部変換。下記）      | 準備済み。認証付きの取得は未実施（[P5](#p5)）      |

### 公開後の `.htaccess` の適用順序（2026-12-02確定）

元ファイルは [renewal/deploy/htaccess-production.conf](../../renewal/deploy/htaccess-production.conf)（`OJL FRONTEND` ブロック全体）です。リポジトリ直下の `.htaccess` は現行React版の公開用で、切り替えまで変更しません。上から順に評価されます。

1. URLライフサイクルAPI用の `SetEnvIf`、`/lp/`・`/oyako-brands/` の除外（現行と同じ）
2. キャッシュの印：`_astro/` と同梱するReactの `assets/` は `public, max-age=31536000, immutable`、HTML（トップ・記事・一覧・イベント・Reactの入口）は `public, max-age=60, must-revalidate`、`/preview/` は `private, no-store, max-age=0` と `X-Robots-Tag: noindex, nofollow`・`Referrer-Policy: no-referrer`
3. `404.html`・`410.html` の通常配信、`ErrorDocument 404 /404.html`・`ErrorDocument 410 /410.html`（応答本文はAstro版の画面。どちらもnoindex）
4. タグ別一覧の2ページ目以降。CMSの構造ルール（`/tag/<slug>/page/<n>` → `/tag/<slug>` の301。本番で稼働中）より前に置かないと、Astro版のページに届きません。Astro版にページがないときは従来どおり301になります
5. URLライフサイクルの301・410
6. 連載、一覧・タグ・検索・特集・イベント、イベント予約（Astro版に詳細があるイベントだけReactへ）
7. 記事・固定ページ（`post-pages`。`/concept`・`/about`・`/pico`・`/contact`・法務ページを含む）
8. 既存のファイル・ディレクトリをそのまま配信（サーバー上の別管理のファイルを含む）
9. 旧URLの転送：`/privacy`→`/privacy-policy`、`/contact-us`→`/contact`、`/company-profile`→`/about` は301、`/mypage`・`/signup`・`/login`→`/` は302（現行Reactの画面内の転送と同じ転送先）
10. 現行Reactのページ（`react-app.html`）：`/contact-pico`・`/culture-school`・`/school-detail/<id>`・`/admin/reservations`・`/monzukuri-bu`（配下8ページ。`src/routes/staticWpRoutes.ts` と同じ）・`/our-products-lineup`・`/and-the-institute-of-time-for-parents`・`/digital-honor-award-memorial-campaign`
11. 残りはすべて404（トップ・Reactへは渡さない）

日本語URLと末尾スラッシュは現行と同じ扱いです。記事・連載・イベント・一覧は `/<slug>` と `/<slug>/` の両方で同じページを返し、canonicalは末尾スラッシュなしです。

#### 成果物の生成（`npm run assemble:prod`）

`renewal/scripts/assemble-production.mjs` が、公開に必要なものを `dist/release/` にまとめます（パスはリポジトリ直下から。`ASTRO_DIST_DIR`・`REACT_DIST_DIR`・`OUT_DIR` で変更可）。

- 入力：Astro版の本番ビルド（`cd renewal && RENEWAL_ENV=production npm run build` の `renewal/dist`）と、現行Reactの本番ビルド（`npm run build:prod` の `dist/prod`）。
- Astro版の成果物に、Astro版にないReactのファイル（`assets/`・`fonts/`・`icons/`・`images/`・ファビコン類）を加え、Reactの入口 `index.html` を `react-app.html` として置きます。Reactの `post-pages`・`post-cache`・`series-*`・`sitemap.xml`・`lp` などは入れません。404・410の画面はAstro版です（`renewal/src/pages/410.astro` を追加）。
- `.htaccess` は既存の `scripts/postbuild.mjs` で作ります（`HTACCESS_SOURCE` で元ファイルを指定。React版の既定動作は変わりません）。`URL_LIFECYCLE_REQUIRED=true` を常に付けます。
- CMSの出力を、Apacheで意図どおり動く形に変換します（CMS側は変更しません）：`Redirect 301 /旧 /新`（mod_alias）を同じ前方一致の `RewriteRule` に、`RewriteRule` の転送先にある `%`（日本語URLの%エンコード）を `\%` にします。
- 次の場合は非0で停止し、成果物を使わせません：ルールの取得失敗（401など）、`OJL URL LIFECYCLE` ブロックが空・301か410を含まない、Astro版が本番ビルドでない（noindexが付いている）、`404.html`・`410.html`・`sitemap.xml`・`robots.txt` がない、Reactの入口やその参照アセットがない、`lp`・`oyako-brands` が成果物にある、301・410がAstro版のURL（トップ・記事・連載・イベント・一覧・タグ）を隠している。
- 検査は `renewal/tests/routing.test.mjs`（ルールの順序・確認サイト用との一致・変換・衝突の判定）にあります。

#### CMSのURLライフサイクル出力で見つかった既存の問題

2026-12-02に、CMS（`ojl-url-lifecycle-manager.php`）と同じ形式のルールをローカルのApacheで試して見つけました。現行React版の `.htaccess` でも同じ結果です。本番に該当するルールがあるかは、APIの認証がないため未確認です（[P5](#p5)）。

- 英数字のパスに出力される `Redirect 301 /旧slug /新slug` は、単一階層のURLでは後段の `RewriteRule ^[^/]+/?$ - [R=404,L]` が先に応答し、404になります（mod_rewrite がmod_aliasより先に処理するため）。
- 日本語の転送先は `%e8%a7…` の形で出力され、`RewriteRule` の置換で `%8` などが後方参照として解釈されるため、壊れたURLへ転送されます。
- Astro版の成果物では、上の変換で回避しています。現行React版の生成処理は変更していません。

#### ローカルのApacheでの確認（2026-12-02）

macOS標準の httpd 2.4.67 で `dist/release/` を配信し、CMSと同じ形式のサンプルルール（実データではない）と、サーバー上の別管理のファイルを模したもの（`lp/`・`oyako-brands/`・未管理ディレクトリ・`.well-known/`）を置いて、78項目すべてが期待どおりでした。

| 区分           | URLの例                                                                                                                                                                                                                                 | 結果                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Astro版        | `/`・記事（日本語slug、末尾スラッシュあり・なし）・`/concept`・`/about`・`/pico`・`/contact`・法務・連載・`/archive`（`/page/2`）・`/tag/<slug>`（`/page/2`）・`/search?q=絵本`・`/features`・`/event`（`?category=`）・`/event/<slug>` | 200、`public, max-age=60, must-revalidate`                             |
| 静的アセット   | `/_astro/*.css`・Reactの `/assets/*.js`                                                                                                                                                                                                 | 200、`public, max-age=31536000, immutable`                             |
| プレビュー     | `/preview/?p=1`（`/preview` は `/preview/` へ301）                                                                                                                                                                                      | 200、`private, no-store, max-age=0`・`X-Robots-Tag: noindex, nofollow` |
| 301・302       | ライフサイクル（英数字・日本語）、`/tags/<slug>`、`/tag/<slug>/page/99`、`/events/<slug>`、`/privacy`・`/contact-us`・`/company-profile`（301）、`/mypage`（302）                                                                       | 転送先どおり                                                           |
| 410            | ライフサイクル（英数字・日本語）、`/category/…`・`/page/2`・`/feature/f-3`                                                                                                                                                              | 410、Astro版の410画面                                                  |
| 404            | `/no-such-page`（末尾スラッシュあり）・`/a/b/c`・`/archive/page/999`・`/tag/<なし>`・`/features/page/999`・`/event/<なし>`（`/reserve` 含む）・`/series`・`/monzukuri-bu/<なし>`・`/wp-content/uploads/…`・`/_astro/<なし>`             | 404、Astro版の404画面                                                  |
| 現行React      | `/culture-school`・`/contact-pico`・`/school-detail/1`・`/admin/reservations`・`/event/<slug>/reserve`・`/monzukuri-bu`（`/arai`）・固定ページ3件                                                                                       | 200（`react-app.html`）                                                |
| 別管理・未管理 | `/lp/sunsunkidsvillage/`・`/oyako-brands/`（`/oyako-brands` は301）・未管理ディレクトリ・`/.well-known/`                                                                                                                                | サーバー上のファイルをそのまま配信                                     |

成果物の生成は、APIが401のとき・ライフサイクルが `/concept` を転送するときに停止することも確認しました。

#### Xserver上でしか確認できないこと

2026-12-02に、次の1〜3を確認しました（1は [P5](#p5)、2・3は確認サイトでの移行リハーサル（[P10](#p10)））。

- 実際のURLライフサイクルのルール（認証付き）で、Astro版のURLとの衝突がなく、301・410が意図どおりに返ること（[P5](#p5)）。
- `%{DOCUMENT_ROOT}` が本番のドキュメントルートを指すこと、`Header` が前段のキャッシュ（nginx）を通っても付くこと、`ErrorDocument` の本文が返ること。
- デプロイ時の `.htaccess` の差し替え（`mergeHtaccess`）で、XServerが追加した設定がブロック外に残ること（[P3](#p3)・[P4](#p4)）。
- 現行本番では `/wp-content/uploads/…`（記事本文の一部の画像の参照先）がReactのHTMLを200で返しており、画像として表示されていません。Astro版では404になります（現行も表示されていないため、表示の変化はありません）。

### 自動公開の仕組み（2026-12-02確定）

本番の配置は、これまでどおり `.github/workflows/production-deploy.yml` だけで行います。トリガー（mainへのpush、WordPressの `repository_dispatch`（`wordpress_content_changed`）、手動実行）、停止制御（`PRODUCTION_DEPLOY_ENABLED`）、同時実行制御（`concurrency: production-deploy`）、production環境のSecrets・SSHの準備は変えていません。ブランチ上の変更のため、mainにマージするまで現行React版の自動公開には影響しません（WordPressの通知と、mainを選んだ手動実行は、mainのワークフローを使います。手動実行でこのブランチを選んだときだけ、このブランチのワークフローが動きます）。

| 順  | ステップ                                                                                                                                          | 失敗したとき                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 1   | mainを取得（手動実行の `verify_only`・`dry_run` のときだけ、選んだブランチ）                                                                      | 停止                                         |
| 2   | Node.js 24、`npm ci`（ルートと `renewal/`。キャッシュは両方の `package-lock.json`）                                                               | 停止                                         |
| 3   | 既存テスト（`npm test`。配置スクリプトの模擬配置を含む）、`tsc --noEmit`                                                                          | 停止                                         |
| 4   | React版のビルド（`vite build --mode production`。記事JSON・.htaccess は作らない）                                                                 | 停止                                         |
| 5   | Astro版のビルド（`RENEWAL_ENV=production`）と `npm --prefix renewal test`（成果物のSEO・noindex・GTM・プレビューの器の検査を含む）                | 停止                                         |
| 6   | `npm --prefix renewal run assemble:prod`（URLライフサイクルの取得・変換・衝突検査。ルール行の件数をログに出す）                                   | 停止                                         |
| 7   | `npm run validate:prod`（.htaccess の必須項目、サイトマップの全URLが配信ファイルに届くこと、全HTMLのアセット参照）                                | 停止                                         |
| 8   | ローカルのApache 2.4で `dist/release` を配信し、`renewal/scripts/smoke-release.mjs` で代表のURLとURLライフサイクルの実例（301・410を各1件）を確認 | 停止（不正な .htaccess はここで500になる）   |
| 9   | SSHの準備と `npm run deploy:prod`（配置元 `dist/release`。`dry_run` ではサーバーを変更しない）                                                    | 停止。配置途中の失敗は下の順序で被害を限定   |
| 10  | 公開結果の確認（本番に対して8と同じスクリプト。30秒間隔で3回まで）                                                                                | ワークフローが失敗になる（配置は済んでいる） |
| 11  | 実行内容の記録（トリガー・実行内容・理由・対象コミット・管理ディレクトリ）                                                                        | —                                            |

手動実行の入力：

- `dry_run`：選んだブランチをビルドし、サーバーに接続して同期計画だけを表示します（rsync の `--dry-run`。SSHで行うのはマーカーの確認と `.htaccess` の読み取りだけで、サーバーは変更しません。公開結果の確認とShopifyの同期は行いません）。2026-12-02に、mainを取得する構成から変えました（mainにはAstro版がないため、マージ前の成果物で同期計画を確かめられなかったため）。mainを選べば従来どおりmainの同期計画になります。
- `verify_only`（追加）：選んだブランチをビルドし、6〜8まで行います。SSHの準備・配置・公開結果の確認は行いません。production環境のSecretsのうち、使うのは `URL_LIFECYCLE_API_TOKEN` だけです。

配置の順序（`scripts/deploy-production.mjs`）：

1. 管理ディレクトリへ追加・更新だけを行う（`_astro`・`assets`・`fonts`・`icons`・`images` → `event-pages`・`list-pages`・`post-pages`・`preview`・`series-pages`・`tag-pages`）
2. ルート直下のファイル（`react-app.html`・`404.html`・`410.html`・`sitemap.xml` など）。`index.html` はまだ置かない
3. `.htaccess` の `OJL FRONTEND` ブロックを差し替える（XServerの設定は残す）
4. `index.html` を置く（3より前だと、旧ルールでReactのURLにAstro版のトップが返る）
5. 管理ディレクトリから、新しい成果物にないファイルを削除する（切り替え前の画面が参照する古いアセットを先に消さない）

管理ディレクトリと残すもの：

- 管理（削除同期の対象）：上の11ディレクトリ。`_astro`・`list-pages`・`tag-pages`・`event-pages`・`preview` は、2026-12-02時点で本番サーバーに存在しないことを確認しました（同名の既存ディレクトリを消すおそれはありません）。
- 管理から外して残す：`post-cache/`・`series-cache/`（React版の記事JSON）。初回公開では削除しません。`.htaccess` の専用ルールがなくなるため、既存ファイルとしてそのまま配信されます（公開済み記事の内容で、新たに公開される情報はありません）。切り戻し（React版の再配置）では、React版のスクリプトがこれらを再び同期します。公開時には削除せず、安定稼働を確認してから整理します（2026-12-02決定）。
- 同期・削除しない：`/lp/`・`/oyako-brands/`・`.well-known/`・`.ojl-deploy-root`・未管理ディレクトリ・ルート直下の既存ファイル（上書きのみ）。

### 本番サーバーの構成（2026-12-02確認）

`ssh IshioroshiyaX` で、読み取りだけを行って確認しました（`ishioroshiya.xsrv.jp:10022`。`CapybaraX` は本番ではありません）。

- 配置先：`/home/ishioroshiya/oyakonojikanlabo.jp/public_html`。`.ojl-deploy-root` の内容は `oyakonojikanlabo.jp`。所有者は接続ユーザー（`ishioroshiya`）で、ディレクトリは755、`.htaccess`・`index.html` は644です。配置に必要な書き込み権限があります。
- rsync：`/usr/bin/rsync` 3.1.3（protocol 31）。GitHub ActionsのUbuntu（3.2.7）との同期は `dry_run` で成功しました。
- 現行の `.htaccess`（274KB・2189行）は全体が `OJL FRONTEND` ブロックで、ブロック外の行はありません。URLライフサイクルは `Redirect 301` 96行・`R=301` 7行・410 1034行で、APIから取得した件数（[P5](#p5)）と一致します。`/oyako-brands/` の除外行はまだありません（Astro版の `.htaccess` で追加します）。準備中ページ `oyako-brands/index.html` は、既存のディレクトリとしてそのまま配信されています。
- 管理ディレクトリの現状：`assets`（51ファイル・1.2MB）、`fonts`（4・7.9MB）、`icons`（7・92KB）、`images`（100・30MB）、`post-pages`（199・16MB）、`series-pages`（2・32KB）。`_astro`・`event-pages`・`list-pages`・`preview`・`tag-pages` はありません。
- 管理しないもの：`post-cache`（6.3MB）、`series-cache`、`series-index.json`、`lp`（78MB）、`oyako-brands`（準備中ページ。公開当日に作業フォルダへ移す。[P13](#p13)）、`react`（50MB）、`renewal-review.oyakonojikanlabo.jp`（確認サイト）、`*.oyakonojikanlabo.jp` のサブドメイン（`cms`・`shop`・`stg` など）、独立したディレクトリ（`ehon-information`・`zukan`・`tumugi` など）。ルート直下の `ads.txt`・`kv6zsv4ztwje.php`・`test.php`・`default_page.png`・`(2025.12.16 19.53).htaccess` も残ります。
- 容量：バックアップの対象（管理ディレクトリ・`post-cache`・`series-cache`・ルート直下のファイル）は合計約62MBです。ファイルシステムの空きは1.2TB（使用率94%）。アカウントごとの上限は `quota` で取得できないため、サーバーパネルで確認します（未確認）。
- 既存の問題：`(2025.12.16 19.53).htaccess` は名前が `.ht` で始まらないため、`https://oyakonojikanlabo.jp/(2025.12.16%2019.53).htaccess` で誰でも読めます（200）。認証情報は含まれていません。公開当日のバックアップの際に、公開ディレクトリの外の作業フォルダへ移します（[D2](#d2)）。

### HTMLのキャッシュ（Cache-Control）

HTMLにはトップを含めて `max-age=60, must-revalidate` を付けます。ヘッダーがないと、ブラウザーが独自の判断で古いHTMLを使い続けることがあります。2026-11-27には、確認サイトでトップの「読み物」だけが古いまま表示されました。再読み込みすると最新になりました。

| 環境       | HTML（トップを含む）                   | `/_astro/` のハッシュ付きファイル      | 設定ファイル                                                                             | 状態                                                               |
| ---------- | -------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 確認サイト | `private, max-age=60, must-revalidate` | `private, max-age=31536000, immutable` | [renewal/deploy/htaccess-review.conf](../../renewal/deploy/htaccess-review.conf)         | 確認サイトに反映済み（2026-12-02時点で `OJL REVIEW` ブロックあり） |
| 本番       | `public, max-age=60, must-revalidate`  | `public, max-age=31536000, immutable`  | [renewal/deploy/htaccess-production.conf](../../renewal/deploy/htaccess-production.conf) | 確認サイトで確認済み（2026-12-02）。本番未反映                     |

- 確認サイトはBasic認証の内側にあるため、`private` にして、ブラウザー以外の共有キャッシュに保存させません。本番は公開ページのため `public` のままにします。
- トップ（`/` と `index.html`）はどの書き換えルールにも一致せず、そのまま配信されます。そのため、記事・一覧と同じ印（`OJL_PRERENDERED_POST`）を付けるルールを別に置きます。本番では `htaccess-production.conf` の `mod_headers` のブロック、確認サイトでは `htaccess-review.conf` の `mod_headers` のブロックにあります。`tests/routing.test.mjs` で、この行と確認サイトの `private` を検査しています。
- 2026-11-27に、本番の応答ヘッダーを `curl -sI` で確認しました。記事（`/pandorobou-202611`）と連載（`/series/toyotakazuhiko`）には `public, max-age=60, must-revalidate` が付いています。トップ `/`、Reactの `/archive`・`/contact-pico`、404には付いていません。本番の `.htaccess` は変更していません。
- ローカルのApache（macOS標準の httpd 2.4.67）で、2026-11-27に次のとおり確認しました。
  - 確認サイト（`htaccess-review.conf`）：`/`・`/index.html`・`/archive`・`/about`・記事・連載・`/event`・`/review/` が `private, max-age=60, must-revalidate`、`/_astro/` が `private, max-age=31536000, immutable`、`/preview/` が `private, no-store, max-age=0`。
  - 本番相当（2026-11-27時点。直下の `.htaccess` の連載ブロックの直後に一覧のルールを挿入）：`/`・`/index.html`・`/archive`・`/about`・記事・連載・`/event`・`/contact-pico`（Reactへ渡す `index.html`）が `public, max-age=60, must-revalidate`。
  - 本番相当では、`/_astro/`・`/preview/` にヘッダーが付きませんでした（2026-12-02に `htaccess-production.conf` で対応。上の「ローカルのApacheでの確認」）。404に `public, max-age=60` が付くのは、`ErrorDocument 404 /index.html` が `index.html` を返すためです。P2で `/404.html` に変えると付かなくなります。

### お問い合わせの送信先

`/contact` のフォーム（`renewal/src/components/react/ContactForm.tsx`、処理は `renewal/src/lib/contact/submit.ts`）は、現行React版と同じ送信先・同じ送信データです。新しい送信の仕組みは作っていません。

- 送信の順序：画像があれば Supabase Storage（バケット `contact-attachments`、パス `contact-attachments/<日付>/<requestId>/<n>_<ファイル名>`）へアップロードし、公開URLを付けて Supabase Function `send-mail` を1回だけ呼びます。`send-mail` が管理者への通知メール・自動返信メール（Resend）と `contact_messages` への保存を行います。
- ブラウザーに含めるもの：SupabaseのプロジェクトURLと公開用のanonキーだけです（現行の `src/lib/supabaseClient.ts` と同じ値。`renewal/src/config/site.ts`）。service_roleキー・Resendのキー・宛先は `send-mail` の環境変数にあり、成果物には含めません（`renewal/tests/dist.test.mjs` でanon以外のキーがないことを検査）。
- 現行の `@supabase/supabase-js` は使わず、同じ要求を `fetch` で送ります（依存を増やさないため）。要求の形式は `renewal/tests/contactSubmit.test.ts` で検査しています。
- 計測：現行の `contact_submit` イベントは、Astro版ではGTMの `dataLayer` に `{ event: 'contact_submit', inquiry_type }` として送ります。GA4へ届けるには、GTMにこのイベントのタグを追加する必要があります（未設定。[計測](#計測gtmga4shopify)・[P14](#p14)）。
- スパム対策：現行にもCAPTCHA・トークンなどはありません。Astro版でも追加していません。

| 環境                   | 条件                                                                                                                                                                                                    | 状態                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| ローカル（4321・4322） | 送信すると本番の宛先へ実際に届きます。確認は `scripts/verify-browser.mjs`（応答を模擬）で行い、実送信はしません                                                                                         | 模擬応答で確認済み（2026-11-27）          |
| 確認サイト             | `send-mail` のCORSは、リポジトリのコードでは `Access-Control-Allow-Origin: *`。Storageは既定で全オリジンを許可。デプロイ済みの `send-mail` が同じコードか、確認サイトのドメインから通信できるかは未確認 | 未確認                                    |
| 本番                   | 現行と同じ送信先。Storageのアップロード権限（バケットのRLS）・`send-mail` の環境変数（`ADMIN_TO` など）は現行のまま                                                                                     | 現行で運用中。Astro版からの実送信は未確認 |

### 計測（GTM・GA4・Shopify）

2026-12-01時点の構成と方針です。管理画面の設定は利用者が行い、このリポジトリからは変更しません。

| 対象    | 役割                                                                                                                                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GTM     | コンテナ `GTM-WZ6QF8Z3`（TRINITY タグコンテナ）。Astro版は本番ビルド（`RENEWAL_ENV=production`）だけで出力し、確認サイト・ローカル・プレビュー・`/review/` には出力しません（`renewal/tests/dist.test.mjs` で検査） |
| GA4-A   | `G-1X3MS606B9`。従来のメディア分析用。当面はページビューの送信を維持します（GTMのタグは変更していません）。タグ `oyakonojikanlabo.jp                                                                                | React | 本番`、トリガー `oyakonojikan-React`（ページビュー、Page Hostname が `oyakonojikanlabo.jp` を含む）。名前の「React」は当時のWordPressサイトと区別するためのもので、React固有の条件ではありません |
| GA4-B   | `G-BEJ1X6H7WP`。今後のメディア・EC横断分析用。新しいナビゲーション計測の主な送信先です                                                                                                                              |
| Shopify | Google & YouTube アプリがGA4-Bに接続。旧連携から自動移行されたカスタムピクセル「Google Analytics tag (migrated)」も同じIDへ送っていたため、2026-12-01に接続を解除しました（削除はしていません）                     |

- 2026-12-01 16:14：GTMのバージョン12「親子の時間研究所｜GA4-B横断計測の整備」を公開しました。追加したのはGA4-BのGoogleタグ `oyakonojikanlabo.jp｜GA4-B｜横断計測` です（トリガー：初期化、Page Hostname が `oyakonojikanlabo.jp` と等しいときだけ。ユーザー提供データ・フォーム操作の自動検出はオフ。ブラウザの履歴変更によるページビューは現行React向けにオン）。GA4-Aのタグは変更していません。
- 現行ReactのGA4-B直接送信が止まっていた経緯：React版は `VITE_GA4_B_ID` から gtag.js を読み込んでGA4-Bへ直接送る実装ですが、`.env.production` はgitの対象外で、GitHub Actionsの本番ビルドにはこの値が渡っていません。そのため本番の成果物では送信処理ごと空になっていました（2026-11-28時点の本番JSで確認）。GA4-BはGTMのタグで送る形に改めています。
- 方針：Astro版の計測はGTMに集約します。gtag.js の直接読み込み、React版のGA4-B実装の移植、測定IDや計測用の環境変数の追加はしません。Astro版のコードは `window.dataLayer?.push()` でイベントを送るだけで、GTMがない環境では何もしません。
- クロスドメイン計測：GA4-Bの「ドメインの設定」は、マッチタイプ「含む」・`oyakonojikanlabo.jp`。GTMプレビューとNetworkタブで、GA4-A・GA4-Bのページビューが各1回、他サイト用のタグが発火しないこと、メディアからShopifyへ移ってもGA4-BのクライアントID（cid）とセッションID（sid）が維持されること、既存のUTMが引き継がれることを確認しました（現行React、2026-12-01）。Shopify側は、Networkタブで `page_view`・`view_item`・`add_to_cart`（商品ID・価格・通貨・ページURL）が二重に送られないことを確認済みです。
- UTMと `line_id`：既存の引き継ぎ処理（`src/utils/utm.ts`、Shopifyテーマのカート属性への保存）は変えません。`line_id` は個人を識別する値ではなく、LINEのカードタイプメッセージで何枚目のカードから来たかを表す値です（例：`line_id=01` は1枚目）。運用担当者が手動で付けます。計測のためにUTMや独自のクエリは付けません。

Astro版のヘッダーから送るイベント（`renewal/src/client/site.ts`）：

| イベント           | 送るとき                                                                                           | パラメータ                                                                           |
| ------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `navigation_click` | ヘッダー・全画面メニューのリンクを選んだとき（キーボード、Ctrl／Command＋クリックを含む）          | `nav_item`、`nav_location`、`link_url`                                               |
| `menu_open`        | スマートフォンのメニューボタンで全画面メニューを開いたとき                                         | `nav_location: 'sp_header'`                                                          |
| `menu_close`       | 利用者が明示的に閉じたときだけ（メニュー内のリンク選択・戻る・画面幅の変化で閉じるときは送らない） | `nav_location: 'sp_menu'`、`close_method`（`menu_button`・`close_button`・`escape`） |
| `contact_submit`   | お問い合わせの送信が完了したとき（既存）                                                           | `inquiry_type`                                                                       |

- `nav_item`：`feature`（特集・連載）、`essays`（読み物）、`goods`（絵本と暮らしの道具）、`event`（イベント）、`about`（この場所について）、`online_shop`（オンラインショップ）、`search`（検索）、`logo`（ロゴ）。表示名ではなく、`renewal/src/config/site.ts` の `navId` とヘッダーの `data-nav-item` の固定値です。
- `nav_location`：`pc_header`（PCのヘッダー全体）、`sp_header`（スマートフォンのヘッダーバーの検索・ロゴ）、`sp_menu`（全画面メニュー内）。
- `link_url`：`origin + pathname + hash`。クエリ（UTM処理が外部リンクに付ける `utm_*`・`line_id` など）は除きます。
- GTMは前のイベントの値を持ち越すため、ヘッダーのイベントでは使わないパラメータ（`nav_item`・`link_url`・`close_method`）も毎回 `undefined` で上書きします。
- 確認：`renewal/scripts/verify-browser.mjs` が、テスト用の `dataLayer` を注入して送信内容・回数を確かめます（実際のGA4・Shopifyへは通信しません）。

未検証の事項：

- GTMのバージョン12公開後の、通常アクセスでの通信
- Astro版の公開後の、メディアとShopifyの横断計測（cid・sidの維持）
- Astro版での、ブラウザの履歴変更による余分なページビューの有無（GA4-BのGoogleタグで有効。トップ内の `/#goods` へのリンク、下層ページから来たときの `history.replaceState`（`/#goods`）、戻る・進むで、`page_view` が増えないこと）
- GA4-Aのページビュー：トリガーは通常のページビューで、Astro版のページ読み込みでも発火する設定です（2026-12-01にGTMで確認）。Astro版の公開後に、実際に受信できているかは未確認です
- GA4-Aのホスト名の条件は「含む」のため、`oyakonojikanlabo.jp` を含むサブドメインでも発火します。Astro版は本番ビルド以外にGTMを出力しませんが、本番ビルドをサブドメイン（確認サイトなど）で開くとGA4-Aへ送られます。現行Reactはホストを問わずGTMを出力するため、Reactの確認環境（`stg.oyakonojikanlabo.jp` など）を開いたときにGA4-Aへ送られていないかも未確認です
- Shopifyの購入完了イベントと、サーバー側の計測
- Shopifyから通信している用途不明の測定ID `G-13SR423KTV`（今回は対象外）
- 旧カスタムピクセルの完全な削除（接続解除のみ）
- 過去の重複計測（旧ピクセルとアプリの二重送信）によるデータへの影響
- GA4-AとGA4-Bを将来1つにまとめるかは未決定です

## 1. 公開前に解決する事項

### P1

現行（React）のまま残すページの配信方法を決めて実装する

- 状態：案Aに決定（2026-12-02、ユーザー判断）。配信設定と成果物の生成は準備済み。2026-12-02の移行リハーサルで、確認サイト（Xserver）上のReact版の配信（`react-app.html` で200）と転送（301・302）を確認しました（[P10](#p10)）。本番での確認と、お問い合わせの実送信は公開直後に行います（[A1](#a1)・[A5](#a5)）
  - 決定内容（2026-12-02）：Astro版にないページは、現行Reactの成果物を同梱して配信します（入口は `react-app.html`）。Reactへ渡すのは、[適用順序](#公開後の-htaccess-の適用順序2026-12-02確定) の10に挙げたURLだけで、ほかの未知のURLは404です。現行Reactが画面内で転送していた旧URLは、同じ転送先へサーバーで転送します（`/privacy`・`/contact-us`・`/company-profile` は301、`/mypage`・`/signup`・`/login` は302）。Reactの画面内のリンク（ヘッダーなど）からは、React版の画面へSPAとして移動します。再読み込みするとAstro版になります。
  - 解決した範囲（2026-11-27）：問い合わせ `/contact`、プライバシーポリシー `/privacy-policy`、特定商取引法に基づく表記 `/notationbased` をAstro版に移しました（`post-pages/<名前>.html`。既存の post-pages のルールで、Reactのルートより先に配信されます）。法務文書は現行と同じWordPressの固定ページからビルド時に取得し、フォームは現行と同じ送信先です（[お問い合わせの送信先](#お問い合わせの送信先)）。ローカルでの表示と、模擬応答での送信の確認までが済んでいます。確認サイト・本番での配信と実送信は未確認です。
  - 解決した範囲（2026-11-17）：イベント一覧 `/event` とイベント詳細 `/event/<slug>` をAstro版に移しました。`/pico` もAstro版に移しました（`post-pages/pico.html`。既存の post-pages のルールで、Reactのルートより先に配信されます）。ヘッダー・モバイルナビ・トップのイベント欄・`/concept` の「イベントを見る」からの移動先は、Astro版のページになります。
  - 残る範囲：イベント予約 `/event/<slug>/reserve` は現行Reactのままです。Astro版の詳細ページは、予約先URL（`reservationOverrideUrl`）の登録がないイベントで受付中のときだけ、このページへリンクします（React版と同じ条件）。2026-11-17時点の受付中のイベントは、すべて予約先URL（Googleフォーム）が登録されているため、このリンクは表示されていません。スクール（`/culture-school`・`/school-detail/<id>`）・PICOへのお問い合わせ（`/contact-pico`）、旧URLの転送（`/privacy`→`/privacy-policy`、`/contact-us`→`/contact`）など、配信表の「現行React」の行も残っています。Astro版の `/pico` は、このうち `/culture-school` と `/contact-pico` へリンクしています。
- 何をするか：残る範囲について、次のどちらかを決めて実装します。
  - 案A：React版も引き続きビルドし、Astro版と同じ成果物に入れる。Reactの入口HTMLは `index.html` 以外の名前に変え、`.htaccess` のReact向けルートと最後のフォールバックをその入口HTMLへ向けます。Reactの `assets/`・`fonts/`・`icons/`・`images/` は管理ディレクトリに残します。
  - 案B：対象のページをすべてAstro版に移してから公開する。
- 対象：配信表の「現行React」の行、`.htaccess` のReact向けルート（`RewriteRule ^(?:about|...)/?$ index.html`）、`src/App.tsx`
- 理由：公開後はルートの `index.html` がAstro版のトップになります。現行の `.htaccess` のままでは、イベント予約・問い合わせ・法務ページなどを開くとトップページが表示されます。これらのページへは、フッターの法務・お問い合わせ、`/about` のお問い合わせフォーム、イベント詳細の「予約する」（予約先URLがないとき）、`/pico` の各リンクから移動します。
- 確認方法：確認サイトで配信表のReactの各URLを開き、該当する画面が表示されることを確認します。イベント予約と問い合わせはテスト送信まで行います。問い合わせはAstro版のため、下の「公開前の実送信確認」で確認します。
- 公開前の実送信確認（問い合わせ。未実施）：関係者と日時を決めてから、確認サイトまたは本番で1回だけテスト送信します。種別は通常の宛先になるもの（「その他ご相談」など）を選び、画像を1枚添付します。管理者への通知メール・自動返信・`contact_messages` の行・画像の公開URLを確認し、テストの行と画像は運用者が削除します。PICO宛て（種別「PICO豊中について」）を確かめる場合は、PICOの担当者に事前に伝えます。転送するURLは転送先とステータスを確認します。
- 補足：案Aでは、ReactのページだけがAstro版とは異なるデザインになります。その状態で公開してよいかの判断も必要です。

### P2

本番 `.htaccess` の新しい内容を確定する

- 状態：準備済み（2026-12-02）。[renewal/deploy/htaccess-production.conf](../../renewal/deploy/htaccess-production.conf) に、下の項目をすべて反映しました。ローカルのApacheと、確認サイトでの移行リハーサル（2026-12-02、[P10](#p10)）で確認済み。本番には未適用。[P13](#p13) の3行の有効化が残っています
- 何をしたか：本番の `OJL FRONTEND` ブロックの元を、Astro版用に別ファイルで作りました（リポジトリ直下の `.htaccess` は現行React版の公開に使うため変えていません）。公開時はこのファイルから作った成果物の `.htaccess` を使います（`npm run assemble:prod`）。
  - 一覧の配信ルールを追加する（準備済み。旧 `htaccess-lists.conf` は `htaccess-production.conf` に統合）
  - トップを含むHTMLに `Cache-Control: public, max-age=60, must-revalidate` を付ける。（準備済み。[HTMLのキャッシュ](#htmlのキャッシュcache-control)）
  - `ErrorDocument 404` を `/404.html` に変え、最後に残ったURLはすべて404にする（準備済み）
  - `_astro/` のハッシュ付きファイルを長期キャッシュの対象にする。Astroのファイル名は `名前.ハッシュ.拡張子` の形で、現行の `assets/…-ハッシュ` の条件には一致しません（準備済み）
  - `/preview/` に `Cache-Control: no-store` と `X-Robots-Tag: noindex` を付ける（準備済み。確認サイトと同じく `Referrer-Policy: no-referrer` も付ける）
  - React向けのルートとフォールバックを [P1](#p1) の方式に合わせる（準備済み）
  - `/lp/`・`/oyako-brands/` の除外と、URLライフサイクルAPI用の `SetEnvIf` を残す（現行どおり）
  - `410.html` をAstro版の成果物に含める。ルート直下のファイルは上書きだけで削除されないため、現在のサーバーには残りますが、成果物に含めておきます（準備済み。Astro版の `410.astro` から生成し、ルート直下に置く）
- 理由：Astro版の配置と、現行のSPA前提のルールが合わないためです。
- 確認方法：確認サイトに同じ `.htaccess` を置きます。受け入れテストの「既存URLの確認」で、配信表の各URLが意図したステータス（200・301・404・410）を返すことを確認します。
- 補足：本番の `.htaccess` はデプロイ時に `OJL FRONTEND` ブロックだけを差し替えます（`scripts/deploy-production.mjs` の `mergeHtaccess`）。XServerが追加した設定は残ります。

### P3

デプロイスクリプトの管理ディレクトリを新しい出力に合わせる

- 状態：準備済み（2026-12-02）。本番では未実行
- 何をしたか：`scripts/deploy-production.mjs` の `MANAGED_DIRECTORIES`・配置元（既定 `dist/release`）・配置の順序を変えました（[自動公開の仕組み](#自動公開の仕組み2026-12-02確定)）。
- 確認したこと：
  - `scripts/deploy-production.test.mjs` に、偽の `ssh` でローカルのディレクトリを本番に見立てた同期のテストを追加しました（CIの `npm test` でも動きます）。dry-runで何も変わらないこと、管理ディレクトリだけが入れ替わり、別管理・未管理・`post-cache`・XServerの設定が残ること、デプロイ先のマーカーがないと何も変えずに停止することを確かめます。
  - 実際の `dist/release` を、現行React版の成果物と別管理のファイルを置いた模擬配置先へ配置しました。dry-runでは527ファイルすべてが変わらず、本同期後は管理ディレクトリが成果物と一致し、旧アセットとAstro版にない記事が削除され、`lp`・`oyako-brands`・`post-cache`・`series-cache`・未管理ディレクトリ・XServerの設定が残りました。
- 本番への `dry_run`（2026-12-02、[run 46897715983](https://github.com/blue-capybara/project-oyakonojikanlabo/actions/runs/46897715983)、コミット `82d886cf`）：ブランチのAstro版の成果物で、本番のSecretsを使って同期計画を出しました。全ステップ成功（公開結果の確認とShopifyの同期はスキップ）。
  - 新規210ファイル：`_astro` 70、`tag-pages` 79、`event-pages` 26、`list-pages` 20、`post-pages` 7（`about`・`concept`・`contact`・`notationbased`・`pico`・`privacy-policy`・`oyako-brands`。`oyako-brands.html` は除外ルールのため [P13](#p13) まで配信されません）、`preview` 1、ルート直下7（`react-app.html`・`404.html`・`favicon.webp`・ロゴ画像4つ）
  - 内容の更新206ファイル：`post-pages` 199（React版の事前描画HTMLをAstro版に置き換え）、`series-pages` 2、`.htaccess`、`index.html`、`410.html`・`robots.txt`・`sitemap.xml`
  - 時刻だけの更新169ファイル：`assets` 51・`fonts` 4・`icons` 7・`images` 100・ルート直下のアイコン類7（内容は同じ）
  - 削除0件。保護対象（`lp`・`oyako-brands`・`post-cache`・`series-cache`・`series-index.json`・未管理ディレクトリ・`.ojl-deploy-root`・`ads.txt` など）は同期計画に含まれません。
  - 書き込みがないことの確認：実行の前後で、本番のルート直下と管理ディレクトリ・保護対象の一覧（パス・サイズ・更新時刻）のハッシュが一致しました。
  - サーバーのファイル一覧と手元の `dist/release` を照合した予測と、件数が一致しました。
- 未確認：本同期。管理から外した `post-cache` などの整理（安定稼働後）。

### P4

本番ワークフローのビルド・検査・公開後確認をAstro版に切り替える

- 状態：準備済み（2026-12-02）。GitHub Actions上では未実行（mainにマージするまで、WordPressの通知はmainの現行ワークフローを使います）
- 何をしたか：`.github/workflows/production-deploy.yml` を [自動公開の仕組み](#自動公開の仕組み2026-12-02確定) のとおりに変えました。`validate:prod` はAstro版の成果物向けに書き換え、`assemble:prod` と `renewal/tests/dist.test.mjs` と重なる検査は持たせていません。「公開結果を確認」は `renewal/scripts/smoke-release.mjs` に置き換えました。
- 確認したこと（ローカル、Node 24.22）：ルートと `renewal/` の `npm ci`・テスト・`tsc`、React版・Astro版の本番ビルド、`assemble:prod`（URLライフサイクルはCMSと同じ形式のサンプル）、`validate:prod`（サイトマップ236件・HTML 338件）、ローカルのApacheでの `smoke-release.mjs`（21件）。停止の確認：ルールの正規表現が壊れている（`assemble:prod` で停止）、Apacheが解釈できない行（Apacheの確認で500になり停止）、参照先のアセットがない（`validate:prod` で停止）、配置元がない（`deploy:prod` で停止）。
- GitHub Actionsでの実行（2026-12-02）：
  - 最初の `verify_only`（run 46893877303）は「既存テストを実行」で失敗しました。配置スクリプトのテストで使う偽の `ssh` が、GNU rsync（Ubuntu）が渡す `-l <ユーザー> <ホスト>` に対応しておらず、ホスト名をコマンドとして実行したためです（macOSのrsyncはこの形で渡さないため、ローカルでは起きませんでした）。テストだけの問題で、配置スクリプトは変えていません。コミット `884042fa` で直しました。
  - 再実行の [run 46894326889](https://github.com/blue-capybara/project-oyakonojikanlabo/actions/runs/46894326889)（コミット `884042fa`）で全ステップが成功しました。Ubuntuの `apache2` で `smoke-release.mjs` の22件がすべて期待どおりでした。
  - `dry_run` は [P3](#p3) のとおり成功しました。
- 未確認：本番での「公開結果を確認」（配置後に初めて動きます）。
- 補足：記事数・連載数と現行サイトマップの照合は入れていません。サイトマップの全URLが配信ファイルに届くことは確かめます。

### P5

URLライフサイクルAPIの認証を通した本番ビルドと検査を完了する

- 状態：完了（2026-12-02、[run 46894326889](https://github.com/blue-capybara/project-oyakonojikanlabo/actions/runs/46894326889)。トークンはproduction環境のSecretsのまま使い、手元には取り出していません。ログにも出ていません）
- 結果：
  - 取得したルール：301が103行（うち `Redirect 301` 96行を前方一致の `RewriteRule` に変換）、410が1034行。転送先の%エンコードの変換は0件（転送先に%エンコードを含むルールがありませんでした）。
  - 衝突検査：Astro版のページを隠すルールは0件（`assemble:prod` が停止しないことで確認）。
  - 成果物検査：サイトマップ236件・HTML 338件の参照がすべて正常。
  - Ubuntuの `apache2` での応答（22件すべて期待どおり）：主要ページ、日本語の記事、タグ一覧の2ページ目、`_astro` と `/preview/` のキャッシュヘッダー、`/culture-school`（React版）、`/privacy` の301、404、410。実データの例は、`Redirect 301` を変換した301（`/artists/aotama-fujitaao`）、完全一致の日本語の301、一覧の410、完全一致の日本語の410、完全一致の410。
- 実行した手順（再実行するときも同じ）：GitHub Actionsで、トークンをログや成果物に出さずに実データで生成・検査します。
  1. このブランチをGitHubへpushします（pushだけではワークフローは動きません。`push` のトリガーはmainだけです）。
  2. Actionsの「本番ビルド・デプロイ」で「Run workflow」を選び、ブランチに `feat/astro-renewal-20261114`、`verify_only` にチェック、`dry_run` はチェックなしで実行します。production環境には保護ルール・ブランチの制限がないため（2026-12-02に確認）、ブランチからでも `URL_LIFECYCLE_API_TOKEN` を使えます。
  3. 「本番成果物をまとめる」のログで、URLライフサイクルのルール行の件数、`Redirect 301` と %エンコードの変換件数を控えます。Astro版のURLとの衝突があればここで停止し、該当するURLとルールが表示されます。
  4. 「ローカルのApacheで配信を確認」のログで、URLライフサイクルの実例（変換した301・日本語の301・410）が期待どおりか確かめます。タグ一覧の2ページ目以降が200になることもここで確かめます。
- トークンの扱い：`scripts/postbuild.mjs` はヘッダーにだけ使い、ログにはエンドポイントだけを出します。成果物（`.htaccess`）にはルールだけが入ります。`verify_only` では成果物をアップロードせず、サーバーにも接続しません。
- 既知の結果（本番の現状、2026-12-02、`curl`）：`/tag/<slug>/page/<n>` は `/tag/<slug>` へ301、`/tags/<slug>`・`/events/<slug>`・`/search/<語>` は301、`/category/…`・`/page/<n>`・`/feature/f-3`・旧記事 `/24-kinds-of-socks-which-i-want-to-wear-every-day/` は410。

### P6

Shopify関連記事の同期を、Astro版の記事HTMLに対応させるか、無効のままにするかを決める

- 決定（2026-12-03）：無効のまま公開します。Astro版のHTMLへの対応は、有効にすると決めたときに行います（下の「何をするか」）。
- 状態：無効のまま（2026-12-02確認）。リポジトリ変数にもproduction環境の変数にも `SHOPIFY_ARTICLES_ENABLED` はありません（個人アカウントのため組織の変数もありません）。ワークフローの同期ジョブは実行されていません。今回は有効・無効を変えていません
  - Astro版の記事HTML（`dist/release/post-pages/*.html`）を `verifyPublicHtml` に渡すと「記事HTMLの識別マーカーがありません」で失敗します。有効にした場合、新規・更新した記事はShopifyに保存されず、エラーとして報告されます。同期済みの記事は変わりません。公開終了した記事は従来どおり非公開になります。
  - 本番ワークフローの `verify_only`・`dry_run` では、同期ジョブを実行しません（`dry_run` は従来どおり）。
- 何をするか：`scripts/shopify-articles.mjs` の `verifyPublicHtml` は公開中の記事HTMLにある `main[data-prerendered-article="true"]` と `script#ojl-post-cache` を検証します。Astro版の記事HTMLにはどちらもありません。同期を有効にする場合は、検証をAstro版に合わせます。
- 理由：本番ワークフローは、リポジトリ変数 `SHOPIFY_ARTICLES_ENABLED` が `true` のとき、デプロイ後にこの同期を実行します（[docs/shopify-related-articles.md](../shopify-related-articles.md)）。
- 確認方法：変数が未設定であることは、2026-12-02に確認しました。有効にする場合は、`scripts/shopify-articles.test.mjs` をAstro版のHTMLで通します。

### P7

本番に出す仮の文言と未確定の表記を確定する

- 状態：確定（2026-12-03）。先方からデザインの承認を得ました。承認済みのページに含まれる文言と写真は、再承認しません。
- 使用許諾が別に要りうる写真（デザインの承認とは別に、権利者・被写体の許諾の有無を確かめるもの。公開を妨げる条件にはしていません）：
  - トップの「親子の時間研究所」のカード：子どもが写った写真（`renewal/src/assets/top/labo-tsumiki.jpg`）
  - トップの「えほんやさんMOE」のカード：公式サイトの画像からの切り出し（`renewal/src/assets/top/moe-shop.png`）
  - `/concept` のカード：とよたかずひこさん、ザ・キャビンカンパニーのお二人と来場者が写った記事の写真
  - `/oyako-brands/`：モデル・利用者が写った各記事と公式サイトの販促用の画像
- 公開後に扱う残り（現行と同じ内容のため、公開を妨げません）：法務文書の表記の確認（下の「法務文書」）、titleの末尾と `og:site_name` の表記（現行を維持）、二十四節気の2028年の節入り日の追加（2027年中）。
- 以下は、2026-12-03以前に確認した内容の記録です。
- 何をするか：次の内容を正式な文言として使ってよいか確認します。
  - トップの「この場所について」（`renewal/src/data/provisional.ts` の `ABOUT_COPY`）。デザインの原稿をそのまま使っており、本番にも表示されます。
  - トップ末尾の「PICO」「親子の時間研究所」「えほんやさんMOE」の3項目（`renewal/src/pages/index.astro` の `guides`）。PICOの文言は2026-11-17の依頼文、研究所の文言は2026-11-27の依頼文のとおりです。写真はCMSの公開記事から選びました。
    - えほんやさんMOE：2026-11-27に追加しました。説明は `/oyako-brands/` で使っていたものを短くして再利用し、公式サイト（`https://ehonyasan-moe.oyakonojikanlabo.jp/`）へ直接リンクしています。写真は公式サイトの背景が透過した売場の画像（`wp-content/uploads/2020/11/img3.png`）から、左の3か所を16:9で切り出しました（`renewal/src/assets/top/moe-shop.png`）。トップで使ってよいかを確認します。
    - PICO：店内の写真（`renewal/src/assets/top/pico-shop.jpg`）。2022年の記事「えほんサロンPICO」が大阪にオープン の写真で、当時の店名・内装です。現在の店内と合っているかを確認します。
    - 親子の時間研究所：「絵本のつみき」で遊ぶ親子の写真（`renewal/src/assets/top/labo-tsumiki.jpg`、記事「絵本のつみき」で遊ぼう！）。子どもが写っているため、トップで使ってよいかと、絵本のつみきを研究所の商品として紹介してよいかを確認します。
  - ブランド名とタグライン（`renewal/src/config/site.ts` の `PROVISIONAL.brandName`・`tagline`。「暫定採用（B版）」）
  - `/about` の運営法人・発信元の表記（社内確認待ち）。2026-11-27に、`/concept` への案内のリンク文言を「ブランドコンセプトページへ」に変えました。同日、社内で確認済みのメッセージ2つ（「絵本のような暮らし」と「「親子の時間研究所」から「絵本のような暮らし」へ。」）を、確定原稿のまま導入文と運営者の一覧のあいだに載せました（原稿は `renewal/src/data/aboutMessages.ts`）。1つ目は通常表示、2つ目の長文は標準の `details` で初期状態を閉じた構成です。本文はビルド時にHTMLへ含めるため、JavaScriptが無効でも開いて読めます。2026-11-28に、ページ名を「私たちについて」に変えました（h1・パンくず・titleのページ名・description・OGP。URLと canonical は `/about` のまま、フッターのリンク名は「運営者情報」のまま）。構成は、見出し → 案内文「「絵本のような暮らし」に込めた想いと、運営者についてご紹介します。」 → 写真1枚 → 1つ目のメッセージ → 2つ目（閉じた `details`。「続きを読む＋／閉じる−」の表示、開閉は約200msのCSSアニメーション） → h2「運営者情報」と4項目 → `/concept`・`/oyako-brands/` への案内です。写真はCMSの記事「ふわもこあったかで気持ちいい！冷え対策にかわいいルームソックス【絵本のくつした】」のアイキャッチ（`renewal/src/assets/about/room-socks-picture-book.jpg`）です。同日、2つ目の長文に小見出し3つ（「ものづくりのはじまり」「子どもにも、大人にも」「豊中にひらいた小さなお店」）を入れました。先方に採否・文言を確認してもらう段階で、データは本文と分けています（`ABOUT_STORY_HEADINGS`）。あわせて段落の区切りを3か所まとめ（文字・句読点・順番は確定原稿のまま）、行間を1.8にし、スマホでは原稿の改行を外して画面幅で折り返すようにしました。正式な運営法人は株式会社ライブエンタープライズであることを、2026-11-27にユーザーに確認しました。研究所が上位にあるように読める説明（「親子の時間研究所がお届けするウェブメディアです」「発信：親子の時間研究所」の行、「親子向け商品開発事業の名前です」）は削除済みです。掲載項目はサイト名・運営会社・会社案内（`COMPANY_PROFILE_URL`）・お問い合わせの4つにし、`/concept` と `/oyako-brands/` への案内を置きました。修正後のページを社内で確認してもらいます。
  - 「親子の時間研究所」を名乗る次の表記。上の位置づけと合うかを確認します（今回は変更していません）。
    - 各ページのtitleの末尾「｜親子の時間研究所」（`TITLE_SUFFIX`）。検索結果への影響を避けるため現行の表記を維持しています。
    - トップのtitle「親子の時間研究所」と、`og:site_name`
  - フッターのクレジットは、2026-11-27に「© 株式会社ライブエンタープライズ」（`OPERATOR_NAME`）へ変更しました。ユーザーが確認済みの運営法人の表記です。
  - `/concept` の「この場所にあるもの」の3つの入口（`renewal/src/pages/concept.astro` の `entries`）。説明文は2026-11-17の依頼文を基に、実際の掲載内容と照合しました。
  - `/concept` の写真。CMSの公開記事の画像を流用しています。読み物のカードにはとよたかずひこさん（連載インタビュー第1回）、イベントのカードにはザ・キャビンカンパニーのお二人と来場者（ライブペインティングの記事）が写っています。記事以外のページで使ってよいかを確認します。
  - `/concept` の「運営について」は、えほんやさんMOE・PICO・サンサンキッズヴィレッジと研究所の関係の説明を外し、`/about` への案内だけにしました。関係の説明を戻す場合は、事実を確認してから戻します。
  - `/pico` の原稿と店舗情報（`renewal/src/pages/pico.astro`）。2026-11-27に、現在の内容で社内了承済みです。以下は、了承前に記録した照合の状況です。現行React版 `/pico` の「営業時間・アクセス」とCMSのイベント情報で照合できた内容だけを載せました。次の点は照合できていませんでした。
    - 店名：現行版・Googleマップ・Instagramは「カルチャー＆ブックカフェ PICO」、2022年の記事・CMSの会場名・もう1つのInstagramは「えほんサロンPICO」です。ページでは前者を正式名として使いました。
    - 建物名：現行版は「エルベラーノ1F」、2022年の記事は「エルベラーノ上野坂1F」です。
    - 電話：現行版とCMSのイベント情報は 06-7654-7069、ボードゲームのイベントのチラシは 06-7220-4112 です。ページでは前者を載せました。
    - 営業時間：現行版は「季節、時期によって異なる」（Googleマップへ誘導）、2022年の記事は「金・土・日の12:00～18:00」です。ページは現行版に合わせ、曜日と時間は書いていません。定休日の情報はありません。
    - 「阪急宝塚線『豊中駅』から車で7分」「近隣にコインパーキングあり（有料）」は現行版だけが出典です。
    - 現行版にあったカフェのフリードリンク料金、「1,000冊以上の絵本」、商品・価格・サイン本などの内容は、確認できないため載せていません。
    - 写真は現行版 `/pico` で使っている店内の写真（`public/images/readdy/`）から選びました（撮影時期は未確認）。トップのPICOのカードの写真は2022年の記事のもので、現在の店内と一致するかは未確認です。
  - `/oyako-brands/` の原稿（`renewal/src/pages/oyako-brands.astro`）。CMSの固定ページ「親子の時間研究所とは」、各記事、各公式サイト、親子の時間研究所STOREのコレクションで照合しました。2026-11-27に、冒頭の文を先方指定の2文に変え、えほんやさんMOEを外しました（トップから公式サイトへ案内）。MOEが抜けた「書店での展開・活動」の見出しは「活動」にしました。ママサポーターは残しています。次の点を確認します。
    - 写真は各記事と公式サイトの販促用の画像で、モデル・利用者が写っています（ママサポーターは書店サポーターのインタビュー記事の写真）。このページで使ってよいかを確認します。
    - 親子の時間研究所STORE（`shop.oyakonojikanlabo.jp`）は「絵本のくつした」も研究所のブランドとして紹介していますが、今回の掲載候補になかったため載せていません。
    - ママサポーターの説明は、2026年1月の記事（書店の売場のサポート）に基づきます。募集の有無・条件・待遇は書いていません。
  - `shop.oyakonojikanlabo.jp` は、サイト上で「親子の時間研究所STORE」と名乗っています。Astro版のナビゲーション「絵本と暮らしの道具」（`SHOP_URL`）も同じURLです。2026-11-27に、オンラインショップの呼び名を「絵本のような暮らし」にすることが確定しました。Astro版では `/contact` のよくある質問の呼び名を変え、`/oyako-brands/` のリンク文言「親子の時間研究所STOREで見る」を「オンラインショップで見る」にそろえました（リンク先URLは同じ）。Shopify側の名称は変えていません（別作業）。
  - `/event` の紹介文「原画展やトーク、ワークショップなど、絵本にまつわるイベントをご案内します。」（`renewal/src/pages/event/index.astro`）。原本の文案は読み聞かせなど実際の掲載にない内容を含むため、掲載中のイベントの種類に合わせて書きました。
  - トップのヒーロー左下の仮の号数（「vol.129 — 文月 2026」）は、2026-11-27に二十四節気と年月の表示（「小雪のころ — 2026.11」）に置き換え、本番にも出すようにしました。閲覧時の日本時間で、ブラウザーが表示します（`renewal/src/lib/content/sekki.ts`）。節入り日は国立天文台の暦要項から収録しており、2026-11-27時点の対応年は2025〜2027年です。2028年の暦要項が公開されたら追加します（追加しないと、2028年1月からは年月だけの表示になります）。
  - 法務文書（WordPressの固定ページ。Astro版は原稿をそのまま表示し、文言は変えていません）。2026-11-27に気づいた次の点を、運営者に確認します。
    - 表示する日付：現行と同じく公開日（両ページとも2018年10月7日）を表示しています。最終更新日（プライバシーポリシー2025-12-16、特商法2026-07-30）とは異なります。
    - プライバシーポリシー：「ライブスタッフ」と「弊社スタッフ」の表記の違い、第7条「多額の費用を有する場合」（「要する」の誤りの可能性）、条番号の数字の全角・半角の混在、第5条と第6条・第8条と第9条が原稿のHTMLで同じ区切り（section）に入っていること（表示には影響しません）。
    - プライバシーポリシーの担当部署は、2026-11-27に社内で承認された「ライブエンタープライズ内 web事業部」を、Astro側で表示時に反映しています（`renewal/src/lib/content/legal.ts` の `applyPrivacyPolicyCorrections`）。CMSの原稿は「親子の時間研究所」のままです。CMSの原稿を正式に更新したら、この置き換えを削除します。あわせて、2026-11-30の先方依頼により、第2条第1項・第3条第3項の例示から「運転免許証番号」を同じ関数で削除しています。CMSの原稿は変更していません。原稿が変わって対象の行・文を見つけられないときは、ビルドが止まります。
    - 特商法：支払方法は「クレジットカード決済・銀行振り込み・キャリア決済」ですが、領収書の説明に「コンビニでのお支払い」があります。「3日営業日以内」の表記。事業者の連絡先にメールアドレスがなく、「担当：松倉」と個人名が載っています。
    - 特商法の対象：この表記がオンラインストア（`shop.oyakonojikanlabo.jp`）のものか、このサイトのものかの関係。
- 理由：現在はデザイン案を暫定の内容として使っているためです。
- 確認方法：本番ビルド（`RENEWAL_ENV=production`）で該当箇所を確認します。確認用の表示（確認用一覧、リンクの印、「仮」の表示、`data-provisional`）が本番ビルドに出ないことは、`renewal/tests/dist.test.mjs` で検査しています。

### P8

切り替え前のバックアップと切り戻しの手順を用意し、リハーサルする

- 状態：手順を確定（2026-12-02、確認サイトで切り替えと切り戻しをリハーサル済み。結果は [P10](#p10)）。Gitのタグ付けとバックアップは公開当日に行います（[D3](#d3)）。2026-12-03に、[P13](#p13) の準備中ページ（`oyako-brands`）をバックアップと切り戻しの対象に加えました（リハーサル後の追加のため、この部分は未リハーサル）
- 記号：`P=/home/ishioroshiya/oyakonojikanlabo.jp/public_html`（本番）、`W=/home/ishioroshiya/oyakonojikanlabo.jp/.ojl-release-<日時>`（作業フォルダ。`public_html` の外に `mkdir -m 700` で作る）。接続は `ssh IshioroshiyaX`。サーバーでの操作は、最初に `[ "$(cd "$P" && pwd -P)" = /home/ishioroshiya/oyakonojikanlabo.jp/public_html ]` と `grep -qx oyakonojikanlabo.jp "$P/.ojl-deploy-root"` で配置先を確かめてから行います。

1. バックアップ（[D2](#d2)。自動公開を止め、実行中・待機中の実行がないことを確かめた後）
   - 対象：`assets`・`fonts`・`icons`・`images`・`post-pages`・`series-pages`・`post-cache`・`series-cache`・`oyako-brands`（準備中ページ。[P13](#p13) で移すため）と、ルート直下のファイルすべて（`.htaccess`・`index.html`・`410.html`・`robots.txt`・`sitemap.xml`・`series-index.json` などを含む）。約62MB。`lp`・サブドメイン・独立したディレクトリは対象外です（配置でも切り戻しでも触れないため）。
   - 保存：`cd "$P"` で次を実行します（ルート直下に空白を含むファイル名があるため、区切りはNUL）。
     - `L() { find . -maxdepth 1 -type f -print0; printf '%s\0' assets fonts icons images post-pages series-pages post-cache series-cache oyako-brands; }`
     - `L | tar czf "$W/backup.tgz" --null -T -`
     - `L | xargs -0 -I{} find {} -type f -print0 | sort -z | xargs -0 md5sum > "$W/backup.md5"`
   - 完全性の確認：`mkdir "$W/verify" && tar xzf "$W/backup.tgz" -C "$W/verify" && (cd "$W/verify" && md5sum -c --quiet "$W/backup.md5")` が何も出さずに終わること、`tar tzf "$W/backup.tgz" | grep -vc '/$'` と `wc -l < "$W/backup.md5"` が同じ件数であること。確認後に `$W/verify` を消します。
   - 手元にも保存：`rsync -a IshioroshiyaX:oyakonojikanlabo.jp/.ojl-release-<日時>/ /Volumes/M.2SSD1T/Backups/oyakonojikanlabo/release-<日時>/`。日時・保存先・件数を記録します。
   - 同じ機会に、誰でも読める旧 `.htaccess` のバックアップを公開領域の外へ移します：`mv "$P/(2025.12.16 19.53).htaccess" "$W/"`（上のバックアップにも含まれます）。
2. 配置（[D3](#d3)）：ワークフローが「追加・更新 → ルート直下 → `.htaccess` → `index.html` → 管理ディレクトリ内の削除」の順で行います（[自動公開の仕組み](#自動公開の仕組み2026-12-02確定)）。リハーサルでは17秒で終わり、その間も認証は保たれました。配置で `/oyako-brands/` はAstro版に切り替わります。準備中ページは、Astro版の `/oyako-brands/` が200になったことを確かめてから、作業フォルダへ移します（[P13](#p13) の手順3）。
3. 配置が途中で失敗したとき
   - どの段階で止まっても、下の4（切り戻し）をそのまま実行すれば切り替え前に戻ります（手順は何度実行しても同じ結果になります）。1の段階でも `post-pages` は上書きが始まっているため、React版の `.htaccess` のままAstro版の記事HTMLが返る混在の状態になりえます。表示が切り替わっていなくても、確認せずに放置しません。
   - 原因が一時的な通信の失敗で、ログで原因を特定できた場合に限り、切り戻さずにmainの手動実行で配置をやり直してもかまいません（同期は差分のため、やり直しで完了します）。
4. 切り戻し（リハーサルではファイルの操作が1秒程度。`cd "$W" && mkdir rollback && tar xzf backup.tgz -C rollback && cd rollback` の後に実行）
   1. 自動公開を止めます（`PRODUCTION_DEPLOY_ENABLED=false`、実行中・待機中の確認は [D3](#d3)）。
   2. 記事・連載のHTMLを削除付きで戻します：`rsync -a --delete post-pages/ "$P/post-pages/"`、`rsync -a --delete series-pages/ "$P/series-pages/"`。Astro版だけの固定ページ（`about` など7件）を残すと、React版の `.htaccess` がそれを返すためです。
   3. React版のアセット類を上書きで戻します（削除はしない）：`for d in assets fonts icons images; do rsync -a "$d/" "$P/$d/"; done`。続けて、準備中ページを戻します（P13で移した後なら）：`[ -e "$P/oyako-brands" ] || mv "$W/oyako-brands-prelaunch" "$P/oyako-brands"`。次の4で `.htaccess` を戻すより前に行います（逆の順だと、React版の除外ルールのもとで `/oyako-brands/` が一時的に404になるため）。
   4. ルート直下のファイル（`.htaccess`・`index.html` 以外）→ `.htaccess` → `index.html` の順に戻します。
      - `find . -maxdepth 1 -type f ! -name .htaccess ! -name index.html -print0 | rsync -a --from0 --files-from=- . "$P/"`
      - `cp -p .htaccess "$P/.htaccess.tmp" && mv "$P/.htaccess.tmp" "$P/.htaccess"`（`index.html` も同じ方法で置き換える）
   5. Astro版だけのファイルを、削除せずに作業フォルダへ移します。先に `preview` を移します（必須）。残すと、React版の `/preview` がAstro版のプレビューを表示します（リハーサルで確認）。続けて、名前を明示して移します（ワイルドカードは使いません）：`mkdir "$W/astro-quarantine" && cd "$P" && for f in preview _astro event-pages list-pages tag-pages react-app.html 404.html favicon.webp logo-color.webp logo-house.webp logo-mono.webp logo-text.webp; do [ -e "$f" ] && mv -t "$W/astro-quarantine/" "$f"; done`。`lp`・`oyako-brands`・`post-cache`・`series-cache`・サブドメイン・独立したディレクトリは、この一覧にないため動きません。
   6. 確認：`cd "$P" && md5sum -c --quiet "$W/backup.md5"` が何も出さずに終わること（リハーサルでは580ファイルが一致）。HTTPでは、`/`・記事・日本語の記事・`/series/<slug>`・`/culture-school`・`/preview`・`/about`（React版）・`/oyako-brands/`（準備中ページ）・410の例・404の例が切り替え前と同じであること。
   7. [D4](#d4) でCMSのプレビュー先を切り替えていた場合は、元に戻します。
   8. React版の自動公開へ戻します：mainのマージコミットをrevertしてpushします（変数が `false` のため配置されません）。mainがReact版に戻ったことを確かめてから変数を `true` にし、すぐにmainで手動実行します（`dry_run`・`verify_only` なし）。React版のスクリプトが最新のWordPressデータで再配置し、`post-cache` なども同期します。

- Gitのタグ：公開当日に付けます（[D3](#d3) の4・7）。
- 理由：revertして再ビルドするだけでは、Astro版だけのファイル（特に `preview`）が残り、React版の表示が変わるためです。また、再ビルドを待たずに数秒で戻せるようにするためです。

### P9

CMS側のプレビュー変更を準備する

- 決定（2026-12-03）：公開後に回します。公開時は `PREVIEW_FRONTEND_URL` を定義しないままにし、WordPressの「プレビュー」は現行のReact版（ステージング）を開き続けます。公開直後に、そのプレビューが引き続き使えることを確かめます（[A4](#a4)）。変更1〜3は、公開後にまとめて行います（[D4](#d4)）。
- 状態：準備済み（CMSには未適用）
- 何をするか：[cms-preview-changes.md](cms-preview-changes.md) の変更1（通常記事の応答に項目を追加）と変更2（連載の予告を返す）をCMSに適用します。変更3（`PREVIEW_FRONTEND_URL` の切り替え）は [D4](#d4) で行います（2026-12-03の決定で、いずれも公開後）。
- 理由：公開版と同じ表示でプレビューするためです。
- 確認方法：受け入れテスト（[P10](#p10)）のプレビューの項目で確認します。

### P10

確認サイトで受け入れテストを行う

- 状態：完了扱い（2026-12-03決定）。過去の表示検証・HTTP検証と、実環境での移行リハーサル（2026-12-02）の結果を使い、網羅的な再検証はしません。下のチェックリストの各項目の扱いは、項目ごとに書いています。
- 確認サイト：ドキュメントルートは本番の `public_html/renewal-review.oyakonojikanlabo.jp/` です。認証なしでは `401` です（`.htaccess` にパネルの認証の行と `OJL REVIEW` ブロックがあります）。

実環境での移行リハーサル（2026-12-02。作業フォルダは `/home/ishioroshiya/oyakonojikanlabo.jp/.ojl-rehearsal-20261202T144553Z`）：

1. 確認サイトの現状を保存しました（446ファイル。`tar`・一覧・`md5`。手元にも保存）。
2. 確認サイトを切り替え前の本番と同じ状態にしました。本番のReact版のファイルを読み取りだけで写し、`.htaccess` は「パネルの認証の行」＋本番の `OJL FRONTEND` ブロックにしました。`deploy-production.mjs` の事前確認のためにマーカーを置き、保護対象の見本（`lp/`・`oyako-brands/`・独立したディレクトリの代わりの `independent-fixture/`）も置きました。HTTPの応答は本番と同じでした（SPAのルート、事前描画の記事、410、404）。
3. [P8](#p8) のバックアップ手順を試しました：580ファイル・41MB・3秒、展開してmd5がすべて一致。
4. 配置先を確認サイトに固定したラッパーから `deploy-production.mjs` を実行しました（手元のrsync。`ssh IshioroshiyaX` と同じ接続）。
   - `dry_run`：新規210・内容更新206・時刻だけの更新169・削除0。本番の `dry_run`（[P3](#p3)）と同じでした。前後で確認サイトのファイルは変わりませんでした。
   - 本同期：17秒で成功。`.htaccess` は認証の行がブロックの外に残り、`OJL FRONTEND` ブロックだけがAstro版に置き換わりました。
5. Xserver上の応答（Basic認証付き。転送はたどらない）：
   - `smoke-release.mjs` の23件がすべて期待どおり。トップ、ASCII・日本語の記事、連載、一覧、イベント、タグ一覧の2ページ目、`_astro`（`immutable`）、`/preview/`（`no-store`・`X-Robots-Tag: noindex, nofollow`）、`/culture-school`、`/privacy` の301、404・410の本文、実データのURLライフサイクル（変換した301・日本語の301・一覧の410・日本語の410・完全一致の410）を含みます。
   - `%{DOCUMENT_ROOT}`：本番にはない `post-pages/about.html`・`tag-pages`・`event-pages` のページが200になりました。サブドメインのドキュメントルートを指しています。本番の `public_html` では、現行の `.htaccess` が同じ方法で記事を配信しているため、確認済みです。
   - React版のルート（`/monzukuri-bu/arai`・`/school-detail/<id>`・`/admin/reservations`・`/event/<slug>/reserve`）は `react-app.html` で200。Reactのアセットは `immutable` で配信されました。`/mypage` は302、`/存在しない日本語ページ`・`/archive/page/999`・`/series` は404（Astro版の画面）でした。
   - 保護対象の見本（`/lp/`・`/oyako-brands/`・`/independent-fixture/`）は、置いたファイルのまま配信されました。
   - 前段の `nginx` を通っても `Cache-Control`・`X-Robots-Tag`・`Referrer-Policy` が付きました。本番でも認証なしで、Apacheの `Cache-Control` がそのまま返ることを確かめました（現行の記事ページ）。
   - ドメインの違い：301・302の `Location` は確認サイトのホストになりました（本番へは移動しません）。canonicalは本番のURL（`https://oyakonojikanlabo.jp/<slug>`）のままで、本番でも同じ値になります。
   - 計測：応答の確認はHTTPだけで行い、JavaScriptを実行していないため、GTM・GA4への送信はありません。ブラウザーで確認する場合は、GTM・GA4への通信を遮断します。
6. [P8](#p8) の切り戻しを試しました。
   - `.htaccess` と `index.html` を戻した時点では、`/preview` がAstro版のプレビューを表示しました。`preview` を移した後はReact版に戻りました。
   - Astro版だけのファイルを移した後、ファイル一覧はReact版の状態と一致し、内容もバックアップとmd5で一致しました（580ファイル）。保護対象の見本は変わりませんでした。
7. 確認サイトを作業前の状態に戻しました。446ファイルの内容がmd5で一致し、一覧（パス・種類・サイズ・権限）も一致しました。`.htaccess` の更新時刻だけは、`tar` が秒未満を保存しないため秒未満が異なります。

- 認証：作業中ずっと、認証なしの要求を続けました（896件。トップ、アセット、`/lp/`、`react-app.html`、存在しないURLなど）。すべて `401` でした。
- 本番：作業の前後で、本番のルート直下・管理ディレクトリ・保護対象の一覧（パス・サイズ・更新時刻）のハッシュが一致しました。
- 確認サイトとの違い：確認サイトの `.htaccess` の親として、本番の `public_html/.htaccess` も読まれます（`RewriteRule` は確認サイト側が優先されます）。本番の `public_html` の上には `.htaccess` がないため、本番では親の影響がありません。

受け入れテストのチェックリスト（2026-12-03に扱いを決定）：

- [x] PC・タブレット（1024px前後）・スマートフォンで、トップ・記事・連載・一覧・`/concept`・`/about` の表示とナビの開閉を確認する（過去の表示検証で代替）
- [x] 代表記事を確認する：通常記事、Shopify商品カード、customCss、アコーディオン・手順、FAQ、キャンペーン・コピーボタン、連載ナビ、iframe（過去の表示検証で代替）
- [x] 現行サイトとの比較：title、description、canonical、OGP、構造化データ、本文のテキストに意図しない差がないこと（過去の検証と `renewal/tests/dist.test.mjs` の成果物検査で代替。公開直後に [A2](#a2) で本番を確認）
- [x] 編集者がWordPressから発行したプレビューリンクで、新しいプレビューを確認する（[P9](#p9) と合わせて公開後に移動。[公開後に対応できる改善](#4-公開後に対応できる改善)）
  - 下書き、公開済み記事の修正（自動保存）、予約投稿、連載の各回、連載紹介
  - 期限切れのリンク、別の記事IDへの書き換えが拒否されること
- [x] 404の表示、存在しないURLと存在しないページ番号が404になること（ローカルのApache、GitHub Actionsの `smoke-release.mjs`、移行リハーサルで確認済み）
- [x] 既存URLの確認：sitemap.xmlと既知の固定URL（[P1](#p1) のReactのページを含む）、301・410が、意図したステータスを返すこと（`validate:prod` のサイトマップ照合、`smoke-release.mjs`、移行リハーサルで確認済み）
- [x] イベント予約とお問い合わせのテスト送信：お問い合わせは公開直後に本番で1回行います（[A5](#a5)）。イベント予約（現行Reactのまま）は、予約ページを使うイベントが出たときに確かめます（公開後。2026-11-17時点で該当なし）

### P11

現行サイトの保守修正を最後まで取り込む

- 状態：継続中。2026-12-03時点で、`origin/main` は `201cf452`（2026-11-13）のままで、取り込む差分はありません。公開当日に [D1](#d1) で最終確認します。

リニューアルの基点はPR #40のhead `d903604f` です（mainは `201cf452`）。

- PR #40（`chore/reconcile-before-renewal-20261114`、未マージ）：4コミット・47ファイル。head `d903604f` はこのブランチの祖先で、変更はすべてこのブランチに含まれています（2026-12-03確認）。単独ではマージせず、公開用PRでまとめてmainへ統合します。公開用PRをマージすると、PR #40のheadがmainに含まれるため、GitHubはPR #40をマージ済みとして扱う見込みです。そうならなければ、公開後にPR #40を閉じます。

- 現行側で修正が入ったら、`git log d903604f..origin/main`（PR #40のマージ後は前回取り込んだ地点から）で差分を確認し、リニューアルのブランチへ取り込みます。
- 特に影響が大きいファイルは次のとおりです。
  - リニューアル版が直接読み込んでいるもの：`scripts/generate-post-cache.mjs`、`src/lib/seriesToc.mjs`、`src/lib/eventSchedule.ts`、`src/utils/utm.ts`、`src/routes/staticWpRoutes.ts`
  - 移植元として内容を引き継いでいるもの：`src/components/Post/WordPressContent.tsx`（本文の拡張処理・キャンペーン枠）
  - 配信設定：`.htaccess`、`deploy/rsync-excludes.txt`、`scripts/deploy-production.mjs`、`scripts/postbuild.mjs`
  - 現行のReactのまま残すページ（[P1](#p1)）
  - 問い合わせの仕様（`src/components/ContactForm/ContactForm.tsx`・`supabase/functions/send-mail`）。Astro版は `renewal/src/lib/contact/submit.ts` に移植しており、種別の一致は `renewal/tests/contactSubmit.test.ts`、FAQの文言の一致は `renewal/tests/dist.test.mjs` で検査します
- 取り込みのたびに `renewal` のビルド、テスト、ブラウザー確認を再実行します。
- 確認方法：公開直前に、最後の取り込みから公開日までの差分が残っていないことを確認します。

### P12

イベントの開催状態が、ビルド後の時間経過で古くならないようにする

- 状態：ブラウザーでの更新は実装済み。定期ビルドは今回は導入しません（2026-12-03決定）。下の「残る制約」は、そのまま残ります。
- 背景：イベントの開催状態と申し込みの可否は、CMSが問い合わせの時点で計算する値（`computedScheduleStatus` など）を使います。React版は表示のたびにCMSへ問い合わせていましたが、Astro版はビルドした時点の判定をHTMLに書き出します。現行の自動公開はWordPressの保存などを契機にしたビルドだけで、定期的なビルドはありません。そのため、何も更新されない期間が続くと、終了したイベントに「開催予定」「予約受付中」や「予約する」が残るおそれがあります。
- 実装済みの対応：トップ・一覧・詳細は、表示中の各イベントについて「表示が変わる最も早い時刻」（次回開催の開始、開催中の回の終了、最初の予約候補の終了、期間開催の初日と最終日の翌日。日本時間）をHTMLに持っています。その時刻を過ぎていれば、ブラウザーがCMSのGraphQLから最新の判定を取り直し、ビルド時と同じ関数で日付・状態・申し込み欄を描き直します（`renewal/src/client/eventRefresh.ts`）。時刻を過ぎていなければ通信しません。
- 残る制約：
  - JavaScriptが動かない環境、CMSに接続できないとき、検索エンジンやSNSの取得結果は、ビルド時の表示のままです。
  - 一覧の並び順、トップの「これから」に出す3件の選び方、詳細の「ほかのイベント」の選び方、構造化データは、ビルド時のままです。一覧では、終了したイベントを「これまでのイベント」へ移しますが、並び順は次のビルドまで更新しません。
  - 新しく公開・非公開にしたイベントは、ビルドするまで一覧や詳細に反映されません（記事と同じ）。
- 何をするか：公開前に、定期ビルドを追加するかを決めます。追加する場合は、日本時間の日付が変わった直後（例：0時5分）に本番ワークフローを実行する案があります。今回は定期実行やActionsの設定はしていません。
- 確認方法：`renewal/tests/events.test.ts` で、日本時間の日付の境界と、表示が変わる時刻の計算を固定日時で検査しています。ブラウザーでの更新は、時計を進めてCMSの応答を差し替えた確認で、詳細の状態が「開催終了」・申し込み欄が「申込終了」になり、一覧のカードが「これまでのイベント」へ移ることを確かめました（2026-11-17）。

### P13

`/oyako-brands/` をAstro版に切り替える

- 決定（2026-12-03）：Astro版の公開と同時に、準備中ページから正式ページ（Astro版）へ切り替えます。本番の準備中ページは、リニューアルに先行して作った印刷物のQRコードの行き先を確保するための暫定ページです。URL `/oyako-brands/` は変えず、QRコードからは切り替え後も同じURLで正式ページが開きます。
- 状態：準備済み（2026-12-03）。Astro版は実装済み（`renewal/src/pages/oyako-brands.astro` → `post-pages/oyako-brands.html`。成果物に含まれ、[P3](#p3) の `dry_run` で新規ファイルとして同期計画に出ています）。切り替えの3行を有効にしました。本番は未切り替えで、サーバー上の別管理の準備中ページ（`oyako-brands/index.html`）が表示されます。確認サイト用の `.htaccess`（`htaccess-review.conf`）にも、同じ3行があります。
- 本番の準備中ページ（2026-12-03、`ssh IshioroshiyaX` で読み取りのみ）：`oyako-brands/` の中身は `index.html`（1249バイト、title「親子の時間研究所のブランド紹介｜準備中」）だけで、ほかのファイルへの参照はありません。単数形の `oyako-brand/` はありません（`/oyako-brand/` は404）。現行の本番 `.htaccess` には `oyako-brands` の除外行がなく、既存のディレクトリとしてそのまま配信されています（`/oyako-brands` は `/oyako-brands/` へ301）。
- 切り替えの方法：
  - Astro版の `.htaccess` は、`RewriteRule ^oyako-brands(?:/|$) - [L]` で `/oyako-brands/` 以下を全リライトの対象から外します。そのため、除外の行だけでは表示が切り替わりません。
  - [htaccess-production.conf](../../renewal/deploy/htaccess-production.conf) の先頭で、除外の行より前に次の3行を有効にしました（2026-12-03）：`/oyako-brands` → `/oyako-brands/` へ301、`/oyako-brands/index.html` → `/oyako-brands/` へ301、`/oyako-brands/` → `post-pages/oyako-brands.html`（Astro版。HTMLと同じ `Cache-Control`）。
  - 除外の行は残します。`/oyako-brands/` の下のほかのURLは、今までどおりリライトの対象外です（準備中ページを移した後は404）。
  - 次は変えません（ほかの独立ディレクトリとLPの保護設定も変えません）：`scripts/deploy-production.mjs` の保護対象（`PROTECTED_SOURCE_DIRECTORIES` の `lp`・`oyako-brands`）、`deploy/rsync-excludes.txt` の `/oyako-brands`・`/oyako-brands/***`、`scripts/validate-production-build.mjs` と `renewal/tests/routing.test.mjs` の除外行の検査。デプロイは `oyako-brands/` を同期も削除もしません。配置前の事前確認が求めるのは `lp/` とマーカーだけのため、`oyako-brands/` を移しても配置は止まりません。
- 何をするか：
  1. 公開前（コード）：上の3行を有効にしました（2026-12-03。変更は `htaccess-production.conf` だけ。公開用PR #41に含む）。検証の結果：
     - テスト：`renewal/tests/routing.test.mjs`（8件）と `scripts/deploy-production.test.mjs`（15件）がすべて成功。
     - 成果物検査：2026-12-02の `dist/release`（実データのURLライフサイクル入り）の `.htaccess` の該当部分を新しい内容に差し替えた写しで、`validate:prod` が成功。
     - ローカルのApache（macOS標準の httpd 2.4）で同じ写しを配信し、準備中ページの見本を置いた状態と、移した後の状態の両方で確認：`/oyako-brands/`（クエリ付きを含む）が200・h1「親子の時間研究所について」・canonical `https://oyakonojikanlabo.jp/oyako-brands/`・`Cache-Control: public, max-age=60, must-revalidate`。`/oyako-brands` と `/oyako-brands/index.html` が `/oyako-brands/` へ301（クエリは引き継ぐ）。`/oyako-brands/` の下のほかのURLは404。`/lp/` と独立したディレクトリの見本は、置いたファイルのまま200。
  2. 公開当日（バックアップ）：準備中ページ `oyako-brands/` を、[P8](#p8) の1のバックアップに含めます（2026-12-03に対象へ追加）。
  3. 公開当日（配置後）：本番で `/oyako-brands/` がAstro版で200になったことを確かめてから、準備中ページを公開ディレクトリの外へ移します：`mv "$P/oyako-brands" "$W/oyako-brands-prelaunch"`（`$P`・`$W` は [P8](#p8) と同じ）。移す前でも、3行のルールが先に効くため、準備中ページは表示されません。
- 確認方法（公開直後、[A1](#a1)）：
  - `/oyako-brands/` が200で、Astro版（h1「親子の時間研究所について」）が表示され、canonical が `https://oyakonojikanlabo.jp/oyako-brands/` であること。
  - `/oyako-brands` と `/oyako-brands/index.html` が `/oyako-brands/` へ301であること。
  - 印刷物のQRコードのURLを実際に開き、正式ページが表示されること（QRコードのURLは公開前に確認）。
  - `/lp/` の各LP、独立したディレクトリが従来どおりであること。
- 切り戻し：[P8](#p8) の4の3で、移した準備中ページを `.htaccess` より先に戻します。React版の `.htaccess` は既存のディレクトリをそのまま配信するため、戻した準備中ページが表示されます（現行と同じ）。Astro版のまま準備中ページだけに戻す場合は、準備中ページを戻してから3行をコメントにし、mainから配置します（除外の行により準備中ページが表示されます）。
- 未確認：QRコードが指すURL。

### P14

Astro版の計測イベントをGTMからGA4-Bへ送る

- 状態：設定は完了（利用者が2026-12-02にGTMのバージョン13を公開）。データレイヤー変数5件、トリガー2件、GA4イベントタグ2件、GA4-Bのカスタムディメンション4件を設定済みです。残りは公開後の受信確認だけです（[A2](#a2)）。下の1〜4は、設定した内容の記録です。
- 何をするか：
  1. GTMのデータレイヤー変数（バージョン2）を5つ作ります：`nav_item`、`nav_location`、`link_url`、`close_method`、`inquiry_type`。
  2. カスタムイベントのトリガーを2つ作ります。どちらも「一部のカスタムイベント」で Page Hostname が `oyakonojikanlabo.jp` と等しいときだけにします。
     - ナビ：イベント名 `^(navigation_click|menu_open|menu_close)$`（正規表現）
     - お問い合わせ：イベント名 `contact_submit`
  3. GA4イベントのタグを2つ作ります。測定IDは `G-BEJ1X6H7WP`（GA4-B）です。
     - ナビ：イベント名 `{{Event}}`、パラメータ `nav_item`・`nav_location`・`link_url`・`close_method` に各変数
     - お問い合わせ：イベント名 `contact_submit`、パラメータ `inquiry_type`
     - 値が `undefined` のパラメータはGA4へ送られない想定のため、ナビのタグは1つで済みます（`menu_open` で `nav_item` などが送られないことを手順5で確かめます）。
  4. GA4-Bでイベントスコープのカスタムディメンションを登録します：`nav_item`、`nav_location`、`close_method`、`inquiry_type`。`link_url` は値の種類が多く、GA4の標準の「リンク URL」と名前が重なるため、標準ディメンションで見られるか確かめてから登録を判断します。
  5. 確かめます（下の確認方法）。
- 理由：Astro版は `dataLayer` に送るだけで、GA4へ届けるのはGTMのタグです。現在のGTMには、これらのイベントのタグがありません。
- 確認方法：
  - 公開前：Astro版はローカル・確認サイトではGTMを出力しないため、送信内容は `verify-browser.mjs` で確かめます。本番ビルドを `localhost` で開いても、GA4-A（ホスト名を含む）・GA4-B（ホスト名と等しい）のタグはホスト名の条件で発火しません。`oyakonojikanlabo.jp` を含むサブドメインで開くと、GA4-Aのページビューは送られます。
  - 公開後：Tag Assistant（GTMのプレビュー）で本番を開き、各操作でナビのタグが1回だけ発火すること。Networkタブで `collect?v=2&tid=G-BEJ1X6H7WP` の `en=navigation_click`・`ep.nav_item`・`ep.nav_location`・`ep.link_url` を確認し、`menu_open` に `ep.nav_item` が付かないこと。GA4-BのDebugViewでイベントとパラメータを確認すること。あわせて、GA4-Aのページビューが届いていること、[計測](#計測gtmga4shopify) の「余分なページビュー」が起きていないことを確かめます。
- 切り戻し：GTMで追加したタグを一時停止するか、前のバージョンを公開します。Astro版のコードは、GTMにタグがなければ何も送りません。

## 2. 公開当日に実施する作業

公開当日は下の [D3](#d3) のチェックリストを上から順に進めます。D1・D2は、その中で行う個別の作業です。D4は公開後に、D5は公開の条件にせずに行います。

### D1

公開直前の取り込みと、最新データでのビルド・検査

- 状態：手順は確定。2026-12-03時点で取り込む差分はありません（[P11](#p11)）
- 何をするか：`git fetch origin` の後、`git log d903604f..origin/main` が空であることを確かめます。差分があれば、このブランチへ取り込んでからマージします。ビルドと検査は、マージ後の手動実行（[D3](#d3) の11）が本番と同じ手順で行います。確認時点のWordPressデータを、そのまま公開する前提にはしません。
- 理由：確認後に記事・連載・イベントが更新されているためです。
- 確認方法：[P4](#p4) の検査がすべて通ること。失敗したら配置されないため、現行サイトのままです（自動公開の扱いは [D3](#d3) の切り戻しの条件を参照）。

### D2

本番のバックアップ

- 状態：手順を確定（[P8](#p8) の1。確認サイトでリハーサル済み。`oyako-brands` は2026-12-03に対象へ追加）
- 何をするか：[P8](#p8) の1の手順で、`public_html` の外の作業フォルダに `backup.tgz` と `backup.md5` を作り、手元にも保存します。旧 `.htaccess` のバックアップファイル（`(2025.12.16 19.53).htaccess`）も、このとき作業フォルダへ移します。自動公開を止めて実行中・待機中の実行がないことを確かめた後（[D3](#d3) の2・3）に取ります。取った後に配置が起きて、内容がずれるのを防ぐためです。
- 理由：問題が出たときに、再ビルドせずに数秒で戻すためです。
- 確認方法：展開したファイルが `backup.md5` とすべて一致し、アーカイブの件数と `backup.md5` の行数が同じであること。保存先・日時・件数を記録します。

### D3

切り替えのチェックリスト（2026-12-03確定）

- 状態：2026-12-03に1〜20を実施し、継続運用と判断（[公開結果（2026-12-03）](#公開結果2026-12-03)）。7のマージは、mainのルールセットの `update` 規則のため、承認後もbypassが必要だった
- 前提：公開前の残作業（冒頭のチェックリスト）が済んでいること。特に [P13](#p13) の3行が公開用PRに入っていること。
- 記号：`P`・`W` は [P8](#p8) と同じです。GitHubの操作は `-R blue-capybara/project-oyakonojikanlabo` を付けて行います。

準備

1. ブランチで `dry_run` を手動実行し、同期計画を [P3](#p3) の結果（新規210・内容更新206・時刻だけの更新169・削除0）と比べます。違いが記事・イベントの増減で説明できること、削除がないこと、`lp`・`oyako-brands`・`post-cache` が計画に出ないことを確かめます。
2. 自動公開を止めます：GitHubの変数 `PRODUCTION_DEPLOY_ENABLED` を `false` にします。以後のmainへのpushとWordPressの通知（`repository_dispatch`）では、ジョブが実行されずにスキップされます。待ち行列には入らないため、停止中の更新はあとで自動配置されません。
3. 実行中・待機中の実行がないことを確かめます：`gh run list -R blue-capybara/project-oyakonojikanlabo -w production-deploy.yml -L 10 --json databaseId,status,event,createdAt --jq '.[] | select(.status != "completed")'` が何も出さないこと。変数を変える前に始まった実行や、`concurrency` で待っている実行は止まらないため、あれば終わるまで待ちます（WordPressの通知による実行なら `gh run cancel <id>` で取り消してもかまいません。その更新は11で反映されます）。
4. 現行React版のコードにGitのタグを付けます：`git tag -a react-final-<日付> origin/main -m "Astro版公開前のReact版"` → `git push origin react-final-<日付>`。`origin/main`（2026-12-03時点で `201cf452`）が、現在の本番を作ったコードです。
5. 本番のバックアップを取り、完全性を確かめます（[D2](#d2)、[P8](#p8) の1）。旧 `.htaccess` のバックアップファイルも作業フォルダへ移します。
6. [D1](#d1) の差分確認をします。

切り替え

7. 公開用PR #41をmainへマージします（変数が `false` のため配置は起きません）。mainのルールセット「Protect main branch」で承認1件が必要です。PR #41の作成者は `nagaoka-liveonl` のため、`blue-capybara` で承認してからマージします（2026-12-03時点で競合なし・CIのチェックなし。過去のPRも `blue-capybara` がGitHubの画面でマージしています）。マージ方法は「Create a merge commit」にします（切り戻しでマージコミットをrevertするため）。マージコミットにタグを付けます：`git tag -a astro-release-<日付> <マージコミット> -m "Astro版の公開"` → push。
8. mainを選んで `dry_run` を手動実行し、1と同じ同期計画であることを確かめます（`dry_run` は変数が `false` でも動きます）。
9. 公開前の手動確認：8の件数、削除がないこと、バックアップの完全性の確認が終わっていること。
10. `PRODUCTION_DEPLOY_ENABLED` を `true` に戻します。
11. すぐにmainを選んで手動実行します（`dry_run`・`verify_only` はなし）。実行時点のWordPressの全データからビルドするため、停止中の記事の更新もこの1回で反映されます。「公開結果を確認」のステップが成功することを確かめます。

公開直後の確認（詳細は [3. 公開直後に確認する事項](#3-公開直後に確認する事項)）

12. Astro版の本番配信を確かめます（[A1](#a1)）：トップ、記事（ASCII・日本語）、連載、`/archive`、`/event`、`/culture-school`（React版）、`/preview/` の応答ヘッダー（`no-store`・`noindex`）、404・410の画面、`/privacy` の301。
13. `/oyako-brands/` を確かめてから、準備中ページを移します（[P13](#p13) の手順3と確認方法）：200・正式ページの表示・canonical、301の2件、QRコードのURL。確認後に `mv "$P/oyako-brands" "$W/oyako-brands-prelaunch"` を行い、もう一度 `/oyako-brands/` が200であることを確かめます。
14. 別管理と独立したディレクトリが変わっていないこと：`/lp/<既存のLP>/`、`/zukan/` などの独立したディレクトリ、`shop`・`cms` などのサブドメインのトップ。`sitemap.xml`・`robots.txt` が本番用であること（[A2](#a2)）。
15. 停止中に更新した記事があれば1件開き、反映されていることを確かめます。
16. CMSのプレビューは切り替えません（[D4](#d4) は公開後）。WordPressの「プレビュー」が、従来どおりステージングのReact版で開くことを確かめます（[A4](#a4)）。
17. GA4・GTMの計測を確かめます（[A2](#a2)）。
18. お問い合わせを1回、実際に送信します（[A5](#a5)）。
19. WordPressで記事を1件更新し、自動公開が動いて本番に反映されることを確かめます（[A3](#a3)）。11の実行が終わってから行います。
20. 判断期限（公開日に決める。例：11の完了から1時間）までに、下の「切り戻しの条件」で、継続か切り戻しかを決めます。継続なら、作業の日時・バックアップの保存先・タグ・確認結果を記録します。

自動実行と手動実行の重複（10・11）

- 10と11の間にWordPressの通知が来ると、その実行が先にAstro版を配置します。11の手動実行はその後に待ち、もう一度全データで配置します。結果は同じで害はありませんが、最初に配置するのは通知側の実行です。`gh run list` で先に動いた実行を見て、その「公開結果を確認」を確かめます。
- 同時に動く実行は `concurrency`（`cancel-in-progress: false`）で1件だけです。待機中の実行は、新しい実行が来ると取り消されます。どの実行も実行時点の全データでビルドするため、取り消しで更新が失われることはありません。
- 8の `dry_run` が待機中のときに通知が続くと、`dry_run` が取り消されることがあります。その場合は、8をやり直します。
- 作業中の重なりを避けるため、2〜11の間は、編集者に更新を控えてもらうのが確実です（依頼するかは公開日に決めます）。

切り戻しの条件

- [P8](#p8) の4で切り戻すもの：
  - 「公開結果を確認」が3回とも失敗し、すぐには原因を直せない。
  - トップ・記事・連載が5xxや404になる、またはCSS・JSが広く読み込まれない。
  - `/lp/`・独立したディレクトリ・サブドメインが変わっている。
  - 本番に `noindex` が付いている、または `robots.txt` がすべて拒否になっている。
  - 301・410が広く誤っている、または転送がループしている。
  - お問い合わせが送信できない。
- 切り戻さずに直すもの：個別記事の表示の崩れ、文言、GTM・GA4のイベントの不足（GTM側で直す）。
- `/oyako-brands/` だけに問題があるとき：準備中ページを戻し、[P13](#p13) の3行を再びコメントにしてmainから配置します（全体は切り戻しません）。
- 切り戻すときは、変数を `false` にした後で、待機中・実行中の実行を必ず取り消します（`gh run cancel <id>`）。残っていると、切り戻した後にAstro版が再び配置されます。

- 自動公開を再開するとき（切り戻しなどで止めた場合を含む）：変数を `true` に戻したあと、必ずmainで手動実行を1回行います。変数を戻すだけでは、次のWordPressの更新まで配置されません。
- 理由：本番の配置はこのワークフローだけで行うためです。

### D4

WordPressのプレビュー先の切り替え（公開後に実施）

- 状態：手順を確定（2026-12-02。CMSは変更していません。手順の詳細は [cms-preview-changes.md の変更3](cms-preview-changes.md#3-プレビューurlを切り替える公開日に実施)）。2026-12-03の決定で、公開当日には行わず、[P9](#p9) の変更1・2と合わせて公開後に行います。
- 現状（2026-12-02に読み取りで確認）：CMSの `wp-config.php` には `PREVIEW_FRONTEND_URL` の定義がありません。そのため、`wp-content/mu-plugins/preview-endpoint.php` などの既定値 `https://stg.oyakonojikanlabo.jp/preview` が使われ、WordPressの「プレビュー」はステージングのReact版を開いています（本番の `/preview` ではありません）。公開後もこの状態を保ちます。
- 切り替え（公開後、[P9](#p9) の変更1・2を適用してから）：
  1. CMSの `wp-config.php` を `public_html` の外の作業フォルダへ写して保存します（機密情報を含むため、手元やGitには置きません）。
  2. `wp-config.php`（`public_html/cms.oyakonojikanlabo.jp/wp-config.php`）の `/* 編集が必要なのはここまでです` の行（2026-12-02時点で89行目）より前に、`define('PREVIEW_FRONTEND_URL', 'https://oyakonojikanlabo.jp/preview/');` を1行足します。
  3. PHPの構文を確かめます（`php -l`。過去の作業と同じく、サーバーの `/opt/php-8.4.27/bin/php` を使います）。
- 戻し方：足した1行を消します（保存した `wp-config.php` と比べて差がないこと）。既定値のステージングに戻ります。切り替えた後に [P8](#p8) の切り戻しをするときは、ファイルを戻す前に行います。
- 理由：新しいデザインでプレビューするためです。切り替えるまでは、現行のプレビューが使えます。
- 確認方法：WordPressの「プレビュー」から、`https://oyakonojikanlabo.jp/preview/?…` の新しいデザインのプレビューが開くこと（[P10](#p10) のプレビューの項目）。戻した後は、ステージングのプレビューが開くこと。

### D5

同じURLでのリニューアルの告知

- 状態：未対応（文言・掲載場所は未定。公開の条件にはしていません）
- 何をするか：ドメイン（`oyakonojikanlabo.jp`）を変えずにデザインと名前の見せ方を変えたことを、利用者に知らせる告知を用意します。サイト内のお知らせ、LINE、SNSなどの掲載場所と文言を決めます。「親子の時間研究所が絵本のような暮らしに生まれ変わった」という書き方はしません（「サイトとブランドの位置づけ」）。
- 理由：同じURLのまま、ヘッダーの名前や構成が変わるためです。今回の実装では告知やバナーを追加していません。
- 確認方法：決めた場所に告知が出ていること。

## 3. 公開直後に確認する事項

### A1

主要URLのステータスと表示

- 状態：実施済み（2026-12-03。QRコードのURLは未確認）
- 何をするか：配信表の各URLを本番で開きます。対象はトップ、記事、連載、一覧（2ページ目と存在しないページ番号を含む）、イベント一覧・詳細（存在しないslugを含む）、`/concept`、`/about`、`/pico`、`/preview/`、`/lp/`、`/oyako-brands/`（`/oyako-brands` と `/oyako-brands/index.html` の301を含む）、Reactのまま残すページ、転送、410、404です。
- 理由：配信ルールの誤りは、本番の配置でしか確かめられない部分があるためです。
- 確認方法：
  - 200・301・404・410が配信表どおりであること。`/lp/` が切り替え前と同じ内容であること。
  - `/oyako-brands/` が200で、正式ページ（h1「親子の時間研究所について」）が表示され、canonical が `https://oyakonojikanlabo.jp/oyako-brands/` であること。印刷物のQRコードのURLからも正式ページが開くこと（[P13](#p13)）。
  - `curl -sI https://oyakonojikanlabo.jp/` などで、トップ・記事・一覧のHTMLに `Cache-Control: public, max-age=60, must-revalidate` が付いていること（[HTMLのキャッシュ](#htmlのキャッシュcache-control)）。

### A2

検索エンジン向けの設定と計測

- 状態：一部未確認（2026-12-03。`link_url` がGA4-Bに届いていない。`contact_submit` は未確認）
- 何をするか：本番のHTMLとファイルを確認します。
- 理由：本番ビルドだけで有効になる設定（index、GTM）があるためです。
- 確認方法：
  - noindexが付いていないこと。`robots.txt` が現行の内容とSitemap行であること。`sitemap.xml` の件数、canonical、OGP。確認用の表示が出ていないこと。
  - GTM（`GTM-WZ6QF8Z3`）が出力されていること。Tag Assistant とNetworkタブで、GA4-AとGA4-Bのページビューが各1回であること。
  - ブラウザの履歴変更（`/#goods` へのリンク、戻る・進む）で、余分なページビューが出ないこと。
  - [P14](#p14) のイベント（`navigation_click`・`menu_open`・`menu_close`・`contact_submit`）が、GA4-Bに届くこと（[P14](#p14) の確認方法）。
  - メディアからShopifyへ移って、GA4-Bのcid・sidが維持されること。

### A3

WordPressからの自動公開

- 状態：実施済み（2026-12-03、#237・#238）
- 何をするか：記事を1件更新し、WordPressからの通知で本番ワークフローが動くことを確認します。
- 理由：公開後の運用はこの自動公開に依存するためです。
- 確認方法：更新内容が本番の記事ページに反映されること。Shopify関連記事の同期は無効のままのため、そのジョブがスキップされること（[P6](#p6)）。

### A4

プレビュー（現行のReact版の維持）

- 状態：未確認（2026-12-03時点）
- 何をするか：公開後も、WordPressの「プレビュー」が従来どおり使えることを確認します。新しいプレビュー（[P9](#p9)・[D4](#d4)）は公開後に切り替えます。
- 理由：公開時はプレビュー先を切り替えないためです（2026-12-03決定）。
- 確認方法：下書きの記事で「プレビュー」を開き、ステージング（`https://stg.oyakonojikanlabo.jp/preview…`）のReact版のプレビューが表示されること。

### A5

お問い合わせの実送信

- 状態：未確認（2026-12-03時点）
- 何をするか：[P1](#p1) の「公開前の実送信確認」の手順で、本番の `/contact` から1回だけテスト送信します（種別は通常の宛先になるもの、画像を1枚添付）。
- 理由：Astro版のフォームからの実送信は、まだ確かめていないためです。確認サイトからは、`send-mail` のCORSが未確認です。
- 確認方法：管理者への通知メール、自動返信、`contact_messages` の行、画像の公開URL。テストの行と画像は運用者が削除します。送信できなければ、[D3](#d3) の切り戻しの条件に当たります。

## 4. 公開後に対応できる改善

| 項目                                     | 内容                                                                                                                                                                                                                                                                                                                                                                                                                      | 状態         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 旧プレビュー方式の停止                   | `preview/v1/post/{id}`、previewer ロール、Application Password の停止と失効。新方式の確認後に行う（[cms-preview-changes.md の変更4](cms-preview-changes.md#4-旧プレビュー方式の停止新方式の確認後)）                                                                                                                                                                                                                      | 未対応       |
| 新しいプレビューへの切り替え             | [P9](#p9) の変更1・2をCMSに適用し、[D4](#d4) でプレビュー先を本番の `/preview/` に切り替える。編集者と [P10](#p10) のプレビューの項目を確認する。それまでは現行のReact版（ステージング）のプレビューを使う（2026-12-03決定）                                                                                                                                                                                              | 未対応       |
| 現行Reactのページの移行                  | [P1](#p1) を案Aで進めた場合に、残したページを順にAstro版へ移し、React版のビルドと配信ルールを外す                                                                                                                                                                                                                                                                                                                         | 未対応       |
| 管理から外したディレクトリの整理         | `post-cache`・`series-cache` など、使わなくなったサーバー上のディレクトリを消す（[P3](#p3) の未確認事項を解消してから）                                                                                                                                                                                                                                                                                                   | 未確認       |
| サーバー上の作業フォルダの整理           | リハーサルの作業フォルダ `/home/ishioroshiya/oyakonojikanlabo.jp/.ojl-rehearsal-20261202T144553Z`（本番ファイルの写しを含む）と、公開時の作業フォルダ `.ojl-release-<日時>` を、安定稼働を確かめてから消す                                                                                                                                                                                                                | 未対応       |
| 写真の使用許諾                           | [P7](#p7) に挙げた、被写体や権利者の許諾が別に要りうる写真について、許諾の有無を確かめる                                                                                                                                                                                                                                                                                                                                  | 未確認       |
| 法務文書・表記の確認                     | [P7](#p7) の法務文書の表記、titleの末尾と `og:site_name`（現行を維持）。二十四節気の2028年の節入り日を2027年中に追加する                                                                                                                                                                                                                                                                                                  | 未対応       |
| イベント予約のテスト送信                 | 現行Reactのままの `/event/<slug>/reserve` を使うイベントが出たときに、テスト送信で確かめる（[P10](#p10)）                                                                                                                                                                                                                                                                                                                 | 未対応       |
| 現行アプリの型エラー・依存の脆弱性       | PR #40の時点で、現行アプリの型エラー18件と依存の脆弱性31件（renewal 側は `astro check` 0件、脆弱性0件）。Reactのまま残すページに関わるものは、[P1](#p1) と合わせて判断する                                                                                                                                                                                                                                                | 未対応       |
| `/concept` のヒーロー画像                | 写真を画面の全幅に広げているが、元画像は1200×675で、CMSにもこれより大きいサイズの画像がない（`2026/04/8.jpg`）。1920px以上の画面では1.6倍以上に拡大されて粗く見えるため、高解像度の元画像を入手できたら差し替える                                                                                                                                                                                                         | 未対応       |
| イベント詳細の共有ボタン・画像の切り替え | React版の共有（X・Facebook・LINE・メール）と、メイン画像・作家写真の切り替え表示は移していない。記事詳細にも共有ボタンはないため、サイト全体で入れるかを決める。画像はギャラリーとして一覧で表示している                                                                                                                                                                                                                  | 未対応       |
| イベント詳細の固定予約ボタン             | スマートフォン（767px以下）の画面下部に固定し、「ほかのイベント」（なければフッター）に入ると下へ隠す。「ほかのイベント」のカードが帯に重なる問題は、カードを小さな横並びの一覧にして解消した（2026-11-17）。残る確認：iPhoneのホームバー付近（safe-area）の余白、実機でのスクロール中の隠れ方・戻り方、ブラウザーの「戻る」でのスクロール位置の復元（Chromiumでのみ確認済み）。確認サイトで実機を確認する（[P10](#p10)） | 未確認       |
| 親子の時間研究所の紹介ページ             | Astro版を実装済み（2026-11-17）。2026-12-03の公開時に切り替えた（[P13](#p13)）。作業フォルダへ移した準備中ページを残すか消すかを決める                                                                                                                                                                                                                                                                                    | 切り替え済み |
| PICOの紹介ページ                         | Astro版を実装済み（2026-11-17）。リンク先の `/culture-school`・`/contact-pico` は現行React（[P1](#p1)）。原稿・店舗情報の確認は [P7](#p7)                                                                                                                                                                                                                                                                                 | 実装済み     |
| GA4-AとGA4-Bの集約                       | 当面はGA4-Aへのページビューを維持し、新しい計測はGA4-Bへ送る。将来1つにまとめるかは未決定（[計測](#計測gtmga4shopify)）                                                                                                                                                                                                                                                                                                   | 未確認       |
| 公開状態の通知                           | dispatchやActionsの失敗を、WordPressの管理画面に表示する                                                                                                                                                                                                                                                                                                                                                                  | 未対応       |
| WordPress保存時のActionsの二重起動       | WordPressで1回保存すると、`repository_dispatch` で本番ワークフローが2回起動する（2026-12-03の #237・#238）。リニューアル前からの既知の問題。どちらも全データでビルドするため結果は同じだが、ビルドと配置が1回分むだになる                                                                                                                                                                                                 | 未対応       |
| GTMのナビのタグの `link_url`             | `navigation_click` の `link_url` がGA4-Bへ送られていない（dataLayerには値がある。2026-12-03確認）。GTMのナビのタグのパラメータと変数を確かめて直す（サイトのコードの修正は不要）                                                                                                                                                                                                                                          | 未対応       |
| お問い合わせ・プレビュー・QRコードの確認 | 公開当日に確認していない [A5](#a5)（実送信と `contact_submit`）、[A4](#a4)（React版のプレビュー）、[P13](#p13) のQRコードのURL                                                                                                                                                                                                                                                                                            | 未確認       |
| 連載本文のNUL文字                        | `/series/series-doikaya-2611` のHTMLに、WordPressの本文由来のNUL文字が2バイトある。表示への影響は見つかっていない。CMSの本文を直す                                                                                                                                                                                                                                                                                        | 未対応       |
| 公開の記録をmainへ                       | 公開結果を記録したこの文書の更新は、作業ブランチにだけある。mainへ入れるとmainへのpushで本番の配置が1回走る（害はない）ため、次の変更と合わせて入れる                                                                                                                                                                                                                                                                     | 未対応       |
