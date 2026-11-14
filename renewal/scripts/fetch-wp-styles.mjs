/**
 * 記事本文が使うWordPressのブロックCSSを取得し、.wp-content の中だけに効くよう変換して
 * src/styles/generated/wp-content.css に書き出します（Git管理外）。
 *
 * 旧実装はShadow DOMの中で約70本のCSSを読み込んでいました。そのうち旧テーマ全体用のCSS
 * （html・body・ヘッダー等を指定するもの）と、本文で使われていないプラグインのCSSは対象外です。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scopeCss } from '../src/lib/content/scopeCss.ts';

const CMS = 'https://cms.oyakonojikanlabo.jp';
const ARKHE_BLOCKS = [
  'accordion', 'blog-card', 'box-links', 'button', 'columns', 'container', 'faq', 'dl', 'icon',
  'notice', 'section', 'section-heading', 'step', 'tab', 'timeline', 'toc', 'slider',
];
export const WP_STYLESHEETS = [
  `${CMS}/wp-includes/css/dist/block-library/style.min.css`,
  `${CMS}/wp-content/plugins/arkhe-blocks-pro/dist/css/front.css`,
  ...ARKHE_BLOCKS.map((block) => `${CMS}/wp-content/plugins/arkhe-blocks-pro/dist/gutenberg/blocks/${block}/index.css`),
  `${CMS}/wp-content/plugins/shopify-products/css/shopify-products.css`,
  `${CMS}/wp-content/plugins/yyi-rinker/css/style.css`,
];

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/styles/generated/wp-content.css');

const fetchCss = async (url, attempt = 1) => {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const type = response.headers.get('content-type') ?? '';
    if (!type.includes('text/css')) throw new Error(`unexpected content-type: ${type}`);
    return await response.text();
  } catch (error) {
    if (attempt >= 3) throw new Error(`${url}: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 750));
    return fetchCss(url, attempt + 1);
  }
};

/** CSS内の相対URL（画像・フォント）は元のCMS上の位置を指すよう絶対URLにします。 */
export const absolutizeUrls = (css, baseUrl) =>
  css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, quote, value) => {
    if (/^(data:|https?:|#)/i.test(value)) return match;
    return `url(${quote}${new URL(value, baseUrl).toString()}${quote})`;
  });

async function main() {
  const parts = await Promise.all(
    WP_STYLESHEETS.map(async (url) => `/* ${url} */\n${scopeCss(absolutizeUrls(await fetchCss(url), url), '.wp-content')}`),
  );
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, `/* 自動生成。編集しないでください（scripts/fetch-wp-styles.mjs） */\n@layer wp{\n${parts.join('\n')}\n}\n`);
  console.log(`wp-styles: ${WP_STYLESHEETS.length} files -> ${path.relative(process.cwd(), OUT)}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    console.error('wp-styles: failed', error);
    process.exitCode = 1;
  });
}
