/**
 * ビルド環境の判定（サーバー側専用。ブラウザー向けコードから読み込まないでください）。
 * production を明示したときだけ検索エンジンへの公開と計測を有効にします。
 * 未指定・review・local はすべて noindex、robots.txt の全拒否、計測なしです。
 */
export type SiteEnv = 'production' | 'review' | 'local';

export const SITE_ENV: SiteEnv = (() => {
  const value = process.env.RENEWAL_ENV;
  return value === 'production' || value === 'review' ? value : 'local';
})();

export const IS_PRODUCTION = SITE_ENV === 'production';

/**
 * リンクの印・「確認用一覧」への入口・404画面の説明を出すか。ローカルだけです。
 * 確認サイト（review）は関係者に公開時に近い表示で見せるため出さず、確認用一覧 /review/ はURLを直接開いて使います。
 */
export const SHOW_REVIEW_MARKS = SITE_ENV === 'local';
