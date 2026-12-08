import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodeEntities,
  describe,
  formatDotDate,
  serializeJsonLd,
  narrowSrcSet,
  stripHtml,
} from '../src/lib/content/text.ts';

test('日付は日本時間で表示する', () => {
  assert.equal(formatDotDate('2026-07-14T16:00:00Z'), '2026.7.15');
  assert.equal(formatDotDate('invalid'), '');
  assert.equal(formatDotDate(null), '');
});

test('descriptionは既存の規則（本文の先頭180文字、scriptとstyleを除く）', () => {
  const text = describe(
    '',
    `<p>本文&amp;</p><script>alert(1)</script><style>a{}</style>${'あ'.repeat(300)}`,
  );
  assert.ok(text.startsWith('本文& '));
  assert.ok(!text.includes('alert'));
  assert.equal(text.length, 180);
});

test('実体参照を復号する', () => {
  assert.equal(decodeEntities('A &amp; B &#8211; &#x3042; &hellip;'), 'A & B – あ …');
  assert.equal(stripHtml('<b>a</b>  <i>b</i>'), 'a b');
});

test('JSON-LDは </script> で閉じられない形にする', () => {
  const out = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
  assert.ok(!out.includes('</script>'));
  assert.deepEqual(JSON.parse(out), { name: '</script><script>alert(1)</script>' });
});

test('768px未満のヒーロー候補は1024w以下だけにし、絞れないときは null を返す', () => {
  const u = (w: number) => `https://cms.example/a-${w}.jpg ${w}w`;
  assert.equal(
    narrowSrcSet([300, 768, 1024, 1536, 1600].map(u).join(', ')),
    [300, 768, 1024].map(u).join(', '),
  );
  assert.equal(narrowSrcSet([300, 768, 1200].map(u).join(', ')), [300, 768].map(u).join(', '));
  // 全候補が1024w以下（元画像が小さい）なら絞る意味がない
  assert.equal(narrowSrcSet([300, 768, 1024].map(u).join(', ')), null);
  // 768〜1024wがないと、スマートフォンが300wで粗くなる
  assert.equal(narrowSrcSet([300, 1536, 2048].map(u).join(', ')), null);
  // 幅指定でない候補・壊れた候補があれば絞らない
  assert.equal(narrowSrcSet(`${u(768)}, https://cms.example/a.jpg 2x`), null);
  assert.equal(narrowSrcSet(`${u(768)}, https://cms.example/a.jpg`), null);
  assert.equal(narrowSrcSet(`${u(768)}, ${u(1536)}, `), null);
  assert.equal(narrowSrcSet(''), null);
});
