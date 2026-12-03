import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rewriteInternalLinks, toPublicPath } from '../src/lib/content/links.ts';

test('CMSドメインの記事リンクをサイト内の相対パスへ付け替える（末尾スラッシュなし）', () => {
  assert.equal(
    rewriteInternalLinks(
      '<a href="https://cms.oyakonojikanlabo.jp/ehon-shisyu-socks-202602/" class="x">',
    ),
    '<a href="/ehon-shisyu-socks-202602" class="x">',
  );
  assert.equal(
    rewriteInternalLinks("<a href='https://cms.oyakonojikanlabo.jp/series/abc/?utm_source=x#top'>"),
    "<a href='/series/abc?utm_source=x#top'>",
  );
  assert.equal(rewriteInternalLinks('<a href="https://cms.oyakonojikanlabo.jp">'), '<a href="/">');
});

test('公開サイトの絶対URLはパスを保ったまま相対パスにする（確認サイトから本番へ移らない）', () => {
  assert.equal(
    rewriteInternalLinks('<a href="https://oyakonojikanlabo.jp/pandorobou-202611">'),
    '<a href="/pandorobou-202611">',
  );
  assert.equal(
    rewriteInternalLinks('<a href="https://www.oyakonojikanlabo.jp/lp/abc/?a=1">'),
    '<a href="/lp/abc/?a=1">',
  );
  assert.equal(rewriteInternalLinks('<a href="http://oyakonojikanlabo.jp">'), '<a href="/">');
});

test('画像・ファイル・管理画面・API・別ドメイン・本文テキストは変更しない', () => {
  const html =
    '<img src="https://cms.oyakonojikanlabo.jp/wp-content/uploads/a.jpg"><a href="https://cms.oyakonojikanlabo.jp/wp-content/uploads/a.pdf">' +
    '<a href="https://cms.oyakonojikanlabo.jp/wp-json/x"><p>https://oyakonojikanlabo.jp/abc/</p><a href="https://shop.oyakonojikanlabo.jp/x/">' +
    '<iframe src="https://oyakonojikanlabo.jp/a/embed/"></iframe>';
  assert.equal(rewriteInternalLinks(html), html);
});

test('公開パスの正規化', () => {
  assert.equal(toPublicPath('/'), '/');
  assert.equal(toPublicPath('/a/'), '/a');
  assert.equal(toPublicPath('/a//?q=1'), '/a?q=1');
});
