/**
 * WordPress互換：WordPressのJSが無いと動かず、Astro版では不要な本文の要素を取り除きます（公開版・プレビュー版共通）。
 * WordPressの本文データ自体は変更しません。CMSを変えて該当する記事がなくなったら削除できます。
 *
 * - 画像のライトボックス（WordPress標準の拡大表示）：Interactivity APIのJSで動くため、Astro版では押しても何も起きません。
 *   見えない拡大ボタン（Tabで止まる）を消し、拡大カーソルの元になるクラスを外して、通常の画像として表示します。
 * - WordPress記事の埋め込み（class="wp-embedded-content" のiframe）：WordPressのJSが無いと非表示のまま、
 *   埋め込み用URLを読み込み続けます。iframeだけを消し、元記事のタイトルとリンク（blockquote）は残します。
 *   YouTube・Googleマップなど、このクラスを持たないiframeは対象外です。
 */
const LIGHTBOX_BUTTON =
  /<button\b[^>]*\bclass=(["'])[^"']*\blightbox-trigger\b[^"']*\1[^>]*>[\s\S]*?<\/button>/gi;
const LIGHTBOX_CLASS = /(\bclass=(["'])[^"']*?)\s*\bwp-lightbox-container\b([^"']*\2)/gi;
const WP_EMBED_IFRAME =
  /<iframe\b[^>]*\bclass=(["'])[^"']*\bwp-embedded-content\b[^"']*\1[^>]*>[\s\S]*?<\/iframe>/gi;

export const removeInertWpMarkup = (html: string) =>
  html.replace(LIGHTBOX_BUTTON, '').replace(LIGHTBOX_CLASS, '$1$3').replace(WP_EMBED_IFRAME, '');
