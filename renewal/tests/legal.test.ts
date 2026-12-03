import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPrivacyPolicyCorrections, splitByHeading } from '../src/lib/content/legal.ts';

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

test('プライバシーポリシーは第9条の担当部署と第2条・第3条の「運転免許証番号」だけを承認済みの内容にし、原稿が想定と違えば止める', () => {
  const art2 =
    '<li>弊社は、ユーザーが利用登録をする際に氏名、生年月日、住所、電話番号、メールアドレス、銀行口座番号、クレジットカード番号、運転免許証番号などの個人情報をお尋ねすることがあります。</li>';
  const art2After =
    '<li>弊社は、ユーザーが利用登録をする際に氏名、生年月日、住所、電話番号、メールアドレス、銀行口座番号、クレジットカード番号などの個人情報をお尋ねすることがあります。</li>';
  const art3 =
    '<li>ユーザーの本人確認を行うために、氏名、生年月日、住所、電話番号、銀行口座番号、クレジットカード番号、運転免許証番号、配達証明付き郵便の到達結果などの情報を利用する目的</li>';
  const art3After =
    '<li>ユーザーの本人確認を行うために、氏名、生年月日、住所、電話番号、銀行口座番号、クレジットカード番号、配達証明付き郵便の到達結果などの情報を利用する目的</li>';
  const row = (value: string) =>
    `<dl>\n<dt>社名</dt>\n<dd>（株）ライブエンタープライズ</dd>\n<dt>担当部署</dt>\n<dd>${value}</dd>\n</dl>`;
  const lead = '<p>親子の時間研究所が運営する本ウェブサイト</p>';
  const source = [lead, art2, art3, row('親子の時間研究所')].join('\n');
  const approved = [lead, art2After, art3After, row('ライブエンタープライズ内 web事業部')].join(
    '\n',
  );
  // 本文のほかの箇所（前文の「親子の時間研究所」など）は変えない
  assert.equal(applyPrivacyPolicyCorrections(source), approved);
  // CMSの原稿を正式に更新した後もそのまま通す
  assert.equal(applyPrivacyPolicyCorrections(approved), approved);
  assert.throws(() => applyPrivacyPolicyCorrections('<p>担当部署の行がない</p>'));
  assert.throws(() =>
    applyPrivacyPolicyCorrections(source.replace('<dd>親子の時間研究所</dd>', '<dd>別の部署</dd>')),
  );
  // 対象の文が見つからない、またはほかの箇所に「運転免許証番号」があれば止める
  assert.throws(() =>
    applyPrivacyPolicyCorrections([lead, art3, row('親子の時間研究所')].join('\n')),
  );
  assert.throws(() => applyPrivacyPolicyCorrections(`${source}\n<p>運転免許証番号</p>`));
});
