/**
 * 本番の公開成果物（renewal の assemble:prod が作る dist/release）を、配置の前に検査します。
 *
 * 次の検査は、ここでは繰り返しません。
 *   - .htaccess の生成・URLライフサイクルの有無・Astro版のURLとの衝突、Reactの入口とそのアセット、
 *     404・410・sitemap・robots の有無、別管理ディレクトリが含まれないこと：renewal/scripts/assemble-production.mjs
 *   - 記事・連載・一覧のSEO情報、noindex・GTM、プレビューの器：renewal/tests/dist.test.mjs（Astro版のビルド直後）
 *   - 管理ディレクトリの構成：scripts/deploy-production.mjs（配置の開始時）
 *
 * ここで見るのは、成果物全体として次の2点です。
 *   1. 本番の .htaccess に、別管理の除外・API例外・エラー画面・トップへのフォールバックがないことが保たれている
 *   2. サイトマップの全URLが配信ファイルに届き、全HTMLが参照する /_astro/・/assets/ のファイルが成果物にある
 */
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { resolvePublicPath } from '../renewal/scripts/serve-dist.mjs';

const outDir = path.resolve(process.cwd(), process.env.BUILD_OUT_DIR ?? 'dist/release');

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const listFiles = async (dir, base = dir) => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
    }),
  );
  return nested.flat();
};

const validateHtaccess = async () => {
  const htaccess = await readFile(path.join(outDir, '.htaccess'), 'utf8');
  const lifecycle = htaccess.indexOf('# BEGIN OJL URL LIFECYCLE');
  for (const directory of ['lp', 'oyako-brands']) {
    const exclusion = htaccess.indexOf(`RewriteRule ^${directory}(?:/|$) - [L]`);
    assert(
      exclusion >= 0 && exclusion < lifecycle,
      `.htaccessのURLライフサイクルより前に/${directory}/除外がありません`,
    );
  }
  assert(
    htaccess.includes('SetEnvIf Request_URI "^/wp-json/ojl/v1/htaccess-rules/?$" AllowRestApi'),
    '.htaccessにXServer向けURLライフサイクルAPI例外がありません',
  );
  assert(/^ErrorDocument 404 \/404\.html$/m.test(htaccess), '.htaccessの404画面の指定がありません');
  assert(/^ErrorDocument 410 \/410\.html$/m.test(htaccess), '.htaccessの410画面の指定がありません');
  assert(
    !/\sindex\.html \[/.test(htaccess),
    '.htaccessにトップ（index.html）へのフォールバックがあります',
  );
};

const validateSitemap = async () => {
  const sitemap = await readFile(path.join(outDir, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]));
  assert(urls.length > 100, `サイトマップのURLが少なすぎます（${urls.length}件）`);
  const missing = urls.filter((url) => {
    const file =
      url.origin === 'https://oyakonojikanlabo.jp' ? resolvePublicPath(url.pathname) : null;
    return !file || !existsSync(path.join(outDir, file));
  });
  assert(
    missing.length === 0,
    `サイトマップのURLに配信ファイルがありません: ${missing.slice(0, 5).join(', ')}`,
  );
  console.log(`validate: サイトマップの${urls.length}件が配信ファイルに届くことを確認しました`);
};

const validateAssetReferences = async () => {
  const htmlFiles = (await listFiles(outDir)).filter((file) => file.endsWith('.html'));
  const missing = new Set();
  let count = 0;
  for (const file of htmlFiles) {
    const html = await readFile(path.join(outDir, file), 'utf8');
    for (const [, reference] of html.matchAll(/(?:src|href)="\/((?:_astro|assets)\/[^"?#]+)"/g)) {
      count += 1;
      if (!existsSync(path.join(outDir, reference))) missing.add(`${file} → /${reference}`);
    }
  }
  assert(count > 0, 'HTMLに /_astro/・/assets/ の参照がありません');
  assert(
    missing.size === 0,
    `参照先のアセットがありません: ${[...missing].slice(0, 5).join(', ')}`,
  );
  console.log(`validate: ${htmlFiles.length}件のHTMLのアセット参照を確認しました`);
};

async function main() {
  await validateHtaccess();
  await validateSitemap();
  await validateAssetReferences();
  console.log(`validate: 本番成果物の確認が完了しました (${outDir})`);
}

main().catch((error) => {
  console.error('validate: failed', error.message);
  process.exitCode = 1;
});
