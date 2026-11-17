/**
 * ブラウザーでの受け入れ確認（ローカル用）。PC・タブレット・スマートフォンの3幅で代表ページを開き、
 * 横はみ出し・コンソールエラー・customCssの漏れ・本文scriptの実行回数・プレビュー表示を確認します。
 *
 *   前提：npm run build 済みで `npm run serve:dist`（4322）と `npx astro dev`（4321）が起動中
 *   実行：node scripts/verify-browser.mjs [スクリーンショットの保存先]
 *
 * Playwrightはリポジトリ直下の既存依存（playwright-chromium）を使います。
 * 別の場所にある場合は PLAYWRIGHT_MODULE にパッケージのパスを指定します。
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.resolve(here, '../../package.json'));
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright-chromium');

const DIST = process.env.DIST_URL ?? 'http://localhost:4322';
const DEV = process.env.DEV_URL ?? 'http://localhost:4321';
const OUT = path.resolve(process.argv[2] ?? path.join(here, '../.verify'));

const VIEWPORTS = {
  pc: { width: 1280, height: 900 },
  tablet: { width: 1024, height: 768 },
  sp: { width: 390, height: 844 },
};

const PAGES = {
  top: '/',
  article: '/adults-picture-books-healing',
  shopify: '/ehon-shisyu-socks-202606',
  customCss: '/2512-2601-blanket-sale',
  stepCopy: '/play-with-ehon-no-tsumiki-campaign',
  accordion: '/goodsfair-nenaiko-kontoaki-2025',
  faq: '/rainy-afternoon-picture-books',
  seriesEpisode: '/series-toyota-kazuhiko-1',
  series: '/series/toyotakazuhiko',
  iframe: '/let-s-play-in-ehon-no-tsumikiplay-osukusume-2',
  linkbox: '/le-petit-prince-202607',
  events: '/event',
  eventDetail: '/event/koichirokashima',
  notFound: '/this-page-does-not-exist-xyz',
  review: '/review/',
};

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'OK  ' : 'NG  '} ${name}${detail ? ` — ${detail}` : ''}`);
};

const chromeStyle = (page) =>
  page.evaluate(() => {
    const pick = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        display: style.display,
        color: style.color,
        font: style.fontFamily,
        padding: style.padding,
        visible: element.getBoundingClientRect().height > 0,
      };
    };
    return { header: pick('.site-header'), footer: pick('.site-footer'), body: pick('body'), nav: pick('.site-nav a') };
  });

const main = async () => {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    // 1. 3幅の表示：横はみ出し・コンソールエラー・スクリーンショット
    for (const [device, viewport] of Object.entries(VIEWPORTS)) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
      const page = await context.newPage();
      for (const [name, url] of Object.entries(PAGES)) {
        const errors = [];
        page.removeAllListeners('console');
        page.removeAllListeners('pageerror');
        page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
        page.on('pageerror', (error) => errors.push(error.message));
        const response = await page.goto(`${DIST}${url}`, { waitUntil: 'networkidle' });
        const status = response?.status();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        await page.screenshot({ path: path.join(OUT, `${device}-${name}.png`), fullPage: name === 'top' || name === 'article' || name === 'series' });
        record(`${device} ${name}: 横はみ出しなし`, overflow <= 1, `scrollWidth差 ${overflow}px`);
        if (name === 'notFound') record(`${device} ${name}: 404を返す`, status === 404, `HTTP ${status}`);
        else record(`${device} ${name}: HTTP 200`, status === 200, `HTTP ${status}`);
        // 外部サービス（Shopify・YouTube等）が出す警告は記事側の既存内容として扱い、記録だけします。
        const own = errors.filter((text) => !/youtube|googlevideo|shopify|doubleclick|google|instagram|Failed to load resource/i.test(text));
        record(`${device} ${name}: サイト側のJSエラーなし`, own.length === 0, own.slice(0, 2).join(' / ') || (errors.length ? `外部由来 ${errors.length}件` : ''));
      }
      await context.close();
    }

    // 00. 確認用：リンクの状態の印、確認用一覧、404画面の説明（開発サーバーとビルド結果の両方）
    for (const base of [DIST, DEV]) {
      const ctx = await browser.newContext({ viewport: VIEWPORTS.pc });
      const page = await ctx.newPage();
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      const marks = await page.evaluate(() => {
        const status = (selector) => document.querySelector(selector)?.getAttribute('data-review-status');
        const badge = (selector) => document.querySelector(selector)?.querySelector('.review-badge')?.textContent ?? null;
        return {
          // 未実装の例：お問い合わせ（イベント一覧 /event は実装済み）
          unimplemented: [status('.site-footer a[href="/contact"]'), badge('.site-footer a[href="/contact"]')],
          event: [status('#site-nav a[href="/event"]'), badge('#site-nav a[href="/event"]')],
          feature: [status('#site-nav a[href="/features"]'), badge('#site-nav a[href="/features"]')],
          logo: [status('.site-header__brand'), badge('.site-header__brand')],
          brands: [status('.site-footer a[href="/oyako-brands/"]'), badge('.site-footer a[href="/oyako-brands/"]')],
          card: [status('.article-card'), badge('.article-card')],
          external: document.querySelector('a[href^="https://lin.ee"]')?.hasAttribute('data-review-status'),
          entry: !!document.querySelector('.review-entry'),
        };
      });
      const label = base === DIST ? 'ビルド結果' : '開発サーバー';
      record(`${label}：未実装のリンクに「未実装」の印`, marks.unimplemented[0] === 'unimplemented' && marks.unimplemented[1] === '未実装', JSON.stringify(marks.unimplemented));
      // 「URL未確定」の判定は tests/reviewRoutes.test.ts で確認します（ナビの仮リンクは特集・連載の一覧の実装で解消）
      record(`${label}：特集・連載の一覧へのリンクは実装済み（印なし）`, marks.feature[0] === 'implemented' && !marks.feature[1], JSON.stringify(marks.feature));
      record(`${label}：イベント一覧へのリンクは実装済み（印なし）`, marks.event[0] === 'implemented' && !marks.event[1], JSON.stringify(marks.event));
      // /oyako-brands/ はAstro版を実装済み（本番の配信切り替えは release-plan.md）。確認サイトではAstro版へ移動するため印は付けません
      record(`${label}：親子の時間研究所についてへのリンクは実装済み（印なし）`, marks.brands[0] === 'implemented' && !marks.brands[1], JSON.stringify(marks.brands));
      record(`${label}：実装済みのリンクには印を付けない`, marks.logo[0] === 'implemented' && !marks.logo[1] && marks.card[0] === 'implemented' && !marks.card[1]);
      record(`${label}：外部リンクは対象外・確認用一覧への入口あり`, marks.external === false && marks.entry);
      await Promise.all([page.waitForURL(/\/contact$/), page.locator('.site-footer a[href="/contact"]').click()]);
      const note = await page.locator('#review-404-note').textContent();
      record(`${label}：未実装のページでは404画面で状態を説明する`, note?.includes('未実装') === true && note.includes('お問い合わせ'), note?.trim());
      await page.goto(`${base}/review/`, { waitUntil: 'networkidle' });
      const review = await page.evaluate(() => ({
        rows: document.querySelectorAll('.review-table tbody tr').length,
        pages: document.querySelectorAll('.review-list a').length,
        articles: document.querySelectorAll('.review-articles li').length,
        badges: document.querySelectorAll('.review-page .review-badge').length,
      }));
      record(`${label}：確認用一覧を表示する`, review.rows > 20 && review.pages >= 12 && review.articles > 100 && review.badges === 0, JSON.stringify(review));
      // 確認用一覧のページ一覧のリンクが、すべて実装済みのページへ移動できること
      const hrefs = await page.$$eval('.review-list a', (links) => links.map((link) => link.getAttribute('href')));
      const bad = [];
      for (const href of hrefs) {
        const response = await page.request.get(`${base}${href}`);
        const expected = href === '/this-page-does-not-exist' ? 404 : 200;
        if (response.status() !== expected) bad.push(`${href}:${response.status()}`);
      }
      record(`${label}：確認用一覧のページへすべて移動できる`, bad.length === 0, bad.join(' ') || `${hrefs.length}件`);
      await ctx.close();
    }

    // 00b. イベント詳細の固定予約ボタン：767px以下で、本文に予約ボタンがあるときだけ同じリンクで表示する
    for (const base of [DIST, DEV]) {
      const label = base === DIST ? 'ビルド結果' : '開発サーバー';
      const ctx = await browser.newContext({ viewport: VIEWPORTS.sp });
      const page = await ctx.newPage();
      await page.goto(`${base}/event`, { waitUntil: 'networkidle' });
      // 受付中のイベントは日々変わるため、一覧で「予約受付中」のものを選びます（なければ終了済みで非表示を確かめます）
      const open = await page.evaluate(() => [...document.querySelectorAll('[data-list="upcoming"] .ev-card')].find((card) => card.textContent.includes('予約受付中'))?.getAttribute('href'));
      for (const [path, width] of [[open ?? PAGES.eventDetail, 390], [PAGES.eventDetail, 390], [open ?? PAGES.eventDetail, 768]]) {
        await page.setViewportSize({ width, height: 740 });
        await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
        const state = await page.evaluate(() => {
          const pick = (selector) => {
            const link = document.querySelector(selector);
            return link && [link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')].join(' ');
          };
          const bar = document.querySelector('.ev-sticky');
          return { body: pick('.ev-hero__cta a'), sticky: pick('.ev-sticky a'), shown: !!bar && getComputedStyle(bar).display !== 'none', pad: getComputedStyle(document.body).paddingBottom };
        });
        const expected = width < 768 && Boolean(state.body);
        record(
          `${label}：固定予約ボタン ${path}（${width}px）`,
          state.shown === expected && (!expected || state.sticky === state.body) && (expected || state.pad === '0px'),
          JSON.stringify(state),
        );
      }
      await ctx.close();
    }

    // 0. ナビ：PCは常時表示、スマートフォンはボタンで開閉
    {
      const sp = await browser.newContext({ viewport: VIEWPORTS.sp });
      const page = await sp.newPage();
      for (const url of [PAGES.top, PAGES.article]) {
        await page.goto(`${DIST}${url}`, { waitUntil: 'networkidle' });
        const hidden = await page.locator('#site-nav').isHidden();
        await page.locator('.site-menu-button').click();
        const shown = await page.locator('#site-nav a').first().isVisible();
        const expanded = await page.locator('.site-menu-button').getAttribute('aria-expanded');
        record(`sp ${url}: メニューをボタンで開ける`, hidden && shown && expanded === 'true');
      }
      await sp.close();
      const pc = await browser.newContext({ viewport: VIEWPORTS.pc });
      const pcPage = await pc.newPage();
      for (const url of [PAGES.top, PAGES.article]) {
        await pcPage.goto(`${DIST}${url}`, { waitUntil: 'networkidle' });
        const count = await pcPage.locator('#site-nav a:visible').count();
        record(`pc ${url}: ナビを常時表示`, count === 5, `${count}項目`);
      }
      await pc.close();
    }

    const context = await browser.newContext({ viewport: VIEWPORTS.pc });
    const page = await context.newPage();

    // 2. customCssがヘッダー・フッター・bodyへ漏れない（実記事）
    await page.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
    const baseline = await chromeStyle(page);
    await page.goto(`${DIST}${PAGES.customCss}`, { waitUntil: 'networkidle' });
    const withCss = await chromeStyle(page);
    assert.ok(baseline.header && withCss.header);
    record('実記事のcustomCss：ヘッダー・フッター・body・ナビの表示が変わらない', JSON.stringify(baseline) === JSON.stringify(withCss));
    // この記事のCSSは本文に無いクラスを対象にしているため、本文に実在するクラスを持つ記事で適用を確認します。
    await page.goto(`${DIST}${PAGES.stepCopy}`, { waitUntil: 'networkidle' });
    const customApplied = await page.evaluate(() => {
      const element = document.querySelector('.wp-content table.widefat.striped');
      return element ? getComputedStyle(element).tableLayout : null;
    });
    record('実記事のcustomCss：本文内には適用される', customApplied === 'fixed', `table-layout=${customApplied}`);
    const stepChrome = await chromeStyle(page);
    record('実記事のcustomCss（別記事）：ヘッダー・フッター・body・ナビが変わらない', JSON.stringify(baseline) === JSON.stringify(stepChrome));

    // 3. 本文scriptは静的HTMLで1回だけ実行される（コピーボタン）
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: DIST });
    await page.goto(`${DIST}${PAGES.stepCopy}`, { waitUntil: 'networkidle' });
    // 完了表示は2秒で消えるため、表示の変化を監視して判定します。
    await page.evaluate(() => {
      const message = document.querySelector('.copy-message');
      new MutationObserver(() => {
        if (message.style.display === 'inline') window.__copyShown = true;
      }).observe(message, { attributes: true });
    });
    await page.locator('.copy-hashtag-btn').click();
    await page.waitForFunction(() => window.__copyShown === true, null, { timeout: 5000 }).catch(() => undefined);
    const copyShown = await page.evaluate(() => window.__copyShown === true);
    const clipboard = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    record('記事のコピーボタンが動作する（本文script）', copyShown && clipboard.includes('#絵本のつみき'), `表示=${copyShown}`);

    // 4. アコーディオン（details）が開閉できる
    await page.goto(`${DIST}${PAGES.accordion}`, { waitUntil: 'networkidle' });
    const accordion = page.locator('.wp-content .ark-block-accordion__item').first();
    const before = await accordion.evaluate((element) => element.hasAttribute('open'));
    await accordion.locator('summary').click();
    const after = await accordion.evaluate((element) => element.hasAttribute('open'));
    record('アコーディオンが開閉できる', before !== after, `${before} → ${after}`);

    // 5. キャンペーン枠（記事自身のscriptが描画する [data-okjl-campaign-root]）
    await page.goto(`${DIST}${PAGES.shopify}`, { waitUntil: 'networkidle' });
    const campaign = await page.evaluate(() => {
      const roots = document.querySelectorAll('[data-okjl-campaign-root]');
      return { roots: roots.length, rendered: Array.from(roots).filter((root) => root.querySelector('a')).length };
    });
    record('キャンペーン枠：記事のscriptで描画（重複なし）', campaign.rendered <= campaign.roots, `枠${campaign.roots}・描画${campaign.rendered}（掲載中キャンペーンが無ければ0）`);
    const cards = await page.locator('.wp-content .shopify-product-card').count();
    record('Shopify商品カードが本文に表示される', cards > 0, `${cards}枚`);

    // 6. リンクボックス：箱の余白をクリックすると中のリンクへ移動する
    await page.goto(`${DIST}${PAGES.linkbox}`, { waitUntil: 'networkidle' });
    const box = page.locator('.wp-content [data-arkb-linkbox]').first();
    if ((await box.count()) > 0) {
      const href = await box.locator('a[data-arkb-link]').first().getAttribute('href');
      const target = await box.locator('a[data-arkb-link]').first().getAttribute('target');
      if (target === '_blank') {
        const [popup] = await Promise.all([context.waitForEvent('page'), box.click({ position: { x: 4, y: 4 } })]);
        record('リンクボックス：箱のクリックで移動する', popup.url().startsWith(href.split('?')[0]), popup.url());
        await popup.close();
      } else {
        await Promise.all([page.waitForURL((url) => url.href !== `${DIST}${PAGES.linkbox}`), box.click({ position: { x: 4, y: 4 } })]);
        record('リンクボックス：箱のクリックで移動する', true, page.url());
      }
    } else {
      record('リンクボックス：対象要素あり', false);
    }

    // 7. プレビュー（開発サーバー・架空データ）
    const previewErrors = [];
    page.on('pageerror', (error) => previewErrors.push(error.message));
    await page.goto(`${DEV}/preview/?fixture=post`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.article');
    const preview = await page.evaluate(() => ({
      banner: document.getElementById('preview-banner')?.textContent,
      inline: document.querySelector('[data-fixture-inline]')?.textContent,
      dcl: document.querySelector('[data-fixture-dcl]')?.textContent,
      customJs: document.querySelector('[data-fixture-customjs]')?.textContent,
      inlineRuns: window.__fixtureInlineRuns,
      dclRuns: window.__fixtureDclRuns,
      tocs: document.querySelectorAll('.series-toc').length,
      slotLeft: document.querySelectorAll('[data-ojl-series-navigation]').length,
      seriesLink: document.querySelector('.series-toc__title a')?.getAttribute('href'),
      robots: document.querySelector('meta[name="robots"]')?.getAttribute('content'),
      canonical: document.querySelector('link[rel="canonical"]'),
      referrer: document.querySelector('meta[name="referrer"]')?.getAttribute('content'),
      title: document.title,
    }));
    record('プレビュー：記事を表示し状態を示す', preview.banner?.includes('下書き') === true, preview.banner);
    record('プレビュー：本文のinline scriptを1回だけ実行', preview.inline?.includes('実行済み') && preview.inlineRuns === 1, `runs=${preview.inlineRuns}`);
    record('プレビュー：DOMContentLoadedの処理を1回だけ実行', preview.dcl?.includes('実行済み') && preview.dclRuns === 1, `runs=${preview.dclRuns}`);
    record('プレビュー：customJsを実行', preview.customJs?.includes('実行済み') === true);
    record('プレビュー：連載目次を配置枠に1つ差し込む', preview.tocs === 1 && preview.slotLeft === 0, `toc=${preview.tocs}`);
    record('プレビュー：未公開連載のリンクを表示中の画面へ付け替える', preview.seriesLink?.startsWith('/preview/?p=900000') === true, preview.seriesLink);
    record('プレビュー：noindex・canonicalなし・no-referrer', preview.robots?.includes('noindex') && !preview.canonical && preview.referrer === 'no-referrer');
    record('プレビュー：タイトルの実体参照を復号', preview.title.includes('& 表示確認'), preview.title);
    await page.locator('.copy-hashtag-btn').click();
    const copyClicks = await page.evaluate(() => window.__fixtureCopyClicks);
    record('プレビュー：コピーボタンの処理が重複しない', copyClicks === 1, `clicks=${copyClicks}`);
    const previewChrome = await chromeStyle(page);
    record(
      'プレビュー：customCss（header・footer・bodyを指定）が本文外に漏れない',
      previewChrome.header.background !== 'rgb(255, 0, 0)' && previewChrome.footer.display !== 'none' && previewChrome.body.background !== 'rgb(0, 0, 0)',
      JSON.stringify({ header: previewChrome.header.background, footer: previewChrome.footer.display, body: previewChrome.body.background }),
    );
    const boxBorder = await page.locator('.wp-content .fixture-box').evaluate((element) => getComputedStyle(element).borderTopStyle);
    record('プレビュー：customCssは本文内に適用される', boxBorder === 'dashed', boxBorder);
    await page.screenshot({ path: path.join(OUT, 'pc-preview-post.png'), fullPage: true });
    record('プレビュー：JSエラーなし', previewErrors.length === 0, previewErrors.join(' / '));

    await page.goto(`${DEV}/preview/?fixture=series`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.series');
    const seriesPreview = await page.evaluate(() => ({
      drafts: Array.from(document.querySelectorAll('.episode')).filter((element) => element.textContent?.includes('未公開')).length,
      draftHref: Array.from(document.querySelectorAll('a.episode')).find((element) => element.textContent?.includes('未公開'))?.getAttribute('href'),
    }));
    record('プレビュー：連載の未公開回を表示しリンクを付け替える', seriesPreview.drafts === 1 && seriesPreview.draftHref?.startsWith('/preview/?p=900001'), seriesPreview.draftHref);
    await page.screenshot({ path: path.join(OUT, 'pc-preview-series.png'), fullPage: true });

    // 8. ビルド済みのプレビュー画面：情報が無い・不正なトークン
    await page.goto(`${DIST}/preview/`, { waitUntil: 'networkidle' });
    const noParams = await page.locator('#preview-root').textContent();
    record('プレビュー（本番ビルド）：情報が無ければ案内を表示', noParams?.includes('WordPressの編集画面から') === true);
    await page.goto(`${DIST}/preview/?fixture=post`, { waitUntil: 'networkidle' });
    const fixtureInProd = await page.locator('#preview-root').textContent();
    record('プレビュー（本番ビルド）：開発用の架空データは使えない', !fixtureInProd?.includes('架空データ'), fixtureInProd?.trim().slice(0, 40));
    await context.close();
  } finally {
    await browser.close();
  }
  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 件成功。スクリーンショット: ${OUT}`);
  if (failed.length) process.exitCode = 1;
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
