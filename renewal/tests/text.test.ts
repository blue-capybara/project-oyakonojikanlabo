import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodeEntities,
  describe,
  formatDotDate,
  serializeJsonLd,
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
