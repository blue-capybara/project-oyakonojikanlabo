/**
 * 本番の公開成果物（dist/release）を配信しているサーバーへ、代表のURLを送って応答を確かめます（GETのみ）。
 *   node renewal/scripts/smoke-release.mjs <ベースURL>
 * 使う場面
 *   - 配置の前：CIのローカルApacheで dist/release を配信し、実際のURLライフサイクル（301・410）を含む .htaccess が動くこと
 *   - 配置の後：本番（https://oyakonojikanlabo.jp）で、同じ成果物が公開されていること
 * 確かめるURLは、成果物のファイルと .htaccess のURLライフサイクルのブロックから選びます（RELEASE_DIR、既定 dist/release）。
 * Basic認証のある確認サイトでは、SMOKE_BASIC_AUTH に「ユーザー:パスワード」を渡します（値はログに出しません）。
 * 転送先へは移動しません（redirect: manual）。301の Location は、要求したホストからの相対で比べます。
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const unescapePattern = (value) => value.replace(/\\(.)/g, '$1');
const isAscii = (value) => /^[\x20-\x7e]+$/.test(value);

/** URLライフサイクルのブロックから、確かめる301・410を1件ずつ選びます（CMSの出力を assemble で変換した後の形）。 */
export const pickLifecycleChecks = (lifecycle) => {
  const checks = [];
  const lines = lifecycle.split('\n').map((line) => line.trim());
  const add = (kind, check) => {
    if (!checks.some((existing) => existing.kind === kind)) checks.push({ kind, ...check });
  };
  for (const [index, line] of lines.entries()) {
    const converted = /^RewriteRule \^([a-z0-9/_\\.-]+)\(\/\.\*\)\?\$ (\S+)\$1 \[R=301,L,NE\]$/i.exec(line);
    if (converted) add('301（Redirect 301 の変換）', { path: `/${unescapePattern(converted[1])}`, status: 301, location: unescapePattern(converted[2]) });
    const condition = /^RewriteCond %\{REQUEST_URI\} \^(\/.+?)\/\?\$$/.exec(line);
    const next = lines[index + 1] ?? '';
    if (condition) {
      const requestPath = unescapePattern(condition[1]);
      const kind = isAscii(requestPath) ? '' : '・日本語';
      const redirect = /^RewriteRule \^ (\S+) \[R=301,L,NE\]$/.exec(next);
      if (redirect) add(`301（完全一致${kind}）`, { path: requestPath, status: 301, location: unescapePattern(redirect[1]) });
      if (/^RewriteRule \^ - \[G,L\]$/.test(next)) add(`410（完全一致${kind}）`, { path: requestPath, status: 410 });
    }
    const gone = /^RewriteRule \^\(\?:([^|)]+)[|)].*- \[G,L,NC\]$/.exec(line);
    if (gone) add('410（一覧）', { path: `/${unescapePattern(gone[1])}`, status: 410 });
  }
  return checks;
};

const listFiles = async (dir) => (await readdir(dir).catch(() => [])).sort();

const buildChecks = async (releaseDir) => {
  const htaccess = await readFile(path.join(releaseDir, '.htaccess'), 'utf8');
  const lifecycle = /# BEGIN OJL URL LIFECYCLE\n([\s\S]*?)# END OJL URL LIFECYCLE/.exec(htaccess)?.[1] ?? '';
  const slug = (dir, filter = () => true) => listFiles(path.join(releaseDir, dir)).then((files) => files.filter((f) => f.endsWith('.html') && filter(f)).map((f) => f.slice(0, -5))[0]);
  const post = await slug('post-pages', (file) => /^[a-z0-9-]+\.html$/.test(file) && !/^(?:about|concept|contact|pico|privacy-policy|notationbased|oyako-brands)\.html$/.test(file));
  const japanesePost = await slug('post-pages', (file) => !isAscii(file));
  const series = await slug('series-pages');
  const event = await slug('event-pages');
  const pagedTag = (await listFiles(path.join(releaseDir, 'tag-pages'))).find((name) => !name.endsWith('.html'));
  const index = await readFile(path.join(releaseDir, 'index.html'), 'utf8');
  const asset = /(?:src|href)="(\/_astro\/[^"]+)"/.exec(index)?.[1];
  const html = { header: 'cache-control', includes: 'max-age=60' };
  return [
    { path: '/', status: 200, ...html },
    { path: `/${post}`, status: 200, body: `rel="canonical" href="https://oyakonojikanlabo.jp/${post}"`, ...html },
    { path: `/${post}/`, status: 200 },
    ...(japanesePost ? [{ path: `/${japanesePost}`, status: 200, body: 'rel="canonical"' }] : []),
    { path: `/series/${series}`, status: 200 },
    { path: '/archive', status: 200 },
    { path: '/features', status: 200 },
    { path: '/event', status: 200 },
    ...(event ? [{ path: `/event/${event}`, status: 200 }] : []),
    // タグ一覧の2ページ目以降は、CMSの構造ルール（/tag/<slug>/page/<n> → 301）より前に配信する
    ...(pagedTag ? [{ path: `/tag/${pagedTag}/page/2`, status: 200 }] : []),
    { path: asset, status: 200, header: 'cache-control', includes: 'immutable' },
    { path: '/preview/', status: 200, header: 'cache-control', includes: 'no-store' },
    { path: '/preview/', status: 200, header: 'x-robots-tag', includes: 'noindex' },
    { path: '/culture-school', status: 200, body: 'id="root"' },
    { path: '/privacy', status: 301, location: '/privacy-policy' },
    { path: `/ojl-smoke-not-found-${Date.now()}`, status: 404, body: 'ページが見つかりません' },
    { path: '/category/ojl-smoke', status: 410, body: '公開を終了しました' },
    { path: '/tags/ojl-smoke', status: 301, location: '/tag/ojl-smoke' },
    ...pickLifecycleChecks(lifecycle),
  ];
};

const run = async (baseUrl, checks) => {
  const auth = process.env.SMOKE_BASIC_AUTH;
  const headers = auth ? { authorization: `Basic ${Buffer.from(auth).toString('base64')}` } : {};
  let failed = 0;
  for (const check of checks) {
    const url = new URL(encodeURI(check.path), baseUrl);
    const problems = [];
    let response;
    try {
      response = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    } catch (error) {
      problems.push(error.message);
    }
    if (response) {
      if (response.status !== check.status) problems.push(`status ${response.status}`);
      if (check.location) {
        const location = response.headers.get('location') ?? '';
        const normalize = (value) => decodeURI(new URL(value, url).href).toLowerCase();
        if (!location || normalize(location) !== normalize(check.location)) problems.push(`location ${location}`);
      }
      if (check.header && !(response.headers.get(check.header) ?? '').includes(check.includes)) {
        problems.push(`${check.header}: ${response.headers.get(check.header)}`);
      }
      if (check.body && !(await response.text()).includes(check.body)) problems.push('本文が一致しません');
    }
    failed += problems.length > 0 ? 1 : 0;
    console.log(`${problems.length ? 'NG' : 'OK'} ${check.status} ${check.kind ? `[${check.kind}] ` : ''}${check.path}${problems.length ? ` … ${problems.join(' / ')}` : ''}`);
  }
  return failed;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const baseUrl = process.argv[2];
  if (!baseUrl) {
    console.error('使い方: node renewal/scripts/smoke-release.mjs <ベースURL>');
    process.exit(2);
  }
  const releaseDir = path.resolve(REPO_ROOT, process.env.RELEASE_DIR ?? 'dist/release');
  const checks = await buildChecks(releaseDir);
  const lifecycleKinds = checks.filter((check) => check.kind).map((check) => check.kind);
  console.log(`smoke: ${checks.length}件（URLライフサイクルの実例：${lifecycleKinds.join('、') || 'なし'}）`);
  const failed = await run(baseUrl, checks);
  if (failed > 0) {
    console.error(`smoke: ${failed}件が期待と異なります`);
    process.exit(1);
  }
  console.log('smoke: すべて期待どおりです');
}
