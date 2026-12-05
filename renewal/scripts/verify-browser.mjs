/**
 * ブラウザーでの受け入れ確認（ローカル用）。PC・タブレット・スマートフォンの3幅で代表ページを開き、
 * 横はみ出し・コンソールエラー・customCssの漏れ・本文scriptの実行回数・プレビュー表示を確認します。
 *
 *   前提：npm run build 済みで `npm run serve:dist`（4322）と `npx astro dev`（4321）が起動中
 *   実行：node scripts/verify-browser.mjs [スクリーンショットの保存先]
 *
 * Playwrightはリポジトリ直下の既存依存（playwright-chromium）を使います。
 * 別の場所にある場合は PLAYWRIGHT_MODULE にパッケージのパスを指定します。
 * 確認先は DIST_URL・DEV_URL で変えられます。お問い合わせの送信は模擬応答に差し替え、実際には送信しません。
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPrivacyPolicyCorrections } from '../src/lib/content/legal.ts';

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
  slider: '/cover-story-ehon-no-charm',
  lightbox: '/new-ehon-no-kutsushita-202506',
  wpEmbed: '/new-ehon-no-kutsushita-202509-1',
  events: '/event',
  eventDetail: '/event/koichirokashima',
  privacy: '/privacy-policy',
  notation: '/notationbased',
  contact: '/contact',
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

/** WordPressの原稿（現行の法務ページと同じ取得元）と、表示した本文のテキスト・リンクを照合するための正規化 */
const fetchWpPage = async (uri) => {
  const response = await fetch('https://cms.oyakonojikanlabo.jp/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'query($uri: ID!){ page(id: $uri, idType: URI){ title content } }', variables: { uri } }),
  });
  return (await response.json()).data.page;
};
const plainText = (html) =>
  html
    .replace(/<div\b[^>]*wp-block-spacer[^>]*><\/div>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, '');

// 3ページの表示（5幅）・原稿との照合・フッターからの移動
const verifySupportPages = async (browser) => {
  const widths = [1280, 1024, 820, 390, 360];
  const paths = [PAGES.privacy, PAGES.notation, PAGES.contact];
  for (const base of [DIST, DEV]) {
    const label = base === DIST ? 'ビルド結果' : '開発サーバー';
    for (const width of widths) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      for (const url of paths) {
        const errors = [];
        page.removeAllListeners('console');
        page.removeAllListeners('pageerror');
        page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
        page.on('pageerror', (error) => errors.push(error.message));
        const response = await page.goto(`${base}${url}`, { waitUntil: 'networkidle' });
        // FAQを開いた状態でも、はみ出し・重なりがないことを確かめます
        await page.evaluate(() => document.querySelectorAll('details').forEach((element) => element.setAttribute('open', '')));
        const layout = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          wide: [...document.querySelectorAll('main *')].filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1 && !element.closest('.visually-hidden')).map((element) => element.tagName + '.' + element.className).slice(0, 3),
          inputs: [...document.querySelectorAll('.field__input')].map((element) => parseFloat(getComputedStyle(element).fontSize)),
        }));
        if (base === DIST) await page.screenshot({ path: path.join(OUT, `support-${width}${url.replace(/\//g, '-')}.png`), fullPage: true });
        record(`${label} ${width}px ${url}：HTTP 200・横はみ出しなし`, response?.status() === 200 && layout.overflow <= 1 && layout.wide.length === 0, `HTTP ${response?.status()} 差${layout.overflow}px ${layout.wide.join(' ')}`);
        record(`${label} ${width}px ${url}：JSエラーなし`, errors.length === 0, errors.slice(0, 2).join(' / '));
        if (url === PAGES.contact) record(`${label} ${width}px：入力欄の文字は16px以上`, layout.inputs.length === 5 && layout.inputs.every((size) => size >= 16), layout.inputs.join(','));
      }
      await ctx.close();
    }
    // フッターから3ページへ移動できる
    const ctx = await browser.newContext({ viewport: VIEWPORTS.sp });
    const page = await ctx.newPage();
    for (const [href, h1] of [
      ['/privacy-policy', 'プライバシーポリシー'],
      ['/notationbased', '特定商取引法に基づく表記'],
      ['/contact', '総合お問い合わせ窓口'],
    ]) {
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      await Promise.all([page.waitForURL(`${base}${href}`), page.locator(`.site-footer a[href="${href}"]`).click()]);
      const title = await page.locator('h1').first().textContent();
      record(`${label}：フッターから ${href} へ移動できる`, title?.includes(h1) === true, title?.trim());
    }
    // 法務文書：現行と同じWordPressの原稿と、本文のテキスト・リンクが一致する
    for (const uri of [PAGES.privacy, PAGES.notation]) {
      const wp = await fetchWpPage(uri);
      // プライバシーポリシーは第9条の担当部署と第2条・第3条の「運転免許証番号」の削除を反映して表示するため、同じ変換をした原稿と照合します
      if (uri === PAGES.privacy) wp.content = applyPrivacyPolicyCorrections(wp.content);
      await page.goto(`${base}${uri}`, { waitUntil: 'networkidle' });
      const shown = await page.evaluate(() => {
        const blocks = [...document.querySelectorAll('.doc > .legal, .doc > .legal-terms')];
        return { text: blocks.map((element) => element.textContent).join(''), links: blocks.flatMap((element) => [...element.querySelectorAll('a')].map((link) => link.getAttribute('href'))), h1: document.querySelector('h1')?.textContent };
      });
      const wpLinks = [...wp.content.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replace(/^https:\/\/oyakonojikanlabo\.jp/, ''));
      record(`${label} ${uri}：見出し・本文が原稿と一致（欠落なし）`, shown.h1 === wp.title && shown.text.replace(/\s+/g, '') === plainText(wp.content), `${plainText(wp.content).length}文字`);
      if (uri === PAGES.privacy) {
        const department = await page.evaluate(() => [...document.querySelectorAll('.doc dt')].find((dt) => dt.textContent.trim() === '担当部署')?.nextElementSibling?.textContent.trim());
        record(`${label} ${uri}：担当部署が承認済みの表記`, department === 'ライブエンタープライズ内 web事業部', department);
        const items = await page.evaluate(() => [...document.querySelectorAll('.doc li')].map((li) => li.textContent.trim()).filter((text) => text.startsWith('弊社は、ユーザーが利用登録をする際に') || text.startsWith('ユーザーの本人確認を行うために')));
        record(`${label} ${uri}：第2条第1項・第3条第3項から「運転免許証番号」を削除`, items.length === 2 && items.every((text) => !text.includes('運転免許証番号') && !text.includes('、、')) && !shown.text.includes('運転免許証番号'), items.join(' / '));
      }
      record(`${label} ${uri}：本文のリンクが原稿と一致`, JSON.stringify(shown.links) === JSON.stringify(wpLinks), shown.links.join(' '));
      for (const href of shown.links.filter((href) => href.startsWith('/'))) {
        const status = (await page.request.get(`${base}${href}`)).status();
        record(`${label} ${uri}：本文のリンク ${href} へ移動できる`, status === 200, `HTTP ${status}`);
      }
    }
    await ctx.close();
  }
};

// お問い合わせフォームの機能。Supabaseへの通信はすべて差し替え、実際には送信しません
const verifyContactForm = async (browser, base) => {
  const label = base === DIST ? 'ビルド結果' : '開発サーバー';
  const ctx = await browser.newContext({ viewport: VIEWPORTS.pc });
  const calls = { upload: [], send: [], other: [] };
  let mode = { upload: 200, send: 200, delay: 0 };
  await ctx.route(/supabase\.co/, async (route) => {
    const request = route.request();
    const url = request.url();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (url.includes('/storage/v1/object/contact-attachments/')) {
      calls.upload.push({ url, headers: request.headers() });
      return route.fulfill({ status: mode.upload, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"Key":"x"}' });
    }
    if (url.endsWith('/functions/v1/send-mail')) {
      calls.send.push({ body: request.postData(), headers: request.headers() });
      if (mode.delay) await new Promise((resolve) => setTimeout(resolve, mode.delay));
      return route.fulfill({ status: mode.send, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: mode.send === 200 ? '{"success":true}' : '{"error":"Internal Server Error"}' });
    }
    calls.other.push(url);
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${base}${PAGES.contact}`, { waitUntil: 'networkidle' });
  const submit = page.locator('.submit-button');
  await page.waitForSelector('.submit-button:not([disabled])');
  const active = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName);

  // 項目・必須・任意・選択肢
  const fields = await page.evaluate(() =>
    [...document.querySelectorAll('.contact-form .field')].map((field) => ({
      label: field.querySelector('.field__label, .consent label')?.textContent.replace(/\s+/g, ''),
      badge: field.querySelector('.field__badge')?.textContent,
    })),
  );
  record(
    `${label} フォーム：項目の順序と必須・任意が現行と同じ`,
    JSON.stringify(fields.map((field) => field.label)) === JSON.stringify(['お名前必須', 'メールアドレス必須', '電話番号必須', 'お問い合わせ種別必須', 'お問い合わせ内容必須', '画像添付任意', 'プライバシーポリシー（新しいタブで開きます）に同意します必須']),
    fields.map((field) => field.label).join(' / '),
  );
  const options = await page.$$eval('#contact-inquiry_type option', (items) => items.map((item) => `${item.value}:${item.textContent}`));
  record(`${label} フォーム：種別の選択肢が現行と同じ`, options.join('|') === ':選択してください|book_art_event:絵本アート系イベントを掲載したい|product:商品のことを聞きたい|product_defect:商品の不良について|wholesale:卸売りについて|pico:PICO豊中について|media:取材、メディア関係のご相談|other:その他ご相談', options.length + '件');

  // キーボードの移動順とフォーカスの表示
  await page.locator('#contact-name').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const nameOutline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  const order = [await active()];
  for (let i = 0; i < 7; i += 1) {
    await page.keyboard.press('Tab');
    order.push(await active());
  }
  record(
    `${label} フォーム：キーボードで上から順に移動でき、フォーカスが見える`,
    order.join(',') === 'contact-name,contact-email,contact-phone,contact-inquiry_type,contact-message,contact-attachments,contact-privacy_policy,A' && nameOutline !== 'none',
    `${order.join(',')} outline=${nameOutline}`,
  );
  await page.keyboard.press('Tab');
  const submitFocused = await active();

  // 空欄のまま送信（キーボード）→ 6項目のエラー。最初の項目へフォーカス。通信しない
  const heightBefore = await page.locator('#contact-name').evaluate((element) => element.getBoundingClientRect().height);
  await page.keyboard.press('Enter');
  const empty = await page.evaluate(() => ({
    errors: [...document.querySelectorAll('.field__error')].map((element) => element.id),
    invalid: document.querySelectorAll('[aria-invalid="true"]').length,
    described: document.querySelector('#contact-name').getAttribute('aria-describedby'),
    focus: document.activeElement?.id,
  }));
  const heightAfter = await page.locator('#contact-name').evaluate((element) => element.getBoundingClientRect().height);
  record(
    `${label} フォーム：空欄の送信で各項目の近くにエラーを表示し、最初の項目へ移る`,
    submitFocused === 'submit-button' && empty.errors.length === 6 && empty.invalid === 6 && empty.described === 'contact-name-error' && empty.focus === 'contact-name' && calls.send.length === 0,
    JSON.stringify(empty),
  );
  record(`${label} フォーム：エラー表示で入力欄の高さが変わらない`, heightBefore === heightAfter, `${heightBefore} → ${heightAfter}`);
  await page.screenshot({ path: path.join(OUT, `contact-errors-${base === DIST ? 'dist' : 'dev'}.png`), fullPage: true });

  // キーボードで入力・選択。不正なメール形式と501文字
  await page.keyboard.type('山田 花子');
  await page.keyboard.press('Tab');
  await page.keyboard.type('abc@');
  await page.keyboard.press('Tab');
  await page.keyboard.type('090-1234-5678');
  await page.keyboard.press('Tab');
  // 標準のセレクトは先頭の文字で選べます（「p」→「PICO豊中について」）。macOSのChromeでは矢印キーで一覧が開くため文字で選びます
  await page.keyboard.press('p');
  const typedSelect = (await page.locator('#contact-inquiry_type').inputValue()) === 'pico';
  if (!typedSelect) await page.locator('#contact-inquiry_type').selectOption('pico');
  await page.locator('#contact-message').focus();
  await page.keyboard.insertText('あ'.repeat(501));
  await page.locator('#contact-privacy_policy').focus();
  await page.keyboard.press('Space');
  await submit.click();
  const invalid = await page.evaluate(() => ({
    email: document.querySelector('#contact-email-error')?.textContent,
    message: document.querySelector('#contact-message-error')?.textContent,
    count: document.querySelectorAll('.field__error').length,
    checked: document.querySelector('#contact-privacy_policy').checked,
  }));
  record(`${label} フォーム：キーボードで種別を選べる（先頭の文字で選択）`, typedSelect, typedSelect ? '' : 'キーで選べず selectOption で代替');
  record(`${label} フォーム：チェックボックスをスペースキーで選べる`, invalid.checked);
  record(
    `${label} フォーム：メール形式と500文字の上限を確かめる`,
    invalid.email === 'メールアドレスの形式が正しくありません。' && invalid.message === 'メッセージは500文字以内で入力してください。' && invalid.count === 2 && calls.send.length === 0,
    JSON.stringify(invalid),
  );
  await page.locator('#contact-email').fill('hanako@example.com');
  const cleared = await page.locator('#contact-email-error').count();
  record(`${label} フォーム：修正した項目のエラーは入力で消える`, cleared === 0);
  await page.locator('#contact-message').fill('商品について質問です。');

  // 画像：上限（枚数・合計サイズ）、プレビューと削除
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const file = (name, buffer = png) => ({ name, mimeType: 'image/png', buffer });
  await page.locator('#contact-attachments').setInputFiles(Array.from({ length: 6 }, (_, i) => file(`p${i}.png`)));
  const tooMany = await page.locator('#contact-attachments-error').textContent().catch(() => null);
  await page.locator('#contact-attachments').setInputFiles([file('big.png', Buffer.alloc(5 * 1024 * 1024 + 1))]);
  const tooBig = await page.locator('#contact-attachments-error').textContent().catch(() => null);
  await page.locator('#contact-attachments').setInputFiles([file('写真1.png'), file('photo2.png')]);
  const added = await page.locator('.previews li').count();
  await page.locator('.previews__remove').nth(1).click();
  const remaining = await page.locator('.previews li').count();
  record(
    `${label} フォーム：画像は5枚・5MBまで。プレビューと削除ができる`,
    tooMany === '最大5枚までアップロードできます' && tooBig === '合計ファイルサイズが5MBを超えています' && added === 2 && remaining === 1,
    `${tooMany} / ${tooBig} / ${added}→${remaining}`,
  );

  // 送信失敗（send-mail が500）→ エラー表示。入力値は残し、もう一度送信できる
  mode = { upload: 200, send: 500, delay: 0 };
  await submit.click();
  await page.waitForSelector('.form-status--error');
  const failed = await page.evaluate(() => ({
    text: document.querySelector('.form-status--error')?.textContent,
    focus: document.activeElement?.className,
    name: document.querySelector('#contact-name').value,
    message: document.querySelector('#contact-message').value,
    previews: document.querySelectorAll('.previews li').length,
    button: [document.querySelector('.submit-button').disabled, document.querySelector('.submit-button').textContent],
  }));
  record(
    `${label} フォーム：通信エラーを表示し、入力値を消さない`,
    failed.text === '送信に失敗しました。時間をおいて再度お試しください。' && failed.focus?.includes('form-status') && failed.name === '山田 花子' && failed.message === '商品について質問です。' && failed.previews === 1 && failed.button[0] === false && failed.button[1] === '送信する',
    JSON.stringify(failed),
  );

  // アップロードの失敗 → send-mail を呼ばずにエラー
  const sendBefore = calls.send.length;
  mode = { upload: 400, send: 200, delay: 0 };
  await submit.click();
  await page.waitForFunction(() => document.querySelector('.submit-button')?.textContent === '送信する' && document.querySelector('.form-status--error'));
  record(`${label} フォーム：画像のアップロードに失敗したら送信しない`, calls.send.length === sendBefore, `send-mail ${calls.send.length - sendBefore}回`);

  // 送信成功（応答を遅らせる）→ 送信中は操作できず、二重送信しない。完了表示と入力のリセット
  calls.upload.length = 0;
  calls.send.length = 0;
  mode = { upload: 200, send: 200, delay: 1200 };
  await submit.click();
  await submit.click({ force: true }).catch(() => undefined);
  await page.keyboard.press('Enter').catch(() => undefined);
  const sending = await page.evaluate(() => [document.querySelector('.submit-button').disabled, document.querySelector('.submit-button').textContent, document.querySelector('form').getAttribute('aria-busy')]);
  await page.screenshot({ path: path.join(OUT, `contact-sending-${base === DIST ? 'dist' : 'dev'}.png`) });
  await page.waitForSelector('.form-status--done');
  const done = await page.evaluate(() => ({
    text: document.querySelector('.form-status--done')?.textContent,
    focus: document.activeElement?.className,
    name: document.querySelector('#contact-name').value,
    inquiry: document.querySelector('#contact-inquiry_type').value,
    previews: document.querySelectorAll('.previews li').length,
  }));
  const body = JSON.parse(calls.send[0]?.body ?? '{}');
  record(`${label} フォーム：送信中は「送信中…」でボタンを無効にする`, sending[0] === true && sending[1] === '送信中…' && sending[2] === 'true', JSON.stringify(sending));
  record(`${label} フォーム：二重送信しない（アップロード1回・send-mail 1回）`, calls.upload.length === 1 && calls.send.length === 1, `upload ${calls.upload.length} / send ${calls.send.length}`);
  record(
    `${label} フォーム：send-mail へ現行と同じ形式で送る（応答は模擬）`,
    JSON.stringify(Object.keys(body)) === JSON.stringify(['requestId', 'name', 'email', 'phone', 'inquiry_type', 'message', 'image_urls']) &&
      body.name === '山田 花子' && body.email === 'hanako@example.com' && body.inquiry_type === 'pico' &&
      body.image_urls.length === 1 && body.image_urls[0].includes(`/storage/v1/object/public/contact-attachments/contact-attachments/`) && body.image_urls[0].includes(body.requestId) &&
      calls.send[0].headers.authorization?.startsWith('Bearer eyJ') && calls.upload[0].headers['x-upsert'] === 'false',
    JSON.stringify({ ...body, message: body.message?.slice(0, 10) }),
  );
  record(
    `${label} フォーム：送信完了を表示し、入力をリセットする`,
    done.text === 'お問い合わせを受け付けました。担当者からの返信をお待ちください。' && done.focus?.includes('form-status') && done.name === '' && done.inquiry === '' && done.previews === 0,
    JSON.stringify(done),
  );
  await page.screenshot({ path: path.join(OUT, `contact-done-${base === DIST ? 'dist' : 'dev'}.png`), fullPage: true });

  // ホバーで送信ボタンの大きさ・位置が変わらない
  const boxBefore = await submit.boundingBox();
  await submit.hover();
  const boxAfter = await submit.boundingBox();
  record(`${label} フォーム：ホバーでボタンの位置・大きさが変わらない`, JSON.stringify(boxBefore) === JSON.stringify(boxAfter));
  record(`${label} フォーム：模擬以外のSupabaseへの通信なし・JSエラーなし`, calls.other.length === 0 && errors.length === 0, [...calls.other, ...errors].join(' / '));
  await ctx.close();
};

const main = async () => {
  await mkdir(OUT, { recursive: true });
  // Playwright用のブラウザーを入れていない環境では PLAYWRIGHT_CHANNEL=chrome でインストール済みのChromeを使えます
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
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
    //     確認サイト用のビルド（npm run build:review）は印・入口・説明を出さず、確認用一覧だけをURLで開けることを確かめます
    for (const base of [DIST, DEV]) {
      const ctx = await browser.newContext({ viewport: VIEWPORTS.pc });
      const page = await ctx.newPage();
      const label = base === DIST ? 'ビルド結果' : '開発サーバー';
      const reviewBuild = base === DIST && (await (await page.request.get(`${base}/review/`)).text()).includes('確認環境（review）');
      if (reviewBuild) {
        await page.goto(`${base}/`, { waitUntil: 'networkidle' });
        const shown = await page.evaluate(() => ({
          marks: document.querySelectorAll('[data-review-status], .review-badge').length,
          entry: !!document.querySelector('.review-entry'),
        }));
        record(`${label}（review）：リンクの印と確認用一覧への入口を出さない`, shown.marks === 0 && !shown.entry, JSON.stringify(shown));
        await page.goto(`${base}/pico`, { waitUntil: 'networkidle' });
        const [response] = await Promise.all([page.waitForResponse((res) => res.url().endsWith('/contact-pico')), page.locator('a[href="/contact-pico"]').first().click()]);
        const note = await page.locator('#review-404-note').count();
        const top = await page.locator('h1').first().textContent();
        record(`${label}（review）：現行Reactのページはトップを表示せず404画面になる`, response.status() === 404 && note === 0 && top?.includes('ページが見つかりません') === true, `${response.status()} ${top?.trim()}`);
      } else {
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      const marks = await page.evaluate(() => {
        const status = (selector) => document.querySelector(selector)?.getAttribute('data-review-status');
        const badge = (selector) => document.querySelector(selector)?.querySelector('.review-badge')?.textContent ?? null;
        return {
          footer: ['/privacy-policy', '/notationbased', '/contact'].map((href) => [status(`.site-footer a[href="${href}"]`), badge(`.site-footer a[href="${href}"]`)]),
          event: [status('#site-nav a[href="/event"]'), badge('#site-nav a[href="/event"]')],
          feature: [status('#site-nav a[href="/features"]'), badge('#site-nav a[href="/features"]')],
          logo: [status('.site-header__brand'), badge('.site-header__brand')],
          brands: [status('.site-footer a[href="/oyako-brands/"]'), badge('.site-footer a[href="/oyako-brands/"]')],
          card: [status('.article-card'), badge('.article-card')],
          external: document.querySelector('a[href^="https://lin.ee"]')?.hasAttribute('data-review-status'),
          entry: !!document.querySelector('.review-entry'),
        };
      });
      record(`${label}：フッターのプライバシーポリシー・特商法・お問い合わせは実装済み（印なし）`, marks.footer.every(([status, badge]) => status === 'implemented' && !badge), JSON.stringify(marks.footer));
      // 「URL未確定」の判定は tests/reviewRoutes.test.ts で確認します（ナビの仮リンクは特集・連載の一覧の実装で解消）
      record(`${label}：特集・連載の一覧へのリンクは実装済み（印なし）`, marks.feature[0] === 'implemented' && !marks.feature[1], JSON.stringify(marks.feature));
      record(`${label}：イベント一覧へのリンクは実装済み（印なし）`, marks.event[0] === 'implemented' && !marks.event[1], JSON.stringify(marks.event));
      // /oyako-brands/ はAstro版を実装済み（本番の配信切り替えは release-plan.md）。確認サイトではAstro版へ移動するため印は付けません
      record(`${label}：親子の時間研究所についてへのリンクは実装済み（印なし）`, marks.brands[0] === 'implemented' && !marks.brands[1], JSON.stringify(marks.brands));
      record(`${label}：実装済みのリンクには印を付けない`, marks.logo[0] === 'implemented' && !marks.logo[1] && marks.card[0] === 'implemented' && !marks.card[1]);
      record(`${label}：外部リンクは対象外・確認用一覧への入口あり`, marks.external === false && marks.entry);
      // 未実装の例：PICOへのお問い合わせ（/pico からのリンク）
      await page.goto(`${base}/pico`, { waitUntil: 'networkidle' });
      const picoContact = page.locator('a[href="/contact-pico"]').first();
      const unimplemented = [await picoContact.getAttribute('data-review-status'), await picoContact.locator('.review-badge').textContent().catch(() => null)];
      record(`${label}：未実装のリンクに「未実装」の印`, unimplemented[0] === 'unimplemented' && unimplemented[1] === '未実装', JSON.stringify(unimplemented));
      await Promise.all([page.waitForURL(/\/contact-pico$/), picoContact.click()]);
      const note = await page.locator('#review-404-note').textContent();
      record(`${label}：未実装のページでは404画面で状態を説明する`, note?.includes('未実装') === true && note.includes('PICOへのお問い合わせ'), note?.trim());
      }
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

    // 00a. プライバシーポリシー・特商法・お問い合わせ：5幅の表示、原稿との照合、フッターからの移動、フォームの機能（通信は模擬）
    await verifySupportPages(browser);
    for (const base of [DIST, DEV]) await verifyContactForm(browser, base);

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

    // 0. ナビ：PCは常時表示。スマートフォンは全画面メニューと、スクロールの向きで出し入れするヘッダー（client/site.ts）
    {
      const sp = await browser.newContext({ viewport: VIEWPORTS.sp, hasTouch: true });
      const page = await sp.newPage();
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const scrollStep = async (from, to, step) => {
        for (let y = from; step > 0 ? y <= to : y >= to; y += step) {
          await page.evaluate((top) => scrollTo(0, top), y);
          await wait(100);
        }
      };
      const state = () =>
        page.evaluate(() => {
          const header = document.querySelector('.site-header');
          return {
            y: Math.round(scrollY),
            top: Math.round(header.getBoundingClientRect().top),
            hidden: header.classList.contains('is-hidden'),
            solid: header.classList.contains('is-solid'),
            open: header.classList.contains('is-menu-open'),
            locked: getComputedStyle(document.documentElement).overflow === 'hidden',
            navVisible: getComputedStyle(document.querySelector('#site-nav')).visibility === 'visible',
            mainInert: document.querySelector('main').inert,
            mainTop: Math.round(document.querySelector('main').getBoundingClientRect().top + scrollY),
            focus: document.activeElement.closest('#site-nav') ? 'nav' : document.activeElement.className,
            expanded: document.querySelector('.site-menu-button').getAttribute('aria-expanded'),
          };
        });
      for (const url of [PAGES.top, PAGES.article]) {
        await page.goto(`${DIST}${url}`, { waitUntil: 'networkidle' });
        const initial = await state();
        const icon = await page.evaluate(() => {
          const svg = document.querySelector('.site-header__search svg');
          const boxes = [...document.querySelectorAll('.site-menu-button, .site-header__search')].map((element) => element.getBoundingClientRect());
          const labels = [...document.querySelectorAll('.site-header__bar .site-header__icon-label')].map((element) => element.checkVisibility() && element.innerText.trim());
          return { magnifier: !!svg?.querySelector('circle') && !!svg?.querySelector('path'), tap: boxes.every((box) => box.width >= 44 && box.height >= 44), labels };
        });
        record(
          `sp ${url}: 最上部でヘッダーを表示し、検索は虫眼鏡・押せる範囲は44px以上・補助ラベルを表示`,
          !initial.hidden && initial.top === 0 && icon.magnifier && icon.tap && icon.labels.join() === 'メニュー,検索',
          JSON.stringify(icon),
        );
        // 下へ24px以上で隠れ、上へは48px以上で出る（40pxの戻りでは出ない）。本文の位置は動かない
        await scrollStep(0, 600, 40);
        const down = await state();
        await scrollStep(590, 560, -10);
        const tiny = await state();
        await scrollStep(550, 540, -10);
        await wait(300);
        const up = await state();
        await scrollStep(500, 0, -100);
        const back = await state();
        record(
          `sp ${url}: 下へ読み進めると隠れ、上へ戻すと出る（本文は動かない）`,
          down.hidden && tiny.hidden && !up.hidden && up.top === 0 && up.solid && !back.hidden && !back.solid && down.mainTop === initial.mainTop && up.mainTop === initial.mainTop,
          JSON.stringify({ down: down.hidden, tiny: tiny.hidden, up: [up.hidden, up.top], back: back.hidden }),
        );
        // 全画面メニュー：開くと背景を固定・inert にし、最初の項目へ。Escapeで閉じてボタンへ戻り、位置もそのまま
        await scrollStep(300, 300, 1);
        await page.evaluate(() => document.querySelector('.site-menu-button').click());
        await wait(350);
        const opened = await state();
        const navBox = await page.locator('#site-nav').boundingBox();
        const links = await page.locator('#site-nav a').evaluateAll((anchors) => anchors.map((anchor) => [anchor.querySelector('.site-nav__label').textContent, anchor.getAttribute('href'), anchor.target]));
        record(
          `sp ${url}: メニューは5項目の下にオンラインショップ（同じタブ）、ボタンの補助ラベルは「閉じる」`,
          JSON.stringify(links) ===
            JSON.stringify([['特集・連載', '/features', ''], ['読み物', '/archive', ''], ['絵本と暮らしの道具', '/#goods', ''], ['イベント', '/event', ''], ['この場所について', '/concept', ''], ['オンラインショップ', 'https://shop.oyakonojikanlabo.jp/', '']]) &&
            (await page.locator('.site-menu-button .site-header__icon-label').innerText()).trim() === '閉じる',
          JSON.stringify(links),
        );
        await page.mouse.wheel(0, 400);
        await wait(200);
        const wheel = await state();
        await page.keyboard.press('Escape');
        await wait(300);
        const closed = await state();
        record(
          `sp ${url}: メニューを全画面で開き、背景の固定・操作の制限・フォーカスを扱う`,
          opened.open && opened.navVisible && opened.locked && opened.mainInert && opened.expanded === 'true' && opened.focus === 'nav' && navBox.y === 0 && navBox.width === VIEWPORTS.sp.width && wheel.y === 300,
          JSON.stringify({ focus: opened.focus, nav: navBox, wheel: wheel.y }),
        );
        record(
          `sp ${url}: Escapeで閉じ、ボタンへフォーカスを戻し、スクロール位置を保つ`,
          !closed.open && !closed.navVisible && !closed.locked && !closed.mainInert && closed.expanded === 'false' && closed.focus.includes('site-menu-button') && closed.y === 300,
          JSON.stringify(closed),
        );
        // 下部の「閉じる」でも同じく閉じ、ボタンへフォーカスを戻す
        await page.evaluate(() => document.querySelector('.site-menu-button').click());
        await wait(350);
        await page.locator('.site-nav__close').click();
        await wait(300);
        const closedBottom = await state();
        record(
          `sp ${url}: 下部の「閉じる」でも閉じ、ボタンへフォーカスを戻し、位置を保つ`,
          !closedBottom.open && !closedBottom.locked && !closedBottom.mainInert && closedBottom.focus.includes('site-menu-button') && closedBottom.y === 300,
          JSON.stringify(closedBottom),
        );
        // 閉じている間はメニューのリンクへTabで移動しない
        const reached = [];
        for (let index = 0; index < 4; index++) {
          await page.keyboard.press('Tab');
          reached.push(await page.evaluate(() => !!document.activeElement.closest('#site-nav')));
        }
        record(`sp ${url}: 閉じたメニューのリンクへTabで移動しない`, reached.every((inNav) => !inNav));
      }
      // 「絵本と暮らしの道具」は、下層ページからもトップからも、トップのGOODS欄へ移動する（ヘッダーに隠れない）
      for (const from of [PAGES.article, PAGES.top]) {
        await page.goto(`${DIST}${from}`, { waitUntil: 'networkidle' });
        await page.locator('.site-menu-button').click();
        await wait(350);
        await page.locator('#site-nav a[href="/#goods"]').click();
        await page.waitForURL(`${DIST}/#goods`);
        await page.waitForLoadState('networkidle');
        // トップ内からは滑らかにスクロールするため、止まるまで待ってから位置を確かめます
        for (let previous = -1, index = 0; index < 25; index++) {
          const y = await page.evaluate(() => scrollY);
          if (y === previous) break;
          previous = y;
          await wait(200);
        }
        const goods = await page.evaluate(() => {
          const section = document.getElementById('goods');
          const header = document.querySelector('.site-header');
          return { top: Math.round(section.getBoundingClientRect().top), headerBottom: header.classList.contains('is-hidden') ? 0 : Math.round(header.getBoundingClientRect().bottom), locked: getComputedStyle(document.documentElement).overflow === 'hidden' };
        });
        record(`sp ${from}: 「絵本と暮らしの道具」でトップのGOODS欄へ移動する`, goods.top >= goods.headerBottom - 1 && goods.top < 200 && !goods.locked, JSON.stringify(goods));
      }
      // メニューから移動した先・戻る・PC幅への変更で、開いたまま・固定のままにならない
      await page.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
      await page.locator('.site-menu-button').click();
      await wait(350);
      await Promise.all([page.waitForURL(`${DIST}${PAGES.events}`), page.locator(`#site-nav a[href="${PAGES.events}"]`).click()]);
      const arrived = await state();
      await page.locator('.site-menu-button').click();
      await wait(350);
      await page.goBack({ waitUntil: 'networkidle' });
      await wait(300);
      const returned = await state();
      record('sp: メニューから移動・開いたまま戻るで、メニューと固定が残らない', !arrived.open && !arrived.locked && !returned.open && !returned.locked && !returned.mainInert, JSON.stringify({ arrived, returned }));
      await page.locator('.site-menu-button').click();
      await wait(300);
      await page.setViewportSize(VIEWPORTS.pc);
      await wait(300);
      const widened = await state();
      record('sp→pc: 開いたままPC幅にすると、メニューと固定が解除される', !widened.open && !widened.locked && !widened.mainInert && (await page.locator('#site-nav a:visible').count()) === 5);
      await sp.close();
      const reduced = await browser.newContext({ viewport: VIEWPORTS.sp, reducedMotion: 'reduce' });
      const reducedPage = await reduced.newPage();
      await reducedPage.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
      const durations = await reducedPage.evaluate(() => ['.site-header', '#site-nav', '.site-menu-button__lines span'].flatMap((selector) => getComputedStyle(document.querySelector(selector)).transitionDuration.split(',').map(parseFloat)));
      record('sp: 動きを減らす設定では、ヘッダー・メニューのアニメーションなし', durations.every((duration) => duration === 0), durations.join(','));
      await reduced.close();
      const pc = await browser.newContext({ viewport: VIEWPORTS.pc });
      const pcPage = await pc.newPage();
      for (const url of [PAGES.top, PAGES.article]) {
        await pcPage.goto(`${DIST}${url}`, { waitUntil: 'networkidle' });
        const count = await pcPage.locator('#site-nav a:visible').count();
        const menuButton = await pcPage.locator('.site-menu-button').isVisible();
        const closeButton = await pcPage.locator('.site-nav__close').isVisible();
        const shop = await pcPage.locator('.site-header__shop').evaluate((link) => [link.checkVisibility(), link.getAttribute('href'), link.target]);
        record(
          `pc ${url}: ナビ（5項目）を常時表示し、オンラインショップは右上（同じタブ）、メニュー・閉じるボタンは出さない`,
          count === 5 && shop.join() === 'true,https://shop.oyakonojikanlabo.jp/,' && !menuButton && !closeButton,
          `${count}項目 ${shop.join()}`,
        );
      }
      await pc.close();
    }

    // 0b. ヘッダーの計測（client/site.ts → GTMの dataLayer）。テスト用の dataLayer を注入し、実際のGA4・ショップへは通信しません
    {
      const SHOP = 'https://shop.oyakonojikanlabo.jp/';
      const UNDEF = '(undefined)';
      const googleRequests = [];
      const newContext = async (options, inject) => {
        const ctx = await browser.newContext(options);
        ctx.on('request', (request) => /googletagmanager|google-analytics|analytics\.google/.test(request.url()) && googleRequests.push(request.url()));
        const shopRequests = [];
        await ctx.route(`${SHOP}**`, (route) => {
          shopRequests.push(route.request().url());
          return route.fulfill({ contentType: 'text/html', body: '<title>shop</title>' });
        });
        const events = [];
        if (inject) {
          // 遷移の直前に送られたものも集めるため、push をNode側へ中継します（undefined は区別できる文字列にします）
          await ctx.exposeBinding('__recordDataLayer', (_, event) => events.push(event));
          await ctx.addInitScript(() => {
            window.dataLayer = [];
            const push = window.dataLayer.push.bind(window.dataLayer);
            window.dataLayer.push = (...items) => {
              for (const item of items) window.__recordDataLayer(Object.fromEntries(Object.entries(item).map(([key, value]) => [key, value === undefined ? '(undefined)' : value])));
              return push(...items);
            };
          });
        }
        return { ctx, events, shopRequests };
      };
      // 1回の操作でちょうど1件。使わないパラメータは undefined で上書きされている（前のイベントの値を持ち越さない）
      const expectOne = (name, events, expected) => {
        const sent = events.splice(0);
        const full = { nav_item: UNDEF, link_url: UNDEF, close_method: UNDEF, ...expected };
        const ok = sent.length === 1 && Object.keys(sent[0]).length === 5 && Object.entries(full).every(([key, value]) => sent[0][key] === value);
        record(name, ok, JSON.stringify(sent));
      };

      const pc = await newContext({ viewport: VIEWPORTS.pc }, true);
      const pcPage = await pc.ctx.newPage();
      for (const [item, selector, url] of [
        ['feature', '#site-nav a[data-nav-item="feature"]', `${DIST}/features`],
        ['goods', '#site-nav a[data-nav-item="goods"]', `${DIST}/#goods`],
        ['online_shop', '.site-header__shop', SHOP],
        ['search', '.site-header__search', `${DIST}/search`],
        ['logo', '.site-header__brand', `${DIST}/`],
      ]) {
        await pcPage.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
        pc.events.length = 0;
        await pcPage.locator(selector).click();
        await pcPage.waitForURL(url === SHOP ? `${SHOP}**` : url);
        expectOne(`計測 pc ${item}：navigation_click（pc_header）を1回`, pc.events, { event: 'navigation_click', nav_item: item, nav_location: 'pc_header', link_url: url });
      }
      await pcPage.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
      pc.events.length = 0;
      await pcPage.locator('#site-nav a[data-nav-item="event"]').focus();
      await pcPage.keyboard.press('Enter');
      await pcPage.waitForURL(`${DIST}${PAGES.events}`);
      expectOne('計測 pc キーボード（Enter）で選んでも1回', pc.events, { event: 'navigation_click', nav_item: 'event', nav_location: 'pc_header', link_url: `${DIST}${PAGES.events}` });
      await pc.ctx.close();

      const sp = await newContext({ viewport: VIEWPORTS.sp, hasTouch: true }, true);
      const page = await sp.ctx.newPage();
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const toggle = async (action) => {
        await action();
        await wait(350);
      };
      const menuButton = () => page.locator('.site-menu-button').click();
      await page.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
      sp.events.length = 0;
      await toggle(menuButton);
      expectOne('計測 sp メニューを開く：menu_open（sp_header）', sp.events, { event: 'menu_open', nav_location: 'sp_header' });
      for (const [method, close] of [
        ['menu_button', menuButton],
        ['close_button', () => page.locator('.site-nav__close').click()],
        ['escape', () => page.keyboard.press('Escape')],
      ]) {
        if (method !== 'menu_button') await toggle(menuButton);
        sp.events.length = 0;
        await toggle(close);
        expectOne(`計測 sp メニューを閉じる：menu_close（${method}）`, sp.events, { event: 'menu_close', nav_location: 'sp_menu', close_method: method });
      }
      // メニュー内のリンクで閉じるときは menu_close を送らない。ショップは保存済みのUTM・line_idを従来どおり付けて移動し、link_url はクエリを除く
      await page.goto(`${DIST}${PAGES.article}?utm_source=line&utm_campaign=verify&line_id=04`, { waitUntil: 'networkidle' });
      await toggle(menuButton);
      sp.events.length = 0;
      await page.locator('#site-nav a[data-nav-item="online_shop"]').click();
      await page.waitForURL(`${SHOP}**`);
      const shopUrl = new URL(sp.shopRequests.at(-1));
      record('計測 sp ショップ：UTM・line_id は従来どおり遷移先に付く', shopUrl.searchParams.get('utm_source') === 'line' && shopUrl.searchParams.get('line_id') === '04', shopUrl.href);
      expectOne('計測 sp ショップ：navigation_click（sp_menu）1回・link_url はクエリなし・menu_close なし', sp.events, { event: 'navigation_click', nav_item: 'online_shop', nav_location: 'sp_menu', link_url: SHOP });
      await page.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
      sp.events.length = 0;
      await page.locator('.site-header__search').click();
      await page.waitForURL(`${DIST}/search`);
      expectOne('計測 sp ヘッダーバーの検索：navigation_click（sp_header）', sp.events, { event: 'navigation_click', nav_item: 'search', nav_location: 'sp_header', link_url: `${DIST}/search` });
      await sp.ctx.close();

      // GTMのない環境（dataLayer なし）でも、メニューと移動はそのまま動く
      const plain = await newContext({ viewport: VIEWPORTS.sp, hasTouch: true }, false);
      const plainPage = await plain.ctx.newPage();
      const errors = [];
      plainPage.on('pageerror', (error) => errors.push(error.message));
      await plainPage.goto(`${DIST}${PAGES.article}`, { waitUntil: 'networkidle' });
      await plainPage.locator('.site-menu-button').click();
      await plainPage.keyboard.press('Escape');
      await plainPage.locator('.site-menu-button').click();
      await plainPage.locator('#site-nav a[data-nav-item="event"]').click();
      await plainPage.waitForURL(`${DIST}${PAGES.events}`);
      record('計測 dataLayer なし：エラーなくメニューの開閉・移動ができる', errors.length === 0, errors.join(' / '));
      await plain.ctx.close();
      record('計測 ローカルのビルドから Google（GTM・GA4）への通信がない', googleRequests.length === 0, googleRequests.slice(0, 3).join(' '));
    }

    // 0c. 修飾キー付きのクリック（新しいタブ・ウィンドウ）は、GOODS欄への独自のスクロールにせずブラウザー標準に任せる
    for (const [vp, viewport] of [['pc', VIEWPORTS.pc], ['sp', VIEWPORTS.sp]]) {
      const ctx = await browser.newContext({ viewport, hasTouch: vp === 'sp' });
      const page = await ctx.newPage();
      for (const [from, modifier] of [[PAGES.article, 'ControlOrMeta'], [PAGES.article, 'Shift'], [PAGES.top, 'ControlOrMeta']]) {
        await page.goto(`${DIST}${from}`, { waitUntil: 'networkidle' });
        if (vp === 'sp') {
          await page.locator('.site-menu-button').click();
          await page.waitForTimeout(350);
        }
        const [opened] = await Promise.all([ctx.waitForEvent('page'), page.locator('#site-nav a[data-nav-item="goods"]').click({ modifiers: [modifier] })]);
        await opened.waitForLoadState();
        await page.waitForTimeout(600);
        const original = await page.evaluate(() => ({ url: location.pathname + location.hash, y: Math.round(scrollY), behavior: document.documentElement.style.scrollBehavior }));
        record(
          `${vp} ${from} から「絵本と暮らしの道具」を ${modifier}＋クリック：新しいタブ・ウィンドウで /#goods を開き、元のページは動かない`,
          opened.url() === `${DIST}/#goods` && original.url === from && original.y === 0 && original.behavior === '',
          JSON.stringify({ opened: opened.url(), original }),
        );
        await opened.close();
      }
      await ctx.close();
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
    // open属性だけでなく、本文が実際に見えることを確認します（ArkheのCSSは .is-opened が無いと本文を高さ0で隠すため）
    const bodyVisible = await accordion.locator('.ark-block-accordion__body').isVisible();
    record('アコーディオンが開閉できる', before !== after && bodyVisible, `${before} → ${after}・本文${bodyVisible ? '表示' : '非表示'}`);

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
    // 隠しリンク（aria-hidden）がTabで止まらず、箱が1つのリンクとしてフォーカス・Enterで移動できる
    for (const uri of [PAGES.accordion, PAGES.slider]) {
      await page.goto(`${DIST}${uri}`, { waitUntil: 'networkidle' });
      const keyboard = await page.evaluate(() => ({
        hiddenFocusable: document.querySelectorAll('.wp-content a[href][aria-hidden="true"]:not([tabindex="-1"])').length,
        boxes: [...document.querySelectorAll('.wp-content [data-arkb-linkbox]:has(> a[aria-hidden="true"])')].filter((box) => box.getAttribute('role') !== 'link' || box.tabIndex !== 0).length,
      }));
      record(`リンクボックス ${uri}：隠しリンクがTabで止まらず、箱にフォーカスできる`, keyboard.hiddenFocusable === 0 && keyboard.boxes === 0, JSON.stringify(keyboard));
    }
    const slide = page.locator('.wp-content .ark-block-slider__body[role="link"]').first();
    await slide.focus();
    const [slidePopup] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')]);
    await slidePopup.waitForURL(/^https:\/\/shop\./).catch(() => {});
    record('スライダー：Enterで商品ページへ移動する', slidePopup.url().startsWith('https://shop.oyakonojikanlabo.jp/products/'), slidePopup.url());
    await slidePopup.close();

    // 6-2. 動かないWordPressの要素を除く：ライトボックスの拡大ボタン・記事埋め込みの非表示iframe（タイトルのリンクは残す）
    const embedRequests = [];
    const onRequest = (request) => {
      if (/\/embed\/(?:[#?]|$)/.test(request.url()) && !/youtube|google/.test(request.url())) embedRequests.push(request.url());
    };
    await page.goto(`${DIST}${PAGES.lightbox}`, { waitUntil: 'networkidle' });
    const lightbox = await page.evaluate(() => ({
      lightboxElements: document.querySelectorAll('.wp-content .lightbox-trigger, .wp-content .wp-lightbox-container').length,
      images: document.querySelectorAll('.wp-content .wp-block-gallery img').length,
    }));
    record('ライトボックス：拡大ボタンを除き、画像は残す', lightbox.lightboxElements === 0 && lightbox.images > 0, JSON.stringify(lightbox));
    page.on('request', onRequest);
    await page.goto(`${DIST}${PAGES.wpEmbed}`, { waitUntil: 'networkidle' });
    page.off('request', onRequest);
    const embed = await page.evaluate(() => ({
      iframes: document.querySelectorAll('.wp-content iframe.wp-embedded-content').length,
      links: document.querySelectorAll('.wp-content blockquote.wp-embedded-content a[href]').length,
    }));
    record('記事埋め込み：iframeを除き、タイトルのリンクは残す（埋め込みURLへの通信なし）', embed.iframes === 0 && embed.links > 0 && embedRequests.length === 0, `iframe${embed.iframes}・リンク${embed.links}・通信${embedRequests.length}`);

    // 7. プレビュー（開発サーバー・架空データ）
    const previewErrors = [];
    page.on('pageerror', (error) => previewErrors.push(error.message));
    // 残すべき外部iframeは属性だけを確かめ、外部へは通信しません
    await page.route(/youtube\.com|google\.com\/maps|example\.com/, (route) => route.abort());
    await page.goto(`${DEV}/preview/?fixture=post`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.article');
    const preview = await page.evaluate(() => ({
      banner: document.getElementById('preview-banner')?.textContent,
      inline: document.querySelector('[data-fixture-inline]')?.textContent,
      dcl: document.querySelector('[data-fixture-dcl]')?.textContent,
      inlineRuns: window.__fixtureInlineRuns,
      dclRuns: window.__fixtureDclRuns,
      xss: window.__fixtureXss ?? [],
      // #preview-root の直下にはAstroが島の読み込み用scriptを置くため、記事の要素の中だけを数えます
      scripts: document.querySelectorAll('#preview-root .article script').length,
      handlers: Array.from(document.querySelectorAll('#preview-root *')).filter((element) => Array.from(element.attributes).some((attribute) => attribute.name.startsWith('on'))).length,
      jsUrls: Array.from(document.querySelectorAll('#preview-root *')).filter((element) => Array.from(element.attributes).some((attribute) => /^\s*j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t:/i.test(attribute.value))).length,
      srcdoc: document.querySelectorAll('#preview-root iframe[srcdoc]').length,
      sameOrigin: document.querySelectorAll('#preview-root [data-fixture-same-origin]').length,
      external: document.querySelector('#preview-root [data-fixture-external]')?.getAttribute('src'),
      maps: document.querySelector('#preview-root [data-fixture-maps]')?.getAttribute('src'),
      blocked: document.querySelectorAll('#preview-root [data-fixture-blocked]').length,
      link: ((a) => a && [a.className, a.dataset.utmPropagation, a.target, a.rel].join('|'))(document.querySelector('#preview-root [data-fixture-target]')),
      animate: document.querySelectorAll('#preview-root animate').length,
      jsonLd: document.querySelectorAll('#preview-root .article script[type="application/ld+json"]').length,
      vectorsText: document.querySelector('#preview-root [data-fixture-jsurl]')?.textContent,
      tocs: document.querySelectorAll('.series-toc').length,
      slotLeft: document.querySelectorAll('[data-ojl-series-navigation]').length,
      seriesLink: document.querySelector('.series-toc__title a')?.getAttribute('href'),
      robots: document.querySelector('meta[name="robots"]')?.getAttribute('content'),
      canonical: document.querySelector('link[rel="canonical"]'),
      referrer: document.querySelector('meta[name="referrer"]')?.getAttribute('content'),
      title: document.title,
    }));
    record('プレビュー：記事を表示し状態を示す', preview.banner?.includes('下書き') === true, preview.banner);
    record('プレビュー：本文のinline scriptを実行しない', preview.inline?.includes('未実行') && preview.inlineRuns === undefined, `runs=${preview.inlineRuns}`);
    record('プレビュー：DOMContentLoadedの処理を実行しない', preview.dcl?.includes('未実行') && preview.dclRuns === undefined, `runs=${preview.dclRuns}`);
    record(
      'プレビュー：script・イベント属性・javascript: ・srcdoc・同一オリジンのiframe・SVGのhrefアニメーションを除く',
      preview.xss.length === 0 && preview.scripts === 0 && preview.handlers === 0 && preview.jsUrls === 0 && preview.srcdoc === 0 && preview.sameOrigin === 0 && preview.animate === 0 && preview.jsonLd === 0,
      JSON.stringify({ xss: preview.xss, scripts: preview.scripts, handlers: preview.handlers, jsUrls: preview.jsUrls, srcdoc: preview.srcdoc, sameOrigin: preview.sameOrigin, animate: preview.animate }),
    );
    record('プレビュー：YouTube・Googleマップのiframeとリンクの文字は残す', preview.external === 'https://www.youtube.com/embed/fixture' && preview.maps?.startsWith('https://www.google.com/maps/embed') === true && preview.vectorsText?.includes('javascript:') === true, `${preview.external} ${preview.maps}`);
    record('プレビュー：許可していない配信元・http・埋め込み以外のパスのiframeを除く', preview.blocked === 0, `blocked=${preview.blocked}`);
    record('プレビュー：class・data属性・target・relを残す', preview.link === 'fixture-link|off|_blank|noopener', preview.link);
    record('プレビュー：連載目次を配置枠に1つ差し込む', preview.tocs === 1 && preview.slotLeft === 0, `toc=${preview.tocs}`);
    record('プレビュー：未公開連載のリンクを表示中の画面へ付け替える', preview.seriesLink?.startsWith('/preview/?p=900000') === true, preview.seriesLink);
    record('プレビュー：noindex・canonicalなし・no-referrer', preview.robots?.includes('noindex') && !preview.canonical && preview.referrer === 'no-referrer');
    record('プレビュー：タイトルの実体参照を復号', preview.title.includes('& 表示確認'), preview.title);
    await page.locator('.copy-hashtag-btn').click();
    await page.locator('[data-fixture-jsurl]').click();
    await page.locator('[data-fixture-onclick]').click();
    await page.waitForTimeout(300);
    const afterClicks = await page.evaluate(() => ({ copy: window.__fixtureCopyClicks, xss: window.__fixtureXss ?? [], url: location.href }));
    record(
      'プレビュー：クリックしても本文のJavaScriptを実行しない（コピーボタン・javascript: ・onclick）',
      afterClicks.copy === undefined && afterClicks.xss.length === 0 && afterClicks.url.includes('/preview/?fixture=post'),
      JSON.stringify(afterClicks),
    );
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

    await page.goto(`${DEV}/preview/?fixture=page`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.article');
    const pagePreview = await page.evaluate(() => ({
      banner: document.getElementById('preview-banner')?.textContent,
      script: document.querySelector('[data-fixture-page-script]')?.textContent,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute('content'),
    }));
    record(
      'プレビュー：固定ページを表示し、本文のJavaScriptは実行しない',
      pagePreview.banner?.includes('固定ページ') && pagePreview.script?.includes('未実行') && pagePreview.robots?.includes('noindex'),
      JSON.stringify(pagePreview),
    );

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
