/**
 * 本文中のサイト内リンクを、サイト内の相対パス（/slug）に揃えます（公開版・プレビュー版共通）。
 *
 * - CMSドメインの記事リンク（cms.oyakonojikanlabo.jp/<slug>/）：現行のReact版にも同じ目的の処理
 *   （rewriteCmsAnchors）がありますが、付け替え先がCMS自身になっており機能していません。
 *   CMSの記事URLはパスワード保護のログイン画面へ転送されるため、閲覧者がたどれません。
 *   画像・ファイル・管理画面・APIのURLは対象外です。
 * - 公開サイトの絶対URL（https://oyakonojikanlabo.jp/...）：本番では同じ移動先です。確認サイトや
 *   ローカルで本番サイトへ移らず、表示中のサイトの中で移動できるようにします。
 *
 * WordPressの本文データ自体は変更しません。
 */
const CMS_LINK = /(\shref\s*=\s*)(["'])https?:\/\/cms\.oyakonojikanlabo\.jp(\/[^"']*)?\2/gi;
const SITE_LINK = /(\shref\s*=\s*)(["'])https?:\/\/(?:www\.)?oyakonojikanlabo\.jp(\/[^"']*)?\2/gi;
const KEEP_ON_CMS = /^\/(wp-content|wp-admin|wp-json|wp-includes|wp-login\.php)(\/|$|\?)/i;

export const toPublicPath = (path: string) => {
  const match = path.match(/^([^?#]*)(.*)$/);
  const pathname = match?.[1] || '/';
  const rest = match?.[2] ?? '';
  // 公開サイトの記事・連載のURLは末尾スラッシュなし（/slug、/series/slug）
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return `${normalized || '/'}${rest}`;
};

export const rewriteInternalLinks = (html: string) =>
  html
    .replace(CMS_LINK, (match, attribute: string, quote: string, path = '/') =>
      KEEP_ON_CMS.test(path) ? match : `${attribute}${quote}${toPublicPath(path)}${quote}`,
    )
    // 公開サイトのURLはパスをそのまま残します（/lp/ など末尾スラッシュに意味があるものがあるため）。
    .replace(
      SITE_LINK,
      (_match, attribute: string, quote: string, path = '/') =>
        `${attribute}${quote}${path}${quote}`,
    );
