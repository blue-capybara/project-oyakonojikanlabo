import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPrivacyDepartment, splitByHeading } from '../src/lib/content/legal.ts';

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

test('プライバシーポリシーは第9条の担当部署だけを承認済みの表記にし、原稿が想定と違えば止める', () => {
  const row = (value: string) =>
    `<dl>\n<dt>社名</dt>\n<dd>（株）ライブエンタープライズ</dd>\n<dt>担当部署</dt>\n<dd>${value}</dd>\n</dl>`;
  const html = `<p>親子の時間研究所が運営する本ウェブサイト</p>\n${row('親子の時間研究所')}`;
  const result = applyPrivacyDepartment(html);
  assert.equal(
    result,
    html.replace('<dd>親子の時間研究所</dd>', '<dd>ライブエンタープライズ内 web事業部</dd>'),
  );
  assert.ok(
    result.startsWith('<p>親子の時間研究所が運営する本ウェブサイト</p>'),
    '本文のほかの箇所は変えない',
  );
  // CMSの原稿を正式に更新した後もそのまま通す
  assert.equal(
    applyPrivacyDepartment(row('ライブエンタープライズ内 web事業部')),
    row('ライブエンタープライズ内 web事業部'),
  );
  assert.throws(() => applyPrivacyDepartment('<p>担当部署の行がない</p>'));
  assert.throws(() => applyPrivacyDepartment(row('別の部署')));
});
