import assert from 'node:assert/strict';
import { test } from 'node:test';
import { removeInertWpMarkup } from '../src/lib/content/wpCompat.ts';

test('ライトボックスの拡大ボタンとクラスを除き、画像とキャプションは残す', () => {
  const html =
    '<figure data-wp-interactive="core/image" class="wp-block-image size-large wp-lightbox-container"><img src="a.jpg" alt="" class="wp-image-1" /><button\n\t\t\tclass="lightbox-trigger"\n\t\t\ttype="button"\n\t\t\taria-haspopup="dialog"\n\t\t>\n\t\t\t<svg viewBox="0 0 12 12"><path d="M2 0z" /></svg>\n\t\t</button><figcaption class="wp-element-caption">メモ</figcaption></figure>';
  assert.equal(
    removeInertWpMarkup(html),
    '<figure data-wp-interactive="core/image" class="wp-block-image size-large"><img src="a.jpg" alt="" class="wp-image-1" /><figcaption class="wp-element-caption">メモ</figcaption></figure>',
  );
});

test('WordPress記事埋め込みのiframeだけを除き、タイトルのリンクは残す', () => {
  const html =
    '<div class="wp-block-embed__wrapper">\n<blockquote class="wp-embedded-content" data-secret="x"><a href="/a/">記事A</a></blockquote><iframe loading="lazy" class="wp-embedded-content" sandbox="allow-scripts" style="position: absolute; clip: rect(1px, 1px, 1px, 1px);" src="https://oyakonojikanlabo.jp/a/embed/#?secret=x" data-secret="x" width="500" height="282"></iframe>\n</div>';
  assert.equal(
    removeInertWpMarkup(html),
    '<div class="wp-block-embed__wrapper">\n<blockquote class="wp-embedded-content" data-secret="x"><a href="/a/">記事A</a></blockquote>\n</div>',
  );
});

test('YouTube・Googleマップのiframeや通常のボタンは変更しない', () => {
  const html =
    '<iframe width="560" height="315" src="https://www.youtube.com/embed/x" title="YouTube video player"></iframe><iframe src="https://www.google.com/maps/embed?pb=1" class="map"></iframe><button class="copy-hashtag-btn" type="button">コピー</button>';
  assert.equal(removeInertWpMarkup(html), html);
});
