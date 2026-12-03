# リニューアル版（Astro）

Claude Designのデザイン「絵本のような暮らし」をAstroの静的生成で実装する作業場所です。現行サイト（リポジトリ直下のVite + React）とは依存関係・ビルド・出力先を分けています。現行の本番ビルド・デプロイ・GitHub Actionsには影響しません。

公開は別途指定する日に切り替えます。それまで現行サイトと、WordPress更新による自動公開は従来どおり動きます。公開までの工程と公開時の作業は [docs/renewal/release-plan.md](../docs/renewal/release-plan.md) にまとめています。実装で公開時の作業（配信ルール、デプロイ対象のディレクトリ、CMSの設定など）が増えたら、同じ変更の中でこの文書のチェックリストと該当する節に追記してください。

## 使い方

Node.js 22.23.4以上が必要です（CIと同じNode 22系）。

```bash
cd renewal
npm ci
npm run dev           # 開発サーバー http://localhost:4321/
npm run build         # 本文用CSSを取得してから静的ビルド（出力: renewal/dist）
npm run serve:dist    # ビルド結果を本番と同じURL対応で配信 http://localhost:4322/（npm run preview も同じ）
npm run check         # 型検査（astro check）
npm test              # 単体テストと成果物検査（成果物検査は build 後に有効）
php tests/cms/preview-authorize.php   # 署名付きプレビューの否定テスト（CMSリポジトリを読むだけ）
node scripts/verify-browser.mjs       # ブラウザーでの受け入れ確認（dev と serve:dist を起動した状態で）
```

`verify-browser.mjs` は、リポジトリ直下の既存依存 `playwright-chromium` を使います。直下で `npm ci` していない場合は、`PLAYWRIGHT_MODULE` にパッケージのパスを指定してください。

## 環境の切り替え

| `RENEWAL_ENV`   | 用途                         | 検索エンジン | 計測（GTM） | robots.txt          |
| --------------- | ---------------------------- | ------------ | ----------- | ------------------- |
| 未指定（local） | ローカル確認                 | noindex      | なし        | 全拒否              |
| `review`        | 関係者レビュー用の確認サイト | noindex      | なし        | 全拒否              |
| `production`    | 本番公開                     | index        | あり        | 現行の内容＋Sitemap |

`production` を明示しない限り、検索エンジンには公開されません。確認サイトではnoindexに加えてサーバー側のアクセス制限（Basic認証など）を設定します。

`production` 以外のビルドには、確認用の表示が入ります。確認サイト（`review`）は関係者に公開時に近い表示で見せるため、確認用一覧 `/review/` だけを生成し、リンクの印・右下の入口・404画面の説明は出しません（`src/config/env.ts` の `SHOW_REVIEW_MARKS`）。確認サイトへの配置は [release-plan.md の「確認サイトへの配置」](../docs/renewal/release-plan.md#確認サイトへの配置) を参照してください（配信ルールは `deploy/htaccess-review.conf`）。

- 確認用一覧 `/review/`：現在確認できるページ、トップ・ヘッダー・フッターのリンクの状態、未実装・未確定のURL、すべての記事を一覧にしています。ローカルでは画面右下の「確認用一覧」から開けます。確認サイトではURLを直接開きます。
- リンクの印：実装済みのページへのリンクには何も付けません。それ以外のリンクには点線の枠と「未実装」「URL未確定」「別管理」「ページなし」の印を付けます（判定は `src/lib/review/routes.ts`）。
- 404画面：未実装のURLを開くと、そのURLの状態を説明します。

これらは本番のビルドには含まれません（`tests/dist.test.mjs` で検査）。Astro標準の `astro preview` はビルド後の配置（`post-pages/` など）に対応していないため使いません。

## URLと出力の対応

開発サーバーでは公開URLのまま表示できます。ビルド後に、現行の `.htaccess` が参照する配置へ並べ替えます（`integrations/pack-output.mjs`）。

| 公開URL                                         | ページ                                 | ビルド後の配置                     | 現行 `.htaccess`                                                                |
| ----------------------------------------------- | -------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------- |
| `/`                                             | `src/pages/index.astro`                | `index.html`                       | そのまま                                                                        |
| `/<slug>`                                       | `src/pages/[slug].astro`               | `post-pages/<slug>.html`           | 既存の記事リライト                                                              |
| `/series/<slug>`                                | `src/pages/series/[slug].astro`        | `series-pages/<slug>.html`         | 既存の連載リライト                                                              |
| `/concept`・`/about`                            | `src/pages/concept.astro` など         | `post-pages/<名前>.html`           | 既存の記事リライト                                                              |
| `/pico`                                         | `src/pages/pico.astro`                 | `post-pages/pico.html`             | 既存の記事リライト（Reactのルートより先に一致）                                 |
| `/contact`・`/privacy-policy`・`/notationbased` | `src/pages/contact.astro` など         | `post-pages/<名前>.html`           | 既存の記事リライト（Reactのルートより先に一致）                                 |
| `/oyako-brands/`                                | `src/pages/oyako-brands.astro`         | `post-pages/oyako-brands.html`     | 公開時に別管理の除外を切り替え（release-plan.md の P13）                        |
| `/archive`（`/page/<n>`）                       | `src/pages/archive/[...page].astro`    | `list-pages/archive.html` など     | 準備済み（`deploy/htaccess-production.conf`）                                   |
| `/tag/<slug>`（`/page/<n>`）                    | `src/pages/tag/[slug]/[...page].astro` | `tag-pages/<slug>.html` など       | 準備済み（`deploy/htaccess-production.conf`）                                   |
| `/search`                                       | `src/pages/search.astro`               | `list-pages/search.html`           | 準備済み（`deploy/htaccess-production.conf`）                                   |
| `/features`（`/page/<n>`）                      | `src/pages/features/[...page].astro`   | `list-pages/features.html` など    | 準備済み（`deploy/htaccess-production.conf`）                                   |
| `/event`                                        | `src/pages/event/index.astro`          | `list-pages/event.html`            | 準備済み（`deploy/htaccess-production.conf`）                                   |
| `/event/<slug>`                                 | `src/pages/event/[slug].astro`         | `event-pages/<slug>.html`          | 準備済み（`deploy/htaccess-production.conf`）                                   |
| `/preview/`                                     | `src/pages/preview.astro`              | `preview/index.html`               | ディレクトリとして配信（no-store・noindexは `deploy/htaccess-production.conf`） |
| `/sitemap.xml`・`/robots.txt`                   | `src/pages/*.ts`                       | ルート                             | そのまま                                                                        |
| —                                               | —                                      | `_astro/`（ハッシュ付きのCSS・JS） | 長期キャッシュ（`deploy/htaccess-production.conf`）                             |

canonical・内部リンク・サイトマップは公開URLから作ります。`post-pages` などの内部配信用ディレクトリは含まれません（`tests/dist.test.mjs` で検査）。

イベント予約（`/event/<slug>/reserve`）・PICOへのお問い合わせ・スクールなどは、まだ現行（React）のページです。問い合わせ（`/contact`）はAstro版で、フォームだけをReactで動かし、現行と同じ送信先へ送ります（release-plan.md の「お問い合わせの送信先」）。法務ページは現行と同じWordPressの固定ページからビルド時に取得します。URLは変えません。公開時は現行Reactの成果物を `react-app.html` として同梱し、これらのURLだけReactへ渡します（release-plan.md の P1 案A。`npm run assemble:prod`）。

## 構成

```text
src/
├── config/           site.ts（URL・ナビ・暫定採用の表記）、env.ts（ビルド環境。サーバー側専用）
├── data/             provisional.ts（データ元が未確定の仮データ）
├── lib/wp/           data.ts（ビルド時のWordPress取得。連載の整合チェックは既存スクリプトを再利用）
├── lib/content/      本文処理（CSSの隔離、CMSリンクの付け替え、連載目次の差し込み、日付など）。sekki.ts はトップの季節表示の二十四節気の表
├── lib/preview/      署名付きプレビューAPIの呼び出しと応答の変換
├── components/react/ 公開版とプレビュー版で共有する表示部品（ArticleView・SeriesView・SeriesToc・PreviewApp）
├── components/       Astroの共通部品（ヘッダー・フッター・カード・LINE CTA）
├── client/           ブラウザー側の処理（UTM・メニュー・本文の初期化・プレビュー用のscript実行）
└── styles/           トークン・共通部品・記事・トップのCSS。generated/ はビルド時に生成（Git管理外）
```

既存コードから再利用しているもの：`scripts/generate-post-cache.mjs`（連載の正規化・予約slug）、`src/lib/seriesToc.mjs`、`src/lib/eventSchedule.ts`、`src/utils/utm.ts`。現行側でこれらを修正したときは、リニューアル版にも影響します。

## トップの季節表示

ヒーロー左下の「小雪のころ — 2026.11」は、閲覧時の日本時間でブラウザーが表示します（`src/lib/content/sekki.ts`、`src/client/season.ts`）。節入り日は国立天文台 暦計算室の暦要項（`https://eco.mtk.nao.ac.jp/koyomi/yoko/<年>/rekiyou<年の下2桁>2.html`）から収録しています。対応年は2025〜2027年です。毎年、翌年の暦要項が公開されたら、`SEKKI_DAYS` にその年の24個の節入り日を足してください。表にない年は年月だけを表示します。

## 既知の課題

- トップのヒーロー画像に重ねる白いロゴ・ナビ（PC）は、明るい写真や白い部分の多い写真では、背景とのコントラストが目安で2:1前後にとどまり、小さい文字の基準（4.5:1）を満たしません。写真全体へのブラウン15%の重ね（`styles/top.css`）とナビの輪郭の影（`styles/components.css`）で少し改善していますが、写真の明るさを保つため、これ以上は暗くしていません（2026-11-30）。ヒーロー画像を選ぶときは、上部が明るすぎない写真を選ぶか、ナビの帯に背景を敷くなどの対応を別途検討します。

## 本文の表示

- WordPressのブロックCSS（WordPress標準・Arkhe Blocks・Shopify商品・Rinker）は、ビルド時にCMSから取得し、`.wp-content` の中だけに効くよう変換します（`scripts/fetch-wp-styles.mjs`）。旧テーマ全体用のCSSは読み込みません。
- 記事固有の `customCss` も `.wp-content` の中に限定し、ヘッダー・フッターへ漏れないようにします。
- 本文中のscriptは、公開版では静的HTMLのままブラウザーが実行します。プレビュー版では `client/activateScripts.ts` が1回だけ実行します。JSON-LDは実行しません。
- 現行の Shadow DOM・document Proxy は使いません。本文が通常のDOMにあるため、記事のscriptは `document.querySelector` で要素を見つけられます。
- WordPress（Arkhe Blocks）のうちJSで動く部品は、プラグインのJSを読み込まず、標準のHTML・CSSで代替します。アコーディオンは標準の `details` で開閉し（`styles/article.css`）、スライダーは横スクロールの一覧にします（同）。リンクボックスは `client/enhance.ts` が箱全体を1つのリンクとして扱います。これらはArkheのクラス名・属性に依存する互換処理で、`article.css` では「WordPress互換」と注記しています。CMSを変えて該当する部品がなくなったら削除できます。
- WordPressのJSが無いと動かない要素は、本文の変換時に取り除きます（`lib/content/wpCompat.ts`、記事本文のみ）。画像のライトボックスは拡大ボタンと拡大カーソルを除いて通常の画像にし、WordPress記事の埋め込みは非表示のiframeを除いて元記事のタイトルのリンクだけを残します。Arkheのタブは使用記事がないため未対応です。
- 今後の検討事項：本文用のWordPress・プラグインのCSSは、開発サーバーの起動時とビルド時に毎回CMSから取得しています（バージョンは固定していません）。ビルドの再現性、プラグイン更新による意図しない表示の変化の防止、CMSの変更への対応、外部依存の削減のため、取得したCSSの固定化（リポジトリへの保存や取得元のバージョン固定）や、Astro独自のCSSへの段階的な置き換えを検討します。
- 本文中のCMSドメインの記事リンク（`cms.oyakonojikanlabo.jp/<slug>/`）は、表示時に公開URLへ付け替えます。CMSのURLはログイン画面へ転送されるためです。WordPressの本文データは変更しません。

## プレビュー

WordPressの「プレビュー」で発行される署名付きリンク（記事ID・発行者・12時間の期限に限定）を `/preview/` で受け取り、CMSの `ojl/v1/series-preview` から取得して表示します。公開ビルドを待ちません。共通の認証情報はブラウザーへ渡しません。

ローカルでは有効なトークンを用意できないため、開発サーバーだけで使える架空データで表示を確認できます（`/preview/?fixture=post`、`/preview/?fixture=series`）。本番ビルドでは使えません。

CMS側に必要な変更は [docs/renewal/cms-preview-changes.md](../docs/renewal/cms-preview-changes.md) を参照してください。
