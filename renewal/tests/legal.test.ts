import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitByHeading } from '../src/lib/content/legal.ts';

test('見出し（h2）ごとに項目へ分け、余白ブロックを除き、文言は変えない', () => {
  const html = `
<h2 class="wp-block-heading">販売価格について</h2>
<p class="wp-block-paragraph">表示価格<br>（税込）</p>
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<h2 class="wp-block-heading">支払方法</h2>
<ul class="wp-block-list"><li>クレジットカード決済</li></ul>
<p><a href="/contact">お問い合わせ</a></p>`;
  const { leadHtml, sections } = splitByHeading(html);
  assert.equal(leadHtml, '');
  assert.deepEqual(
    sections.map((section) => section.headingHtml),
    ['販売価格について', '支払方法'],
  );
  assert.equal(sections[0].bodyHtml, '<p class="wp-block-paragraph">表示価格<br>（税込）</p>');
  assert.ok(sections[1].bodyHtml.includes('<li>クレジットカード決済</li>'));
  assert.ok(sections[1].bodyHtml.endsWith('<p><a href="/contact">お問い合わせ</a></p>'));
  assert.ok(!sections.some((section) => section.bodyHtml.includes('wp-block-spacer')));
});

test('h2より前の本文は前文として残し、h2がなければ全体を前文にする', () => {
  assert.deepEqual(splitByHeading('<p>前文</p><h2>第1条</h2><p>本文</p>'), {
    leadHtml: '<p>前文</p>',
    sections: [{ headingHtml: '第1条', bodyHtml: '<p>本文</p>' }],
  });
  assert.deepEqual(splitByHeading('<p>本文だけ</p>'), {
    leadHtml: '<p>本文だけ</p>',
    sections: [],
  });
});
