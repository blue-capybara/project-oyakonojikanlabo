/**
 * 確認用（本番には出さない）：リンク先がリニューアル版でどの状態かを判定します。
 * 確認用一覧ページ（/review/）と、確認環境でリンクに付ける表示（client/reviewMarks.ts）で共用します。
 *
 * 状態
 *   implemented   リニューアル版で実装済み（そのまま移動できる）
 *   unimplemented 現行サイトにあり、URLは維持する予定だが、リニューアル版では未実装
 *   undecided     URLや仕様が未確定（デザインにはあるが、移動先を決めていない）
 *   separate      リニューアルとは別に管理する公開物（確認サイトには置かない）
 *   missing       リニューアル版に該当するページがない（削除済みの記事や旧URLなど）
 */
import { STATIC_WP_ROUTES } from '../../../../src/routes/staticWpRoutes.ts';

export type RouteStatus = 'implemented' | 'unimplemented' | 'undecided' | 'separate' | 'missing';

export const STATUS_LABELS: Record<RouteStatus, string> = {
  implemented: '実装済み',
  unimplemented: '未実装',
  undecided: 'URL未確定',
  separate: '別管理',
  missing: 'ページなし',
};

export interface RouteRule {
  pattern: RegExp;
  status: Exclude<RouteStatus, 'implemented' | 'missing'>;
  label: string;
  note?: string;
}

const staticWpPattern = new RegExp(
  `^(${STATIC_WP_ROUTES.map((route) => route.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`,
);

/** 現行サイトのURL（App.tsx・.htaccess）と、デザイン上の未確定ページ */
export const ROUTE_RULES: RouteRule[] = [
  { pattern: /^\/archive$/, status: 'unimplemented', label: '読み物一覧' },
  { pattern: /^\/event$/, status: 'unimplemented', label: 'イベント一覧' },
  {
    pattern: /^\/event\/[^/]+\/reserve$/,
    status: 'unimplemented',
    label: 'イベント予約',
    note: '既存Reactの再利用を予定',
  },
  { pattern: /^\/event\/[^/]+$/, status: 'unimplemented', label: 'イベント詳細' },
  { pattern: /^\/tags?\/[^/]+$/, status: 'unimplemented', label: 'タグ一覧' },
  { pattern: /^\/search$/, status: 'unimplemented', label: '検索' },
  {
    pattern: /^\/company-profile$/,
    status: 'unimplemented',
    label: '運営者情報の旧URL',
    note: '現行は /about へ転送',
  },
  { pattern: /^\/contact$/, status: 'unimplemented', label: 'お問い合わせ' },
  {
    pattern: /^\/contact-us$/,
    status: 'unimplemented',
    label: 'お問い合わせの旧URL',
    note: '現行は /contact へ転送',
  },
  {
    pattern: /^\/contact-pico$/,
    status: 'unimplemented',
    label: 'PICOへのお問い合わせ',
    note: 'デザインなし',
  },
  { pattern: /^\/privacy-policy$/, status: 'unimplemented', label: 'プライバシーポリシー' },
  {
    pattern: /^\/privacy$/,
    status: 'unimplemented',
    label: 'プライバシーポリシーの旧URL',
    note: '現行は /privacy-policy へ転送',
  },
  { pattern: /^\/notationbased$/, status: 'unimplemented', label: '特定商取引法に基づく表記' },
  { pattern: /^\/pico$/, status: 'unimplemented', label: 'PICO', note: 'デザインなし' },
  {
    pattern: /^\/culture-school$/,
    status: 'unimplemented',
    label: 'カルチャースクール',
    note: 'デザインなし',
  },
  {
    pattern: /^\/school-detail\/[^/]+$/,
    status: 'unimplemented',
    label: 'スクール詳細',
    note: 'デザインなし',
  },
  {
    pattern: /^\/(mypage|signup|login)$/,
    status: 'unimplemented',
    label: '会員機能',
    note: '現行でも無効（トップへ転送）',
  },
  {
    pattern: /^\/admin\/reservations$/,
    status: 'unimplemented',
    label: '予約管理',
    note: '既存Reactの再利用を予定',
  },
  {
    pattern: staticWpPattern,
    status: 'unimplemented',
    label: 'WordPress固定ページ',
    note: 'デザインなし',
  },
  {
    pattern: /^\/series$/,
    status: 'undecided',
    label: '連載一覧',
    note: '現行は404。デザインに一覧の画面なし',
  },
  {
    pattern: /^\/(oyako-brands|lp)(\/.*)?$/,
    status: 'separate',
    label: '別管理の公開物（ブランド紹介・LP）',
    note: '確認サイトには置かない',
  },
];

const SITE_HOSTS = new Set(['oyakonojikanlabo.jp', 'www.oyakonojikanlabo.jp']);

/** 確認対象のサイト内のリンクなら、末尾スラッシュを除いた復号済みのパスを返します。 */
export const internalPath = (href: string, currentOrigin: string): string | null => {
  let url: URL;
  try {
    url = new URL(href, currentOrigin);
  } catch {
    return null;
  }
  if (url.origin !== currentOrigin && !SITE_HOSTS.has(url.hostname)) return null;
  if (!/^https?:$/.test(url.protocol)) return null;
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    path = url.pathname;
  }
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
};

export interface Classification {
  status: RouteStatus;
  label?: string;
  note?: string;
}

/**
 * パスの状態を判定します。implemented には実装済みページのパス（復号済み・末尾スラッシュなし）を渡します。
 * provisional はナビ等で「URL未確定」と印を付けたリンクです（移動先が仮のため、実装済みでも未確定と表示）。
 */
export const classifyPath = (
  path: string,
  implemented: ReadonlySet<string>,
  provisional = false,
): Classification => {
  if (provisional)
    return { status: 'undecided', note: 'デザイン上のリンク先が未確定のため、仮の移動先です' };
  if (implemented.has(path)) return { status: 'implemented' };
  const rule = ROUTE_RULES.find((item) => item.pattern.test(path));
  if (rule) return { status: rule.status, label: rule.label, note: rule.note };
  return {
    status: 'missing',
    note: 'リニューアル版に該当するページがありません（削除済みの記事や旧URLの可能性）',
  };
};
