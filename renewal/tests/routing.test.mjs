import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { planMoves } from '../integrations/pack-output.mjs';
import { resolvePublicPath } from '../scripts/serve-dist.mjs';
import { adaptLifecycleRules, findShadowedPaths, listAstroPaths } from '../scripts/assemble-production.mjs';
import { pickLifecycleChecks } from '../scripts/smoke-release.mjs';

test('Astroの出力を現行の配信構成へ並べ替える', () => {
  assert.deepEqual(
    planMoves([
      'index.html',
      '404.html',
      '410.html',
      'pandorobou-202611.html',
      '触れる図鑑紙ヒコーキ.html',
      'series/toyotakazuhiko.html',
      'tag/i-dont-think-so.html',
      'tag/reading/page/2.html',
      'archive.html',
      'archive/page/17.html',
      'search.html',
      'features.html',
      'features/page/2.html',
      'event.html',
      'event/yoshidarumi20261108.html',
      'preview.html',
      'sitemap.xml',
      'robots.txt',
      '_astro/a.js',
    ]),
    [
      ['pandorobou-202611.html', 'post-pages/pandorobou-202611.html'],
      ['触れる図鑑紙ヒコーキ.html', 'post-pages/触れる図鑑紙ヒコーキ.html'],
      ['series/toyotakazuhiko.html', 'series-pages/toyotakazuhiko.html'],
      ['tag/i-dont-think-so.html', 'tag-pages/i-dont-think-so.html'],
      ['tag/reading/page/2.html', 'tag-pages/reading/page/2.html'],
      ['archive.html', 'list-pages/archive.html'],
      ['archive/page/17.html', 'list-pages/archive/page/17.html'],
      ['search.html', 'list-pages/search.html'],
      ['features.html', 'list-pages/features.html'],
      ['features/page/2.html', 'list-pages/features/page/2.html'],
      ['event.html', 'list-pages/event.html'],
      ['event/yoshidarumi20261108.html', 'event-pages/yoshidarumi20261108.html'],
      ['preview.html', 'preview/index.html'],
    ],
  );
});

test('公開URLから配信ファイルを決める（.htaccess と同じ対応）', () => {
  assert.equal(resolvePublicPath('/'), 'index.html');
  assert.equal(resolvePublicPath('/pandorobou-202611'), 'post-pages/pandorobou-202611.html');
  assert.equal(resolvePublicPath('/series/toyotakazuhiko'), 'series-pages/toyotakazuhiko.html');
  assert.equal(resolvePublicPath('/tag/i-dont-think-so'), 'tag-pages/i-dont-think-so.html');
  assert.equal(resolvePublicPath('/tag/reading/page/2'), 'tag-pages/reading/page/2.html');
  assert.equal(resolvePublicPath('/archive'), 'list-pages/archive.html');
  assert.equal(resolvePublicPath('/archive/page/3'), 'list-pages/archive/page/3.html');
  assert.equal(resolvePublicPath('/search'), 'list-pages/search.html');
  assert.equal(resolvePublicPath('/search/page/2'), 'search/page/2');
  assert.equal(resolvePublicPath('/features'), 'list-pages/features.html');
  assert.equal(resolvePublicPath('/features/page/2'), 'list-pages/features/page/2.html');
  assert.equal(resolvePublicPath('/event'), 'list-pages/event.html');
  assert.equal(resolvePublicPath('/event/'), 'list-pages/event.html');
  assert.equal(resolvePublicPath('/event/yoshidarumi20261108'), 'event-pages/yoshidarumi20261108.html');
  // 予約ページは現行Reactのまま（Astro版の出力にはないため404）
  assert.equal(resolvePublicPath('/event/yoshidarumi20261108/reserve'), null);
  assert.equal(resolvePublicPath('/preview/'), 'preview/index.html');
  assert.equal(resolvePublicPath('/preview'), 'preview/index.html');
  assert.equal(
    resolvePublicPath('/%E8%A7%A6%E3%82%8C%E3%82%8B%E5%9B%B3%E9%91%91%E7%B4%99%E3%83%92%E3%82%B3%E3%83%BC%E3%82%AD'),
    'post-pages/触れる図鑑紙ヒコーキ.html',
  );
  assert.equal(resolvePublicPath('/_astro/a.js'), '_astro/a.js');
  assert.equal(resolvePublicPath('/../etc/passwd'), null);
  assert.equal(resolvePublicPath('/%E0%A4%A'), null);
});

test('確認サイト用 .htaccess は記事・連載・一覧・イベントの配信ルールを本番用と同じ内容で持ち、トップやReactへのフォールバックを持たない', () => {
  const rules = (text) =>
    text
      .split('\n')
      .map((line) => line.trim().replace(/^#\s*(?=Rewrite)/, ''))
      .filter((line) => /^Rewrite(Rule|Cond)\s/.test(line));
  const read = (name) => readFileSync(new URL(`../deploy/${name}`, import.meta.url), 'utf8');
  const review = read('htaccess-review.conf');
  const reviewRules = rules(review);
  const production = read('htaccess-production.conf');
  // Astro版のページへ渡すルール（P13で有効にする /oyako-brands/ の切り替えを含む）は、確認サイトでも同じ
  const astroRules = rules(production).filter((rule) => /-pages\//.test(rule) && !/react-app\.html/.test(rule));
  assert.ok(astroRules.length >= 15, astroRules.join('\n'));
  for (const rule of astroRules) assert.ok(reviewRules.includes(rule), rule);
  assert.ok(!reviewRules.some((rule) => /\s(?:index|react-app)\.html(\s|$)/.test(rule)), 'フォールバックがある');
  assert.match(review, /# BEGIN OJL REVIEW\n[\s\S]+# END OJL REVIEW\n$/);
  assert.match(review, /^ErrorDocument 404 \/404\.html$/m);
  assert.match(review, /^\s*Header always set X-Robots-Tag "noindex, nofollow"$/m);
  // トップも下層ページと同じ Cache-Control になること（付かないとブラウザーが古いトップを使い続ける）
  for (const text of [review, production]) assert.ok(rules(text).includes('RewriteRule ^(?:index\\.html)?$ - [E=OJL_PRERENDERED_POST:1]'));
  // 確認サイトはBasic認証の内側のため private、本番は public（プレビューだけ private, no-store）
  const cacheControls = (text) => [...text.matchAll(/Header always set Cache-Control "([^"]+)"/g)].map((match) => match[1]);
  assert.ok(cacheControls(review).length > 0 && cacheControls(review).every((value) => value.startsWith('private,')));
  assert.deepEqual(
    [...new Set(cacheControls(production))].sort(),
    ['private, no-store, max-age=0', 'public, max-age=31536000, immutable', 'public, max-age=60, must-revalidate'],
  );
});

test('本番用 .htaccess：別管理の除外とURLライフサイクルの位置、エラー画面、最後の404', () => {
  const production = readFileSync(new URL('../deploy/htaccess-production.conf', import.meta.url), 'utf8');
  const at = (text) => {
    const index = production.indexOf(text);
    assert.ok(index >= 0, text);
    return index;
  };
  const lifecycle = at('# BEGIN OJL URL LIFECYCLE');
  // 別管理（/lp/・/oyako-brands/）の除外とAPI例外はURLライフサイクルより前（現行と同じ）
  assert.ok(at('RewriteRule ^lp(?:/|$) - [L]') < lifecycle);
  assert.ok(at('RewriteRule ^oyako-brands(?:/|$) - [L]') < lifecycle);
  at('SetEnvIf Request_URI "^/wp-json/ojl/v1/htaccess-rules/?$" AllowRestApi');
  // タグの2ページ目以降だけは、ライフサイクルの構造ルール（/tag/<slug>/page/<n> → 301）より前に配信する
  assert.ok(at('RewriteRule ^tag/([^/]+)/page/([0-9]+)/?$ tag-pages/') < lifecycle);
  // ほかのAstro版・Reactのルールはライフサイクルより後（既存の301・410を上書きしない）
  assert.ok(at('RewriteRule ^([^/]+)/?$ post-pages/$1.html') > lifecycle);
  assert.ok(at('RewriteRule ^archive/?$ list-pages/archive.html') > lifecycle);
  assert.ok(at('react-app.html') > lifecycle);
  assert.match(production, /^ErrorDocument 404 \/404\.html$/m);
  assert.match(production, /^ErrorDocument 410 \/410\.html$/m);
  assert.ok(!/\sindex\.html \[/.test(production), 'トップへのフォールバックがある');
  assert.match(production, /RewriteRule \^ - \[R=404,L\]\n\n# END OJL FRONTEND\n$/);
});

test('URLライフサイクルの301・410がAstro版のURLを隠していないかを判定する', () => {
  const paths = listAstroPaths([
    'index.html',
    'post-pages/concept.html',
    'post-pages/触れる図鑑紙ヒコーキ.html',
    'series-pages/toyotakazuhiko.html',
    'event-pages/yoshidarumi20261108.html',
    'list-pages/features.html',
    'list-pages/archive/page/2.html',
    'tag-pages/reading.html',
    'tag-pages/reading/page/2.html',
    '_astro/a.js',
  ]);
  assert.deepEqual(paths, ['', 'concept', '触れる図鑑紙ヒコーキ', 'series/toyotakazuhiko', 'event/yoshidarumi20261108', 'features', 'archive/page/2', 'tag/reading']);
  // CMS（ojl-url-lifecycle-manager.php）が出力する形式
  const safe = [
    'Redirect 301 /old-slug /new-slug',
    'RewriteCond %{REQUEST_URI} ^/旧記事/?$',
    'RewriteRule ^ /new [R=301,L,NE]',
    'RewriteRule ^tags/([^/]+)/?$ /tag/$1 [R=301,L,NE]',
    'RewriteRule ^search/([^/]+)/?$ /search?q=$1 [R=301,L,NE,B]',
    'RewriteRule ^tag/([^/]+)/page/[0-9]+/?$ /tag/$1 [R=301,L,NE]',
    'RewriteRule ^(?:24\\-kinds|old\\-post)/?$ - [G,L,NC]',
    'RewriteRule ^category(?:/.*)?$ - [G,L,NC]',
    'RewriteRule ^page/[0-9]+/?$ - [G,L,NC]',
  ].join('\n');
  assert.deepEqual(findShadowedPaths(safe, paths), []);
  const hits = findShadowedPaths(
    ['Redirect 301 /concept /about', 'RewriteCond %{REQUEST_URI} ^/触れる図鑑紙ヒコーキ/?$', 'RewriteRule ^ - [G,L]', 'RewriteRule ^(?:FEATURES)/?$ - [G,L,NC]'].join('\n'),
    paths,
  );
  assert.deepEqual(hits.map(([p]) => p), ['concept', '触れる図鑑紙ヒコーキ', 'features']);
});

test('URLライフサイクルのルールを、Astro版の .htaccess で効く形に変換する', () => {
  assert.equal(
    adaptLifecycleRules(
      [
        '# 301 Redirect',
        'Redirect 301 /old-slug /new-slug',
        'Redirect 301 /old.v2/ /%e6%96%b0',
        'RewriteCond %{REQUEST_URI} ^/旧記事/?$',
        'RewriteRule ^ /%e8%a7%a6%e3%82%8c [R=301,L,NE]',
        'RewriteRule ^ https://example.com/a\\%20b [R=301,L,NE]',
        'RewriteRule ^tags/([^/]+)/?$ /tag/$1 [R=301,L,NE]',
        'RewriteRule ^(?:gone\\-a|gone\\-b)/?$ - [G,L,NC]',
      ].join('\n'),
    ),
    [
      '# 301 Redirect',
      'RewriteRule ^old\\-slug(/.*)?$ /new-slug$1 [R=301,L,NE]',
      'RewriteRule ^old\\.v2(/.*)?$ /\\%e6\\%96\\%b0$1 [R=301,L,NE]',
      'RewriteCond %{REQUEST_URI} ^/旧記事/?$',
      'RewriteRule ^ /\\%e8\\%a7\\%a6\\%e3\\%82\\%8c [R=301,L,NE]',
      'RewriteRule ^ https://example.com/a\\%20b [R=301,L,NE]',
      'RewriteRule ^tags/([^/]+)/?$ /tag/$1 [R=301,L,NE]',
      'RewriteRule ^(?:gone\\-a|gone\\-b)/?$ - [G,L,NC]',
    ].join('\n'),
  );
  // 変換後も、Astro版のURLを隠す転送は検出できる
  assert.deepEqual(findShadowedPaths(adaptLifecycleRules('Redirect 301 /concept /about'), ['concept', 'conceptual']).map(([p]) => p), ['concept']);
});

test('URLライフサイクルの不正なルールは、どの行かを示して停止する', () => {
  assert.throws(() => findShadowedPaths('RewriteRule ^(broken/?$ - [G,L,NC]', ['concept']), /ルールを解釈できません.*\^\(broken/);
});

test('配置前後の確認に使う301・410の実例を、変換後のURLライフサイクルから1件ずつ選ぶ', () => {
  const lifecycle = adaptLifecycleRules(
    [
      'Redirect 301 /old-slug /new-slug',
      'Redirect 301 /old-2 /new-2',
      'RewriteCond %{REQUEST_URI} ^/旧記事/?$',
      'RewriteRule ^ /%e6%96%b0 [R=301,L,NE]',
      'RewriteRule ^tags/([^/]+)/?$ /tag/$1 [R=301,L,NE]',
      'RewriteRule ^(?:24\\-kinds|gone\\-b)/?$ - [G,L,NC]',
      'RewriteCond %{REQUEST_URI} ^/削除/?$',
      'RewriteRule ^ - [G,L]',
      'RewriteRule ^category(?:/.*)?$ - [G,L,NC]',
    ].join('\n'),
  );
  assert.deepEqual(
    pickLifecycleChecks(lifecycle).map(({ path, status, location }) => [path, status, location]),
    [
      ['/old-slug', 301, '/new-slug'],
      ['/旧記事', 301, '/%e6%96%b0'],
      ['/24-kinds', 410, undefined],
      ['/削除', 410, undefined],
    ],
  );
});
