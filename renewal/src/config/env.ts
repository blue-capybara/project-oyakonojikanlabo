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
