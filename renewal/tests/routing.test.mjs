import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { planMoves } from '../integrations/pack-output.mjs';
import { resolvePublicPath } from '../scripts/serve-dist.mjs';

test('Astroの出力を現行の配信構成へ並べ替える', () => {
  assert.deepEqual(
    planMoves([
      'index.html',
      '404.html',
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

test('確認サイト用 .htaccess は一覧・イベントのルールを本番用の準備と同じ内容で持ち、トップへのフォールバックを持たない', () => {
  const rules = (text) =>
    text
      .split('\n')
      .map((line) => line.trim().replace(/^#\s*(?=Rewrite)/, ''))
      .filter((line) => /^Rewrite(Rule|Cond)\s/.test(line));
  const read = (name) => readFileSync(new URL(`../deploy/${name}`, import.meta.url), 'utf8');
  const review = read('htaccess-review.conf');
  const reviewRules = rules(review);
  // htaccess-lists.conf の末尾（/oyako-brands/ の切り替え。コメントアウト中）も、確認サイトでは有効にします
  for (const rule of rules(read('htaccess-lists.conf'))) assert.ok(reviewRules.includes(rule), rule);
  assert.ok(!reviewRules.some((rule) => /\sindex\.html(\s|$)/.test(rule)), 'SPAへのフォールバックがある');
  assert.match(review, /# BEGIN OJL REVIEW\n[\s\S]+# END OJL REVIEW\n$/);
  assert.match(review, /^ErrorDocument 404 \/404\.html$/m);
  assert.match(review, /^\s*Header always set X-Robots-Tag "noindex, nofollow"$/m);
  // トップも下層ページと同じ Cache-Control になること（付かないとブラウザーが古いトップを使い続ける）。本番用は上の一致検査で確認サイトにも入る
  assert.ok(rules(read('htaccess-lists.conf')).includes('RewriteRule ^(?:index\\.html)?$ - [E=OJL_PRERENDERED_POST:1]'));
  // 確認サイトはBasic認証の内側のため private、本番（リポジトリ直下の .htaccess）は public
  const cacheControls = [...review.matchAll(/Header always set Cache-Control "([^"]+)"/g)].map((match) => match[1]);
  assert.ok(cacheControls.length > 0 && cacheControls.every((value) => value.startsWith('private,')), cacheControls.join(' / '));
});
