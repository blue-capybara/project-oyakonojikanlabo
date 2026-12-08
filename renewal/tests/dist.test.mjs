/**
 * ビルド成果物（dist）の検査。npm run build の後に実行します。dist が無ければスキップします。
 * robots.txt の内容から、production のビルドか、それ以外（local・review）かを見分けて検査します。
 * local と review は、確認用一覧（review/index.html）に書かれた環境名で見分けます。
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const skip = !existsSync(path.join(DIST, 'index.html'));
const read = (relative) => readFileSync(path.join(DIST, relative), 'utf8');
const isProduction = !skip && read('robots.txt') !== 'User-agent: *\nDisallow: /\n';
const isReview = !skip && !isProduction && read('review/index.html').includes('確認環境（review）');
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

/** カッコ内のカンマで分割しないよう、カッコの中身を伏せてから分割します。 */
const selectorParts = (selector) => {
  let masked = selector;
  while (/\([^()]*\)/.test(masked)) masked = masked.replace(/\([^()]*\)/g, '<>');
  return masked.split(',');
};

const FIXED_PAGES = ['concept.html', 'about.html', 'pico.html', 'oyako-brands.html', 'privacy-policy.html', 'notationbased.html', 'contact.html'];

test('記事ページの初期HTMLにtitle・canonical・OGP・JSON-LD・本文が含まれる', { skip }, () => {
  // 固定ページ（/concept・/about）も記事と同じ配信ルールで届けるため post-pages に出力します。記事の検査からは除きます
  const files = readdirSync(path.join(DIST, 'post-pages')).filter((file) => !FIXED_PAGES.includes(file));
  assert.ok(files.length > 100);
  for (const file of files) {
    const html = read(`post-pages/${file}`);
    const slug = file.replace(/\.html$/, '');
    const canonical = `https://oyakonojikanlabo.jp/${encodeURIComponent(slug)}`;
    assert.match(html, /<title>[^<]+｜絵本のような暮らし<\/title>/, file);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), `${file}: canonical`);
    assert.ok(html.includes(`<meta property="og:url" content="${canonical}">`), `${file}: og:url`);
    assert.match(html, /<meta property="og:type" content="article">/);
    assert.match(html, /"@type":"BlogPosting"/);
    assert.match(html, /<div class="wp-content">[\s\S]*?<\/div>/);
  }
});

test('PICO・親子の時間研究所についてのページを固定ページとして出力する', { skip }, () => {
  for (const [file, canonical, h1] of [
    ['pico.html', 'https://oyakonojikanlabo.jp/pico', 'PICO'],
    ['oyako-brands.html', 'https://oyakonojikanlabo.jp/oyako-brands/', '親子の時間研究所について'],
  ]) {
    const html = read(`post-pages/${file}`);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), `${file}: canonical`);
    assert.match(html, new RegExp(`<h1[^>]*>${h1}</h1>`), file);
    assert.doesNotMatch(html, /image-slot|prototype\.js|coming-soon|差し替え|仮原稿|Presented by|生まれ変わ/, file);
    assert.ok(read('sitemap.xml').includes(`<loc>${canonical}</loc>`), `${file}: sitemap`);
  }
  // えほんやさんMOEはトップから公式サイトへ案内し、研究所のページには載せません。ママサポーターは残します
  const labo = read('post-pages/oyako-brands.html');
  assert.ok(!labo.includes('id="ehonyasan-moe"') && !labo.includes('href="#ehonyasan-moe"'), 'MOEを載せない');
  assert.ok(labo.includes('id="mama-supporter"'), 'ママサポーターは残す');
  // 別管理の保護対象と同じ名前のディレクトリは成果物に作りません（scripts/deploy-production.mjs が停止するため）
  assert.equal(existsSync(path.join(DIST, 'oyako-brands')), false);
});

test('トップ末尾はPICO→親子の時間研究所→えほんやさんMOEの3項目の案内で、「Presented by」の表記を出さない', { skip }, () => {
  const top = read('index.html');
  assert.match(top, /<h2 id="guides-heading"[^>]*>絵本とつながる場所と活動<\/h2>/);
  const cards = [...top.matchAll(/<a class="guide-card" href="([^"]+)"[\s\S]*?<h3 class="guide-card__title"[^>]*>([^<]+)<\/h3>/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(cards, [
    ['PICO', '/pico'],
    ['親子の時間研究所', '/oyako-brands/'],
    ['えほんやさんMOE', 'https://ehonyasan-moe.oyakonojikanlabo.jp/'],
  ]);
  assert.match(top, /<a href="\/oyako-brands\/">親子の時間研究所について<\/a>/);
  for (const file of ['index.html', 'post-pages/concept.html', 'post-pages/about.html', 'list-pages/event.html']) {
    assert.doesNotMatch(read(file), /Presented by/, file);
  }
});

test('イベント一覧・詳細を現行と同じURLで出力し、原本の仮の要素を含めない', { skip }, () => {
  const list = read('list-pages/event.html');
  assert.ok(list.includes('<link rel="canonical" href="https://oyakonojikanlabo.jp/event">'));
  assert.match(list, /<h1[^>]*>イベント<\/h1>/);
  const files = readdirSync(path.join(DIST, 'event-pages'));
  assert.ok(files.length > 0);
  const sitemap = read('sitemap.xml');
  assert.ok(sitemap.includes('<loc>https://oyakonojikanlabo.jp/event</loc>'));
  for (const file of files) {
    const html = read(`event-pages/${file}`);
    const url = `https://oyakonojikanlabo.jp/event/${encodeURIComponent(file.replace(/\.html$/, ''))}`;
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), `${file}: canonical`);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${file}: sitemap`);
    assert.ok(list.includes(`href="${url.replace('https://oyakonojikanlabo.jp', '')}"`), `${file}: 一覧からのリンク`);
    assert.match(html, /<h1 class="ev-hero__title"[^>]*>[^<]+<\/h1>/, file);
    assert.match(html, /data-event-cta=/, file);
  }
  for (const html of [list, ...files.map((file) => read(`event-pages/${file}`))]) {
    assert.doesNotMatch(html, /image-slot|prototype\.js|coming-soon|このページのフォームから|サンプルです|残りわずか|近日受付/);
  }
});

test('固定ページ（この場所について・運営者情報）に固有のh1・canonicalがあり、記事としては扱わない', { skip }, () => {
  for (const [file, h1] of [
    ['concept.html', 'この場所について'],
    ['about.html', '私たちについて'],
  ]) {
    const html = read(`post-pages/${file}`);
    const canonical = `https://oyakonojikanlabo.jp/${file.replace(/\.html$/, '')}`;
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), `${file}: canonical`);
    assert.match(html, new RegExp(`<h1[^>]*>${h1}</h1>`), file);
    assert.match(html, /<meta property="og:type" content="website">/, file);
    assert.doesNotMatch(html, /image-slot|prototype\.js|coming-soon/, file);
  }
});

test('私たちについて：写真と確定原稿のメッセージを欠落なく載せ、2つ目は閉じた details にし、運営者の一覧とリンクを保つ', { skip }, async () => {
  const { ABOUT_MESSAGE, ABOUT_STORY, ABOUT_STORY_HEADINGS } = await import('../src/data/aboutMessages.ts');
  const html = read('post-pages/about.html');
  const text = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  assert.match(html, /<title>私たちについて｜絵本のような暮らし<\/title>/);
  assert.match(html, /<meta property="og:title" content="私たちについて">/);
  const lead = '「絵本のような暮らし」に込めた想いと、運営者についてご紹介します。';
  assert.ok(html.includes(`<meta name="description" content="${lead}">`), 'description');
  assert.ok(html.includes(`<meta property="og:description" content="${lead}">`), 'og:description');
  assert.ok(html.includes('<link rel="canonical" href="https://oyakonojikanlabo.jp/about">'));
  assert.match(html, /<span aria-current="page">私たちについて<\/span>/);
  const [, intro, section, details, after] = html.match(/(<p class="operator__lead"[\s\S]*?)(<section class="operator-message"[\s\S]*?<\/section>)\s*(<details class="operator-story"[\s\S]*?<\/details>)([\s\S]*)/);
  assert.ok(intro.includes(lead), 'lead');
  assert.match(intro, /<img[^>]*class="operator__photo"[^>]*>/);
  assert.match(intro.match(/<img[^>]*>/)[0], /alt="[^"]+"[\s\S]*width="\d+"[\s\S]*height="\d+"|width="\d+"[\s\S]*height="\d+"[\s\S]*alt="[^"]+"/);
  assert.match(section, new RegExp(`<h2[^>]*>${ABOUT_MESSAGE.title}</h2>`));
  assert.equal(text(section), text(ABOUT_MESSAGE.title + ABOUT_MESSAGE.body));
  assert.match(details, /^<details class="operator-story"[^>]*>/);
  assert.doesNotMatch(details.match(/^<details[^>]*>/)[0], /\bopen\b/);
  const [, summary, body] = details.match(/<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*)<\/details>/);
  assert.match(summary, /<h2[^>]*>「親子の時間研究所」から「絵本のような暮らし」へ。<\/h2>/);
  assert.match(summary, /<span class="operator-story__icon"[^>]*aria-hidden="true"[^>]*><\/span>/);
  assert.match(summary, /<span class="operator-story__label operator-story__label--closed">続きを読む<\/span>/);
  assert.match(summary, /<span class="operator-story__label operator-story__label--open">閉じる<\/span>/);
  assert.doesNotMatch(summary, /<(a|button)\b/);
  assert.equal(text(summary), text(ABOUT_STORY.title + '続きを読む閉じる'));
  // 小見出し（h3）は本文データと別。指定の段落の直前にあり、小見出しを除いた本文は確定原稿と一致する
  const headings = [...body.matchAll(/<h3[^>]*>([^<]+)<\/h3>\s*<p>([^<]+)/g)].map((m) => ({ title: m[1], before: m[2] }));
  assert.deepEqual(headings, ABOUT_STORY_HEADINGS.map(({ title, before }) => ({ title, before })));
  assert.equal(text(body.replace(/<h3[\s\S]*?<\/h3>/g, '')), text(ABOUT_STORY.body));
  assert.match(after, /<h2[^>]*>運営者情報<\/h2>\s*<dl class="operator__list">/);
  const list = [...after.matchAll(/<dt[^>]*>([^<]+)<\/dt>/g)].map((m) => m[1]);
  assert.deepEqual(list, ['サイト名', '運営会社', '会社案内', 'お問い合わせ']);
  assert.match(after, /<dd[^>]*>株式会社ライブエンタープライズ<\/dd>/);
  assert.match(after, /href="https:\/\/liveenterprise\.jp\/company-profile"/);
  assert.match(after, /href="\/contact"/);
  assert.match(after, /<a href="\/concept"[^>]*>ブランドコンセプトページへ<\/a>/);
  assert.match(after, /href="\/oyako-brands\/"/);
});

test('プライバシーポリシー・特商法・お問い合わせを現行と同じURLの固定ページとして出力する', { skip }, () => {
  const sitemap = read('sitemap.xml');
  for (const [file, h1] of [
    ['privacy-policy.html', 'プライバシーポリシー（個人情報保護方針）'],
    ['notationbased.html', '特定商取引法に基づく表記'],
    ['contact.html', '総合お問い合わせ窓口'],
  ]) {
    const html = read(`post-pages/${file}`);
    const canonical = `https://oyakonojikanlabo.jp/${file.replace(/\.html$/, '')}`;
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), `${file}: canonical`);
    assert.ok(html.includes(`<meta property="og:url" content="${canonical}">`), `${file}: og:url`);
    assert.match(html, new RegExp(`<title>${h1.replace(/[()（）]/g, '.')}｜絵本のような暮らし</title>`), file);
    assert.match(html, /<meta property="og:type" content="website">/, file);
    assert.match(html, /<meta name="description" content="[^"]{20,}">/, file);
    assert.match(html, new RegExp(`<h1[^>]*>${h1.replace(/[()（）]/g, '.')}</h1>`), file);
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`), `${file}: sitemap`);
  }
  // 法務文書はWordPressの原稿をそのまま表示し、特商法は見出しごとの項目一覧にします（余白ブロックは除く）
  const privacy = read('post-pages/privacy-policy.html');
  assert.ok(privacy.includes('第９条（お問い合わせ窓口）') && privacy.includes('href="/contact/"'));
  // 承認済みの差分：第9条の担当部署を置き換える（lib/content/legal.ts の applyPrivacyPolicyCorrections）
  assert.match(privacy, /<dt>担当部署<\/dt>\s*<dd>ライブエンタープライズ内 web事業部<\/dd>/);
  assert.doesNotMatch(privacy, /<dd>親子の時間研究所<\/dd>/);
  // 承認済みの差分：第2条第1項・第3条第3項の例示から「運転免許証番号」を削除（2026-11-30）
  assert.ok(!privacy.includes('運転免許証番号'), '運転免許証番号');
  assert.ok(privacy.includes('メールアドレス、銀行口座番号、クレジットカード番号などの個人情報をお尋ねすることがあります。'), '第2条第1項');
  assert.ok(privacy.includes('電話番号、銀行口座番号、クレジットカード番号、配達証明付き郵便の到達結果などの情報を利用する目的'), '第3条第3項');
  const notation = read('post-pages/notationbased.html');
  assert.match(notation, /<dl class="legal-terms"[^>]*>[\s\S]*<dt[^>]*>販売価格について<\/dt>/);
  assert.ok(!notation.includes('wp-block-spacer') && notation.includes('href="/contact"'));
});

test('お問い合わせページの文言・項目は現行と同じで、送信前の初期HTMLでは送信ボタンが無効', { skip }, () => {
  const html = read('post-pages/contact.html');
  const current = readFileSync(path.resolve(DIST, '../../src/components/ContactForm/ContactForm.tsx'), 'utf8');
  const page = readFileSync(path.resolve(DIST, '../../src/pages/ContactPage.tsx'), 'utf8');
  // 承認済みの差分：サイト・オンラインショップの呼び名を「絵本のような暮らし」に変更（2026-11-27）。現行React版は変えていません
  const renamed = [
    ['オンラインショップ「親子の時間研究所」', 'オンラインショップ「絵本のような暮らし」'],
    ['ご相談ください。親子の時間研究所では、', 'ご相談ください。「絵本のような暮らし」では、'],
  ];
  const texts = [...current.matchAll(/(?:question|answer):\s*'([^']+)'/g)].map((match) =>
    renamed.reduce((text, [before, after]) => text.replace(before, after), match[1]),
  );
  for (const [before, after] of renamed) assert.ok(!html.includes(before) && html.includes(after), after);
  assert.equal(texts.length, 12);
  texts.push(page.match(/<p className="text-gray-600[^>]*>\s*([^<]+?)\s*<\/p>/)[1]);
  for (const text of texts) assert.ok(html.includes(text), text.slice(0, 20));
  const names = [...html.matchAll(/<(?:input|select|textarea)[^>]* name="([a-z_]+)"/g)].map((match) => match[1]);
  assert.deepEqual(names, ['name', 'email', 'phone', 'inquiry_type', 'message', 'privacy_policy']);
  assert.match(html, /<button type="submit" class="submit-button" disabled="">送信する<\/button>/);
  assert.match(html, /<a href="\/privacy-policy" target="_blank" rel="noopener">/);
});

test('特集・連載の一覧（/features）を配信用の配置に出力し、各ページ自身をcanonicalにする', { skip }, () => {
  const html = read('list-pages/features.html');
  assert.ok(html.includes('<link rel="canonical" href="https://oyakonojikanlabo.jp/features">'));
  assert.match(html, /<h1 class="listing__title">特集・連載<\/h1>/);
  assert.ok(!existsSync(path.join(DIST, 'list-pages/features/page/1.html')), '1ページ目は /features のみ');
  for (const file of existsSync(path.join(DIST, 'list-pages/features/page')) ? readdirSync(path.join(DIST, 'list-pages/features/page')) : []) {
    const page = file.replace(/\.html$/, '');
    assert.ok(read(`list-pages/features/page/${file}`).includes(`href="https://oyakonojikanlabo.jp/features/page/${page}"`), file);
  }
});

test('連載ページにCreativeWorkSeriesと各回のリンクが含まれる', { skip }, () => {
  const html = read('series-pages/toyotakazuhiko.html');
  assert.ok(html.includes('<link rel="canonical" href="https://oyakonojikanlabo.jp/series/toyotakazuhiko">'));
  assert.match(html, /"@type":"CreativeWorkSeries"/);
  assert.ok(html.includes('href="/series-toyota-kazuhiko-1"'));
});

// WPGraphQLの sizes（medium基準の「300px」）を出すと、全幅のヒーローに300w画像が選ばれて粗くなりました。
// 768px未満は1024w以下の候補だけを使い、スマートフォンの高DPRで1536w以上を取りにいかないようにしています。
test('記事のヒーロー画像は sizes="100vw" で、768px未満の候補は1024w以下に絞る', { skip }, () => {
  const files = readdirSync(path.join(DIST, 'post-pages')).filter((file) => !FIXED_PAGES.includes(file));
  const widths = (srcset) => srcset.split(/,\s+/).map((c) => Number(/\s(\d+)w$/.exec(c)?.[1]));
  const attr = (tag, name) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
  let checked = 0;
  let narrowed = 0;
  for (const file of files) {
    const hero = read(`post-pages/${file}`).match(/<figure class="article__hero">(.*?)<\/figure>/s)?.[1];
    if (!hero) continue;
    const img = hero.match(/<img [^>]*>/)[0];
    for (const name of ['alt', 'fetchPriority="high"', 'decoding="async"']) assert.ok(img.includes(` ${name}`), `${file}: ${name}`);
    if (!img.includes('srcSet=')) {
      assert.ok(!hero.includes('<picture>'), file);
      continue;
    }
    checked += 1;
    assert.equal(attr(img, 'sizes'), '100vw', file);
    if (!hero.includes('<picture>')) {
      // 絞らないのは、全候補が1024w以下か、768〜1024wの候補がないときだけ
      const all = widths(attr(img, 'srcSet'));
      assert.ok(all.every((w) => w <= 1024) || !all.some((w) => w >= 768 && w <= 1024), file);
      continue;
    }
    narrowed += 1;
    assert.match(hero, /^<picture><source media="\(min-width: 768px\)" srcSet="[^"]+" sizes="100vw"\/><img /, file);
    const full = attr(hero.match(/<source [^>]*>/)[0], 'srcSet');
    const small = attr(img, 'srcSet');
    assert.ok(widths(full).some((w) => w > 1024), `${file}: 768px以上は全候補`);
    assert.ok(widths(small).every((w) => w <= 1024) && widths(small).some((w) => w >= 768), file);
    assert.ok(small.split(', ').every((c) => full.split(', ').includes(c)), `${file}: 768px未満の候補は全候補の一部`);
    assert.ok(attr(img, 'width') && attr(img, 'height'), file);
  }
  assert.ok(checked > 100, `srcset付きのヒーロー画像が少なすぎる: ${checked}`);
  assert.ok(narrowed > 100, `768px未満の候補を絞ったヒーロー画像が少なすぎる: ${narrowed}`);
});

test('連載画像の sizes は900pxからの2列表示と、4:5枠への cover 表示の拡大を反映する', { skip }, () => {
  const files = readdirSync(path.join(DIST, 'series-pages'));
  assert.ok(files.length > 0);
  for (const file of files) {
    const img = read(`series-pages/${file}`).match(/<figure class="series__visual"><img [^>]*>/)?.[0];
    if (!img?.includes('srcSet=')) continue;
    assert.match(img, / sizes="\(min-width: 1216px\) \d+px, \(min-width: 900px\) calc\(\(100vw - 140px\) \* [\d.]+\), 100vw"/, file);
  }
  // 16:9（1200×675）の画像は、枠幅524px × 1.25 × 16/9 ≒ 1165px で描画されます
  assert.ok(
    read('series-pages/toyotakazuhiko.html').includes(
      'sizes="(min-width: 1216px) 1165px, (min-width: 900px) calc((100vw - 140px) * 1.111), 100vw"',
    ),
  );
});

test('連載記事に連載目次が1つだけ差し込まれている', { skip }, () => {
  for (const slug of ['series-toyota-kazuhiko-1', 'series-toyota-kazuhiko-2']) {
    const html = read(`post-pages/${slug}.html`);
    assert.equal(html.match(/class="series-toc"/g)?.length, 1, slug);
    assert.ok(!html.includes('data-ojl-series-navigation'), `${slug}: 配置枠が残っている`);
    assert.ok(html.includes('href="/series/toyotakazuhiko"'), slug);
  }
});

test('canonical・サイトマップ・リンクに内部配信用ディレクトリが含まれない', { skip }, () => {
  for (const file of walk(DIST).filter((file) => /\.(html|xml|txt)$/.test(file))) {
    const text = readFileSync(file, 'utf8');
    assert.ok(!/(href|content|<loc>)="?[^"<]*\/(post-pages|series-pages)\//.test(text), file);
  }
  const sitemap = read('sitemap.xml');
  assert.ok(sitemap.includes('<loc>https://oyakonojikanlabo.jp/</loc>'));
  assert.ok(sitemap.includes('<loc>https://oyakonojikanlabo.jp/series/toyotakazuhiko</loc>'));
  assert.ok(!sitemap.includes('/preview'));
  // OGPの画像は、canonical と同じく公開予定URLの絶対URLにします
  for (const file of walk(DIST).filter((file) => file.endsWith('.html'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(/<meta property="og:image" content="([^"]+)">/g)) {
      assert.match(match[1], /^https:\/\//, file);
    }
  }
});

test('production以外のビルドは全ページnoindex・robots.txt全拒否・計測なし', { skip: skip || isProduction }, () => {
  for (const file of walk(DIST).filter((file) => file.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8');
    assert.ok(html.includes('<meta name="robots" content="noindex, nofollow">'), file);
    assert.ok(!html.includes('googletagmanager.com'), file);
  }
  assert.equal(read('robots.txt'), 'User-agent: *\nDisallow: /\n');
});

test('production以外のビルドには、URLを直接開いて使う確認用一覧がある', { skip: skip || isProduction }, () => {
  const review = read('review/index.html');
  assert.ok(review.includes('確認用一覧'));
  assert.ok(!read('sitemap.xml').includes('/review'));
});

test('ローカルのビルドには、リンクの状態を示す印と確認用一覧への入口がある', { skip: skip || isProduction || isReview }, () => {
  for (const file of ['index.html', 'post-pages/pandorobou-202611.html', '404.html']) {
    const html = read(file);
    assert.ok(html.includes('id="review-implemented"'), file);
    assert.ok(html.includes('class="review-entry"'), file);
  }
  assert.ok(read('404.html').includes('id="review-404-note"'));
});

test('確認サイト（review）のビルドは、リンクの印・確認用一覧への入口・404の説明を出さない', { skip: !isReview }, () => {
  for (const file of walk(DIST).filter((file) => file.endsWith('.html') && !file.includes(`${path.sep}review${path.sep}`))) {
    const html = readFileSync(file, 'utf8');
    for (const marker of ['review-implemented', 'review-entry', 'review-404-note']) assert.ok(!html.includes(marker), `${file}: ${marker}`);
    const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((match) => readFileSync(path.join(DIST, match[1]), 'utf8'));
    for (const script of scripts) assert.ok(!script.includes('review-badge'), `${file}: 確認用のJS`);
  }
});

test('productionのビルドには確認用の表示・一覧が一切含まれない', { skip: skip || !isProduction }, () => {
  assert.ok(!existsSync(path.join(DIST, 'review')));
  for (const file of walk(DIST).filter((file) => file.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8');
    for (const marker of ['review-implemented', 'review-entry', 'review-404-note', '確認用', 'class="provisional"', '仮データ']) {
      assert.ok(!html.includes(marker), `${file}: ${marker}`);
    }
    const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((match) => readFileSync(path.join(DIST, match[1]), 'utf8'));
    for (const script of scripts) assert.ok(!script.includes('review-badge'), `${file}: 確認用のJS`);
  }
  const top = read('index.html');
  assert.ok(!top.includes('noindex'));
  assert.ok(top.includes('googletagmanager.com'));
  assert.ok(read('robots.txt').includes('Sitemap: https://oyakonojikanlabo.jp/sitemap.xml'));
});

test('プレビュー画面は空の器で、未公開情報・トークン・開発用データ・共通の認証情報を含まない', { skip }, () => {
  const html = read('preview/index.html');
  assert.ok(!html.includes('rel="canonical"'));
  assert.ok(html.includes('<meta name="referrer" content="no-referrer">'));
  assert.ok(!html.includes('wp-content"'));
  for (const file of walk(DIST)) {
    if (!/\.(html|js|json|xml|txt|css)$/.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    assert.ok(!text.includes('架空データ'), `${file}: fixture`);
    assert.ok(!text.includes('fixture-token'), `${file}: fixture token`);
    assert.ok(!/#token=[A-Za-z0-9+/=%.]{8,}/.test(text), `${file}: token`);
    // Authorization を送るのはお問い合わせの送信（Supabaseの公開用anonキー）だけです。それ以外の認証情報は含めません
    if (/Authorization['"]?\s*:/.test(text)) assert.match(path.basename(file), /^ContactForm\.[\w-]+\.js$/, `${file}: Authorization header`);
    for (const [, payload] of text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) {
      assert.equal(JSON.parse(Buffer.from(payload, 'base64url').toString()).role, 'anon', `${file}: anon以外のキー`);
    }
    assert.ok(!text.includes('VITE_WP_PREVIEW'), `${file}: old preview env`);
  }
});

test('customCssは本文の範囲（.wp-content）に限定されて出力される', { skip }, () => {
  const html = read('post-pages/2512-2601-blanket-sale.html');
  const style = html.match(/<style data-custom-css>([\s\S]*?)<\/style>/)?.[1];
  assert.ok(style, 'customCss is missing');
  assert.ok(style.startsWith('@layer wp-custom{'));
  const selectors = style.slice('@layer wp-custom{'.length).match(/(^|\}|\n)[^@{}]+\{/g) ?? [];
  assert.ok(selectors.length > 10);
  for (const raw of selectors) {
    for (const part of selectorParts(raw.replace(/^[}\n]/, '').replace(/\{$/, ''))) {
      if (/^\s*(from|to|\d+(\.\d+)?%)\s*$/.test(part)) continue;
      assert.ok(part.trim().startsWith('.wp-content'), part);
    }
  }
});

test('本文中のJSON-LDと実行用scriptは静的HTMLにそのまま残る（重複させない）', { skip }, () => {
  const faq = read('post-pages/rainy-afternoon-picture-books.html');
  assert.match(faq, /<script type="application\/ld\+json">\{"@context":"https:\/\/schema.org","@type":"FAQPage"/);
  const copy = read('post-pages/play-with-ehon-no-tsumiki-campaign.html');
  assert.equal(copy.match(/document\.addEventListener\('DOMContentLoaded'/g)?.length, 1);
});
