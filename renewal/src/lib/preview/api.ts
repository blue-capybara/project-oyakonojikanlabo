/**
 * 署名付きプレビューAPI（POST /wp-json/ojl/v1/series-preview）の呼び出しと、応答の変換。
 *
 * - 共通の認証情報は使いません。WordPressの「プレビュー」が発行した、対象記事・発行者・期限に
 *   限定した署名トークンだけを送ります。
 * - トークンはURLのフラグメント（#token=）で受け取ります。サーバーのログやRefererには残りません。
 * - 取得した未公開本文は画面に表示するだけで、保存しません。
 */
import type {
  ArticleModel,
  EpisodeModel,
  SeriesModel,
  SeriesNavigationModel,
  UpcomingEpisodeModel,
} from '../content/models';
import { decodeEntities } from '../content/text.ts';

export interface PreviewRequest {
  id: number;
  token: string;
}

/** /preview/?p=123&series_preview=1#token=... からIDとトークンを読み取ります。 */
export const parsePreviewLocation = (search: string, hash: string): PreviewRequest | null => {
  const id = Number(new URLSearchParams(search).get('p'));
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token') ?? '';
  if (!Number.isInteger(id) || id <= 0 || token === '' || token.length > 256) return null;
  return { id, token };
};

const PREVIEW_PATH = /\/preview\/?$/;

/**
 * CMSが返す未公開回・未公開連載のリンクは、CMSの設定（PREVIEW_FRONTEND_URL）に応じて
 * ステージング等の絶対URLになっています。表示中のプレビュー画面と同じ場所へ付け替えます。
 * 公開済みの回（/slug などの相対パス）はそのまま公開URLを指します。
 */
export const localizePreviewLink = (href: string, currentOrigin: string, currentPath: string) => {
  try {
    const url = new URL(href, currentOrigin);
    if (!PREVIEW_PATH.test(url.pathname) || !url.searchParams.get('p')) return href;
    return `${currentPath}${url.search}${url.hash}`;
  } catch {
    return href;
  }
};

/* eslint-disable @typescript-eslint/no-explicit-any -- 外部APIの応答を検証しながら変換します */
const str = (value: any) => (typeof value === 'string' ? value : '');
const num = (value: any) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

type Localize = (href: string) => string;

const toEpisode = (row: any, localize: Localize): EpisodeModel | null => {
  const episodeNumber = num(row?.episodeNumber);
  const databaseId = num(row?.databaseId);
  if (episodeNumber === null || databaseId === null) return null;
  return {
    databaseId,
    episodeNumber,
    title: str(row.title),
    path: localize(str(row.path)),
    publishedAt: str(row.publishedAt) || null,
    imageUrl: str(row.imageUrl) || null,
    preview: row.preview === true,
  };
};

const toUpcoming = (rows: any): UpcomingEpisodeModel[] =>
  (Array.isArray(rows) ? rows : [])
    .filter(
      (row) => num(row?.episodeNumber) !== null && Number.isFinite(Date.parse(row?.scheduledAt)),
    )
    .map((row) => ({ episodeNumber: row.episodeNumber, scheduledAt: row.scheduledAt }));

const toNavigation = (navigation: any, localize: Localize): SeriesNavigationModel | null => {
  const series = navigation?.series;
  const episodeNumber = num(navigation?.episodeNumber);
  if (!series || episodeNumber === null) return null;
  const episodes = (Array.isArray(series.episodes) ? series.episodes : [])
    .map((row: any) => toEpisode(row, localize))
    .filter(Boolean) as EpisodeModel[];
  return {
    episodeNumber,
    series: {
      databaseId: num(series.databaseId) ?? 0,
      slug: str(series.slug),
      title: str(series.title),
      path: localize(str(series.previewPath) || `/series/${encodeURIComponent(str(series.slug))}`),
      episodes,
      upcomingEpisodes: toUpcoming(series.upcomingEpisodes),
    },
    previous: navigation.previous ? toEpisode(navigation.previous, localize) : null,
    next: navigation.next ? toEpisode(navigation.next, localize) : null,
  };
};

export type PreviewResult =
  | { type: 'post'; article: ArticleModel; status: string; postType: 'post' | 'page' }
  | { type: 'series'; series: SeriesModel };

/**
 * 応答を表示用モデルに変換します。CMS側が未対応の項目（date・tags・customCss・heroTitle・heroSubtitle）は
 * 届いた場合だけ使い、届かない場合は空として扱います（docs/renewal/cms-preview-changes.md 参照）。
 * 固定ページは、旧プレビュー画面も読めるよう type: 'post' に postType: 'page' を付けた形で届きます。
 */
export const toPreviewResult = (data: any, localize: Localize): PreviewResult => {
  if (data?.type === 'series' && data.series) {
    const row = data.series;
    const episodes = (Array.isArray(row.episodes) ? row.episodes : [])
      .map((episode: any) => toEpisode(episode, localize))
      .filter(Boolean) as EpisodeModel[];
    return {
      type: 'series',
      series: {
        databaseId: num(row.databaseId) ?? 0,
        slug: str(row.slug),
        title: str(row.title),
        date: str(row.date) || null,
        modified: null,
        excerpt: str(row.excerpt),
        contentHtml: str(row.content),
        image: str(row.featuredImage?.node?.sourceUrl)
          ? { src: row.featuredImage.node.sourceUrl, alt: str(row.title) }
          : null,
        seriesStatus: str(row.seriesStatus) || 'ongoing',
        showInFeatured: row.showInFeatured === true,
        totalEpisodes: num(row.totalEpisodes),
        publishedCount:
          num(row.publishedCount) ?? episodes.filter((episode) => !episode.preview).length,
        episodes,
        upcomingEpisodes: toUpcoming(row.upcomingEpisodes),
        heroTitle: str(row.heroTitle).trim(),
        heroSubtitle: str(row.heroSubtitle).trim(),
      },
    };
  }
  if (data?.type === 'post') {
    return {
      type: 'post',
      status: str(data.status),
      postType: data.postType === 'page' ? 'page' : 'post',
      article: {
        databaseId: num(data.id) ?? 0,
        slug: str(data.slug),
        title: decodeEntities(str(data.title)),
        date: str(data.date) || null,
        modified: str(data.modified) || null,
        excerpt: str(data.excerpt),
        contentHtml: str(data.content),
        customCss: str(data.customCss) || null,
        image: str(data.featured_image_url)
          ? { src: data.featured_image_url, alt: str(data.title) }
          : null,
        tags: (Array.isArray(data.tags) ? data.tags : [])
          .filter((tag: any) => str(tag?.slug) && str(tag?.name))
          .map((tag: any) => ({ name: tag.name, slug: tag.slug })),
        categories: [],
        seriesNavigation: toNavigation(data.seriesNavigation, localize),
        heroTitle: str(data.heroTitle).trim(),
        heroSubtitle: str(data.heroSubtitle).trim(),
      },
    };
  }
  throw new Error('プレビューの応答形式が想定と異なります。');
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export class PreviewError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const fetchPreview = async (
  endpoint: string,
  request: PreviewRequest,
  signal?: AbortSignal,
) => {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ id: request.id, token: request.token }),
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!response.ok) {
    throw new PreviewError(
      response.status === 403
        ? 'プレビューリンクの期限が切れたか、閲覧権限がありません。WordPressの編集画面から「プレビュー」を開き直してください。'
        : `プレビューを読み込めませんでした（HTTP ${response.status}）。時間をおいて再度お試しください。`,
      response.status,
    );
  }
  return response.json();
};
