/**
 * プレビュー専用：本文HTMLから、ブラウザーで実行されうる部分を DOMPurify で取り除きます（公開版の記事ページでは使いません）。
 *
 * プレビュー画面のURLには署名トークンがあるため、本文の任意のJavaScriptを動かしません。
 * script・イベントハンドラー属性・javascript: のURL・srcdoc などの除去と、mXSS（再解析で構造が変わる攻撃）への対策は DOMPurify に任せます。
 * class・id・style・data-* 属性・style要素は DOMPurify の既定で残ります。
 * iframe は、既存の記事で使っている YouTube と Googleマップの埋め込みだけを残します。
 */
import DOMPurify from 'dompurify';

const ALLOWED_IFRAMES = [
  { origin: 'https://www.youtube.com', path: '/embed/' },
  { origin: 'https://www.google.com', path: '/maps/embed' },
];

const isAllowedIframe = (iframe: Element) => {
  if (iframe.hasAttribute('srcdoc')) return false;
  try {
    const url = new URL(iframe.getAttribute('src') ?? '');
    return ALLOWED_IFRAMES.some(
      ({ origin, path }) => url.origin === origin && url.pathname.startsWith(path),
    );
  } catch {
    return false;
  }
};

const CONFIG = {
  ADD_TAGS: ['iframe'],
  ADD_ATTR: ['target', 'allow', 'allowfullscreen', 'frameborder', 'loading', 'referrerpolicy'],
  // 本文の先頭が style要素でも残すため（指定しないと head に移されて除かれます）
  FORCE_BODY: true,
};

let purify: typeof DOMPurify | undefined;

// ビルド時（サーバー側）にも読み込まれるため、window がある初回の呼び出しで作ります。
const getPurify = () => {
  if (!purify) {
    purify = DOMPurify(window);
    purify.addHook('uponSanitizeElement', (node, data) => {
      if (data.tagName === 'iframe' && !isAllowedIframe(node as Element)) {
        node.parentNode?.removeChild(node);
      }
    });
  }
  return purify;
};

export const sanitizePreviewHtml = (html: string) => getPurify().sanitize(html, CONFIG);
