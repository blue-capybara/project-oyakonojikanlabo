/**
 * サイト共通の設定。デザイン上の未決事項は PROVISIONAL として集め、差し替えやすくしています。
 */
export const SITE_ORIGIN = 'https://oyakonojikanlabo.jp';
export const CMS_ORIGIN = 'https://cms.oyakonojikanlabo.jp';
export const GRAPHQL_ENDPOINT = `${CMS_ORIGIN}/graphql`;
export const PREVIEW_ENDPOINT = `${CMS_ORIGIN}/wp-json/ojl/v1/series-preview`;

/** サイト名（title の末尾・og:site_name・トップのtitle）。 */
export const SITE_NAME = '絵本のような暮らし';
export const TITLE_SUFFIX = `｜${SITE_NAME}`;
/** トップのdescription・og:description */
export const SITE_DESCRIPTION =
  '絵本の世界を、毎日の暮らしに。絵本にまつわる読みものや、ものづくり、雑貨、イベントなどを通して、絵本のある暮らしをご提案します。';
/** ブランド共通のOGP画像。固有の画像を持たないページ（トップを含む）に使います。差し替えはここだけで行います */
export const DEFAULT_OG_IMAGE = `${CMS_ORIGIN}/wp-content/uploads/2026/11/doikaya-series-thumbnail.webp`;
export const GTM_ID = 'GTM-WZ6QF8Z3';
export const LINE_URL = 'https://lin.ee/xbkG0G2';
export const SHOP_URL = 'https://shop.oyakonojikanlabo.jp/';
/** 親子の時間研究所の商品・活動の紹介（別管理の公開物 /oyako-brands/。このリポジトリからは内容を変更しません） */
export const LABO_PATH = '/oyako-brands/';
/** 「絵本のような暮らし」の実店舗 PICO（現行Reactのページ） */
export const PICO_PATH = '/pico';
/** PICOのイベント（現行と同じ絞り込み・おすすめ順の一覧） */
export const PICO_EVENTS_PATH = '/event?category=event-pico&sort=recommended';
/** 特集・連載の一覧（2ページ目以降は /features/page/<n>） */
export const FEATURES_PATH = '/features';
/** 運営会社。詳しい会社情報は企業サイトの会社案内へ誘導し、このサイトには複製しません */
export const OPERATOR_NAME = '株式会社ライブエンタープライズ';
export const COMPANY_PROFILE_URL = 'https://liveenterprise.jp/company-profile';
/** お問い合わせ（現行のフォーム。特商法・プライバシーポリシーの案内先と同じ） */
export const CONTACT_PATH = '/contact';
export const PRIVACY_POLICY_PATH = '/privacy-policy';
/**
 * お問い合わせの送信先（現行の src/lib/supabaseClient.ts と同じプロジェクト・公開用のanonキー）。
 * anonキーはブラウザーに渡す前提の値で、保存先はSupabase側のRLS・Functionで保護されています。service_roleキーは置きません。
 */
export const SUPABASE_URL = 'https://glwdbzwocxbezhzcegkt.supabase.co';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdsd2RiendvY3hiZXpoemNlZ2t0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTMwMDcyMzEsImV4cCI6MjA2ODU4MzIzMX0.oqcfplfI84FWoPvXAM51q4wYjAZJtP0Ct4NuBJIdl30';
/** トップの商品欄に出すShopifyのコレクション。ハンドルは固定で、タイトル・説明文・商品・並び順はShopifyで変更します */
export const GOODS_COLLECTION = 'media-top-pickup';
/**
 * トップ「気になることから探す」に出すWordPressのタグ（スラッグで指定し、この順に表示）。
 * 表示名はWordPressのタグ名を使うため、タグ名を変えても追従します。公開記事のないタグは表示しません。
 */
export const TOP_KEYWORD_TAGS = [
  'i-dont-think-so', // ねないこだれだ
  'haarahkoa-ou', // はらぺこあおむし
  'pandorobo', // パンどろぼう
  'yoshitakeshinsuke', // ヨシタケシンスケ
  'leo-lionni', // レオ・レオニ
  'interview', // 作家インタビュー
  'reading', // よみもの
  'a-picture-of-a-picture-book', // 絵本のくつした
  'picture-book-blocks', // 絵本のつみき
];

/** 暫定採用（B版）。正式決定後にここだけ差し替えます。 */
export const PROVISIONAL = {
  brandName: '絵本のような暮らし',
  tagline: '暮らしを、物語に',
} as const;

export interface NavItem {
  label: string;
  href: string;
  /** 新規一覧などURL未確定のもの */
  provisional?: boolean;
  /** スマートフォンの全画面メニューに添える英語表記（トップの見出しと同じ） */
  en?: string;
  /** 計測（navigation_click の nav_item）に使う固定値。表示名を変えても変えません */
  navId?: string;
}

export const MAIN_NAV: NavItem[] = [
  { navId: 'feature', label: '特集・連載', href: FEATURES_PATH, en: 'FEATURE' },
  { navId: 'essays', label: '読み物', href: '/archive', en: 'ESSAYS' },
  // トップのGOODS欄（Shopifyのコレクション）へ。オンラインショップ自体へは SHOP_NAV で別に案内します
  { navId: 'goods', label: '絵本と暮らしの道具', href: '/#goods', en: 'GOODS' },
  { navId: 'event', label: 'イベント', href: '/event', en: 'EVENT' },
  // ブランドの考え方は /concept、運営主体は /about（フッターの「運営者情報」）に分けています。
  { navId: 'about', label: 'この場所について', href: '/concept', en: 'ABOUT' },
];

/** メディア内のナビ（MAIN_NAV）とは役割の違う、オンラインショップへのリンク。ヘッダーで区別して表示します */
export const SHOP_NAV: NavItem = {
  navId: 'online_shop',
  label: 'オンラインショップ',
  href: SHOP_URL,
  en: 'ONLINE SHOP',
};

export const FOOTER_NAV: NavItem[] = [
  { label: '運営者情報', href: '/about' },
  { label: '親子の時間研究所について', href: LABO_PATH },
  { label: 'プライバシーポリシー', href: PRIVACY_POLICY_PATH },
  { label: '特定商取引法に基づく表記', href: '/notationbased' },
  { label: 'お問い合わせ', href: CONTACT_PATH },
];

export const SEARCH_PATH = '/search';

/** 公開パスから絶対URLを作ります。内部配信用ディレクトリ（post-pages等）は使いません。 */
export const absoluteUrl = (path: string) => new URL(path, SITE_ORIGIN).toString();
export const postPath = (slug: string) => `/${encodeURIComponent(slug)}`;
export const seriesPath = (slug: string) => `/series/${encodeURIComponent(slug)}`;
export const tagPath = (slug: string) => `/tag/${encodeURIComponent(slug)}`;
export const eventPath = (slug: string) => `/event/${encodeURIComponent(slug)}`;
