/**
 * ビルド時だけに使うWordPress公開データの取得層。認証情報は使わず、公開済みの内容だけを取得します。
 * 連載の整合チェックは既存の本番生成スクリプトと同じ関数を使います。
 */
import {
  RESERVED_SINGLE_SEGMENT_PATHS,
  attachSeriesNavigation,
  normalizeSeries,
} from '../../../../scripts/generate-post-cache.mjs';
import { GRAPHQL_ENDPOINT, eventPath, postPath, seriesPath } from '../../config/site';
import type {
  ArticleModel,
  ImageModel,
  SeriesModel,
  SeriesNavigationModel,
} from '../content/models';
import { selectFeatureEntries, type FeatureEntry } from '../content/features';
import { stripHtml } from '../content/text';
import { EVENT_OCCURRENCE_GRAPHQL_FIELDS } from '../../../../src/lib/eventSchedule';
import type { EventScheduleFields } from '../../../../src/lib/eventSchedule';

const PAGE_SIZE = 50;
const endpoint = () => process.env.WP_GRAPHQL_ENDPOINT?.trim() || GRAPHQL_ENDPOINT;

const IMAGE_FIELDS = `node { sourceUrl srcSet sizes altText mediaDetails { width height } }`;

const POSTS_QUERY = `
  query RenewalPosts($after: String, $first: Int!) {
    posts(first: $first, after: $after, where: { status: PUBLISH }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        databaseId slug title date modified content excerpt customCss customJs heroTitle heroSubtitle
        seriesNavigation { episodeNumber series { databaseId slug title } }
        featuredImage { ${IMAGE_FIELDS} }
        tags { nodes { name slug } }
        categories { nodes { name slug } }
      }
    }
  }
`;

const SERIES_QUERY = `
  query RenewalSeries($after: String, $first: Int!) {
    ojlSeriesCollection(first: $first, after: $after, where: { status: PUBLISH }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        databaseId slug title date modified content excerpt heroTitle heroSubtitle
        featuredImage { ${IMAGE_FIELDS} }
        seriesStatus totalEpisodes showInFeatured publishedCount
        episodes { databaseId episodeNumber title path publishedAt imageUrl }
        upcomingEpisodes { episodeNumber scheduledAt }
      }
    }
  }
`;

// トップで表示する件数（pages/index.astro）とは別に、特集・連載の一覧（/features）のため全件をページ送りで取得します
const FEATURES_QUERY = `
  query RenewalFeatures($after: String, $first: Int!) {
    features(first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id title date
        featureSettings {
          relatedPost { nodes { ... on Post { databaseId slug } } }
        }
      }
    }
  }
`;

const EVENTS_QUERY = `
  query RenewalEvents($first: Int!) {
    events(first: $first, where: { orderby: { field: DATE, order: DESC } }) {
      nodes {
        id slug title
        ${EVENT_OCCURRENCE_GRAPHQL_FIELDS}
        eventCpt { summary reservationOpen mainImage { node { sourceUrl altText mediaDetails { width height } } } }
      }
    }
  }
`;

interface Connection<T> {
  pageInfo?: { hasNextPage: boolean; endCursor: string | null };
  nodes: T[];
}

export const fetchGraphQL = async <T>(
  query: string,
  variables: Record<string, unknown>,
  attempt = 1,
): Promise<T> => {
  try {
    const response = await fetch(endpoint(), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
    if (payload.errors?.length)
      throw new Error(payload.errors.map((error) => error.message).join('; '));
    if (!payload.data) throw new Error('data is missing');
    return payload.data;
  } catch (error) {
    if (attempt >= 3)
      throw new Error(`WordPress GraphQLの取得に失敗しました: ${(error as Error).message}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 750));
    return fetchGraphQL<T>(query, variables, attempt + 1);
  }
};

const fetchAll = async <T>(query: string, key: string): Promise<T[]> => {
  const rows: T[] = [];
  let after: string | null = null;
  for (;;) {
    const data: Record<string, Connection<T>> = await fetchGraphQL(query, {
      after,
      first: PAGE_SIZE,
    });
    const connection = data[key];
    if (!connection || !Array.isArray(connection.nodes))
      throw new Error(`${key} connection is missing`);
    rows.push(...connection.nodes);
    if (!connection.pageInfo?.hasNextPage) return rows;
    after = connection.pageInfo.endCursor;
  }
};

interface RawImage {
  node?: {
    sourceUrl?: string | null;
    srcSet?: string | null;
    sizes?: string | null;
    altText?: string | null;
    mediaDetails?: { width?: number | null; height?: number | null } | null;
  } | null;
}

export const toImage = (
  raw: RawImage | null | undefined,
  fallbackAlt: string,
): ImageModel | null => {
  const node = raw?.node;
  if (!node?.sourceUrl) return null;
  return {
    src: node.sourceUrl,
    srcSet: node.srcSet ?? null,
    sizes: node.sizes ?? null,
    width: node.mediaDetails?.width ?? null,
    height: node.mediaDetails?.height ?? null,
    alt: node.altText?.trim() || fallbackAlt,
  };
};

/** WordPressの日本語slugは符号化された文字列で届くため、復号した形で扱います。 */
const normalizeSlug = (value: unknown) => {
  const raw = String(value ?? '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
};
/** 出力ファイル名・Astro版の固定ページや一覧（/concept・/features）と衝突する名前は記事として扱いません。 */
const OUTPUT_RESERVED = new Set([
  'index',
  '404',
  'sitemap',
  'robots',
  'review',
  'concept',
  'features',
]);
const isSafeSlug = (slug: string) =>
  slug !== '' && slug !== '.' && slug !== '..' && !/[/\\\0]/.test(slug);

/* eslint-disable @typescript-eslint/no-explicit-any -- 既存JSモジュールの戻り値を表示用モデルへ変換します */
/** 未取得・null・未入力はすべて空文字にします。 */
const heroText = (value: any) => (typeof value === 'string' ? value.trim() : '');
const toNavigation = (navigation: any): SeriesNavigationModel | null =>
  navigation?.series
    ? {
        episodeNumber: navigation.episodeNumber,
        series: {
          databaseId: navigation.series.databaseId,
          slug: navigation.series.slug,
          title: navigation.series.title,
          path: seriesPath(navigation.series.slug),
          episodes: navigation.series.episodes ?? [],
          upcomingEpisodes: navigation.series.upcomingEpisodes ?? [],
        },
        previous: navigation.previous ?? null,
        next: navigation.next ?? null,
      }
    : null;

const toArticle = (post: any): ArticleModel => ({
  databaseId: post.databaseId,
  slug: normalizeSlug(post.slug),
  title: post.title ?? '',
  date: post.date ?? null,
  modified: post.modified ?? null,
  excerpt: post.excerpt ?? '',
  contentHtml: post.content ?? '',
  customCss: post.customCss ?? null,
  customJs: post.customJs ?? null,
  image: toImage(post.featuredImage, post.title ?? ''),
  tags: (post.tags?.nodes ?? []).filter((tag: any) => tag?.slug),
  categories: (post.categories?.nodes ?? []).filter(
    (category: any) => category?.slug && category?.name,
  ),
  seriesNavigation: toNavigation(post.seriesNavigation),
  heroTitle: heroText(post.heroTitle),
  heroSubtitle: heroText(post.heroSubtitle),
});

const toSeries = (series: any, raw: any): SeriesModel => ({
  databaseId: series.databaseId,
  slug: series.slug,
  title: series.title ?? '',
  date: series.date ?? null,
  modified: series.modified ?? null,
  excerpt: series.excerpt ?? '',
  contentHtml: series.content ?? '',
  image: toImage(raw?.featuredImage ?? series.featuredImage, series.title ?? ''),
  seriesStatus: series.seriesStatus,
  showInFeatured: series.showInFeatured === true,
  totalEpisodes: series.totalEpisodes ?? null,
  publishedCount: series.publishedCount,
  episodes: series.episodes,
  upcomingEpisodes: series.upcomingEpisodes,
  // normalizeSeries は既知の項目だけを返すため、取得したままの行から読みます。
  heroTitle: heroText(raw?.heroTitle),
  heroSubtitle: heroText(raw?.heroSubtitle),
});
/* eslint-enable @typescript-eslint/no-explicit-any */

interface Snapshot {
  articles: ArticleModel[];
  series: SeriesModel[];
}

let snapshotPromise: Promise<Snapshot> | undefined;

/** 1回のビルドで記事と連載を1度だけ取得し、全ページで同じスナップショットを使います。 */
export const getSnapshot = () => {
  snapshotPromise ??= (async () => {
    const [rawPosts, rawSeries] = await Promise.all([
      fetchAll<Record<string, unknown>>(POSTS_QUERY, 'posts'),
      fetchAll<Record<string, unknown>>(SERIES_QUERY, 'ojlSeriesCollection'),
    ]);
    const publicPosts = rawPosts.filter((post) => {
      const slug = normalizeSlug(post.slug);
      if (OUTPUT_RESERVED.has(slug.toLowerCase())) {
        // 黙って消えないよう、ビルドのログに残します（slugを変えれば記事として出力されます）
        console.warn(`[wp] 記事「${slug}」は固定ページ・一覧のURLと重なるため出力しません`);
        return false;
      }
      return isSafeSlug(slug) && !RESERVED_SINGLE_SEGMENT_PATHS.has(slug.toLowerCase());
    });
    const series = normalizeSeries(rawSeries, publicPosts);
    const posts = attachSeriesNavigation(publicPosts, series);
    if (posts.length === 0) throw new Error('公開記事が0件です。ビルドを中止します。');
    const rawSeriesById = new Map(rawSeries.map((row) => [row.databaseId, row]));
    return {
      articles: posts.map(toArticle),
      series: series.map((row: { databaseId: number }) =>
        toSeries(row, rawSeriesById.get(row.databaseId)),
      ),
    };
  })();
  return snapshotPromise;
};

let featuresPromise: Promise<FeatureEntry[]> | undefined;
/** トップの特集欄と /features で共用します（1回のビルドで1度だけ取得）。表示件数は各ページで決めます。 */
export const getFeatures = () => {
  featuresPromise ??= loadFeatures();
  return featuresPromise;
};

const loadFeatures = async (): Promise<FeatureEntry[]> => {
  const [{ articles, series }, nodes] = await Promise.all([
    getSnapshot(),
    fetchAll<{
      id: string;
      featureSettings?: { relatedPost?: { nodes?: Array<{ databaseId?: number }> } };
    }>(FEATURES_QUERY, 'features'),
  ]);
  const byId = new Map(articles.map((article) => [article.databaseId, article]));
  // 公開記事に結びつかない特集（未公開・参照先なし）は表示しません
  const features = nodes.flatMap((feature) => {
    const article = byId.get(feature.featureSettings?.relatedPost?.nodes?.[0]?.databaseId ?? -1);
    return article ? [{ id: feature.id, article }] : [];
  });
  return selectFeatureEntries(series, features);
};

export interface EventEntry extends EventScheduleFields {
  id: string;
  slug: string;
  title: string;
  path: string;
  summary: string;
  reservationOpen: boolean;
  image: ImageModel | null;
}

let eventsPromise: Promise<EventEntry[]> | undefined;
export const getEvents = () => {
  eventsPromise ??= fetchGraphQL<{
    events: {
      nodes: Array<
        EventScheduleFields & {
          id: string;
          slug: string;
          title: string;
          eventCpt?: {
            summary?: string | null;
            reservationOpen?: boolean | null;
            mainImage?: RawImage | null;
          } | null;
        }
      >;
    };
  }>(EVENTS_QUERY, { first: 30 }).then((data) =>
    data.events.nodes
      .filter((event) => isSafeSlug(normalizeSlug(event.slug)))
      .map((event) => ({
        ...event,
        path: eventPath(normalizeSlug(event.slug)),
        // 概要はHTMLを含むため、カード用に文字だけを取り出します。
        summary: stripHtml(event.eventCpt?.summary).slice(0, 80),
        reservationOpen: event.eventCpt?.reservationOpen === true,
        image: toImage(event.eventCpt?.mainImage, event.title),
      })),
  );
  return eventsPromise;
};

export { postPath, seriesPath };
