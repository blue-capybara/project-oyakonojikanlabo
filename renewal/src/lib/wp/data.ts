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
import { fullDayText, timeRange, toDay, type EventReservationSource } from '../content/events';
import { rewriteInternalLinks } from '../content/links';
import { stripHtml } from '../content/text';
import { EVENT_OCCURRENCE_GRAPHQL_FIELDS } from '../../../../src/lib/eventSchedule';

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

// イベントは一覧・詳細・トップ・サイトマップで共用するため、公開中の全件をページ送りで取得します（件数の上限で欠落させない）
const EVENTS_QUERY = `
  query RenewalEvents($after: String, $first: Int!) {
    events(first: $first, after: $after, where: { status: PUBLISH, orderby: { field: DATE, order: DESC } }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id databaseId slug title modified content
        ${EVENT_OCCURRENCE_GRAPHQL_FIELDS}
        eventCpt {
          summary eventType price priceType notes reservationOpen capacity venueMapsUrl scheduleMode picoDisplayOrder
          mainImage { ${IMAGE_FIELDS} }
          singleSlots { date startTime endTime slotTimeSchedule { detailStartTime detailEndTime detailLabel detailNote } }
          recurrence {
            rangeStart rangeEnd daysOfWeek timeStart timeEnd monthlyPattern monthlyDay monthlyOrdinal monthlyWeekday
            excludedDates { date } additionalOccurrences { date startTime endTime }
          }
          artists { nodes { __typename ... on Artist { title slug } } }
          venueRef { nodes { __typename ... on Space { title } ... on Page { title } ... on Post { title } } }
        }
        eventDetailExt {
          detailBody
          contact { phone email formUrl reservationOverrideUrl }
          benefits { text } belongings { text }
          timeSchedule { startTime endTime label note }
          gallery { nodes { sourceUrl srcSet sizes altText mediaDetails { width height } } }
        }
        eventCategories { nodes { name slug } }
        eventRegions { nodes { name slug parent { node { name slug } } } }
      }
    }
  }
`;

const ARTISTS_QUERY = `
  query RenewalArtists($slugs: [String]) {
    artists(first: 100, where: { nameIn: $slugs }) {
      nodes {
        slug title content
        featuredImage { ${IMAGE_FIELDS} }
        artistInformation {
          name title profileText website instagram
          profileImage { ${IMAGE_FIELDS} }
          thumbnails { nodes { sourceUrl srcSet sizes altText mediaDetails { width height } } }
          relatedBooks { title publisher }
        }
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
  'pico',
  'oyako-brands',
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

export interface EventTimeEntry {
  time: string;
  label: string;
}

export interface EventArtist {
  slug: string;
  name: string;
  jobTitle: string;
  /** 作家投稿の本文（HTML）。なければ profileText を使います */
  profileHtml: string;
  profileText: string;
  image: ImageModel | null;
  thumbnails: ImageModel[];
  website: string;
  instagram: string;
  books: Array<{ title: string; publisher: string }>;
}

export interface EventEntry extends EventReservationSource {
  id: string;
  databaseId: number;
  slug: string;
  title: string;
  path: string;
  modified: string | null;
  /** トップのカード用の短い文字列（概要から作る） */
  summary: string;
  summaryHtml: string;
  detailHtml: string;
  category: { slug: string; label: string } | null;
  /** CMSの種別（event・school）。PICOのページでイベントとスクールを分けるのに使います */
  eventType: string | null;
  region: { slug: string; name: string } | null;
  venue: string;
  mapUrl: string | null;
  price: string | null;
  /** 構造化データ用の金額（無料は0、未登録はnull） */
  priceAmount: number | null;
  capacity: string | null;
  notes: string | null;
  contact: { phone: string | null; email: string | null; formUrl: string | null };
  benefits: string[];
  belongings: string[];
  timeSchedule: EventTimeEntry[];
  slotSchedules: Array<{ label: string; entries: EventTimeEntry[] }>;
  image: ImageModel | null;
  gallery: ImageModel[];
  artists: EventArtist[];
  /** 既存の並び替え（comparePicoEventArchiveSchedule）が参照する手動順位 */
  eventCpt: { picoDisplayOrder: number | null };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- GraphQLの取得結果を表示用モデルへ変換します */
/** ACFの選択項目は配列で届くことがあるため、先頭の値を使います。 */
const firstValue = (value: any): string | null => {
  const item = Array.isArray(value) ? value[0] : value;
  return typeof item === 'string' && item.trim() ? item.trim() : null;
};
const text = (value: any) => (typeof value === 'string' ? value.trim() : '');
const day = (value: any) =>
  typeof value === 'string' ? (value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '') : '';

/** 既存の一覧（EventArchivePage.tsx）と同じカテゴリー名 */
const CATEGORY_LABELS: Record<string, string> = {
  'event-pico': 'PICOイベント',
  author: '作家イベント',
  exhibition: '原画展',
  workshop: 'ワークショップ',
  event: 'イベント',
};

/** 参加費：登録された区分と金額だけを表示します（未登録を「無料」と補いません） */
const formatPrice = (price: any, priceType: any) => {
  if (priceType === 'free') return '無料';
  const amount = typeof price === 'number' ? `${price.toLocaleString('ja-JP')}円` : null;
  if (priceType === 'paid') return amount ?? '有料';
  return amount;
};

const toTimeEntries = (rows: any[]): EventTimeEntry[] =>
  rows
    .map((row) => ({
      time: [row?.startTime, row?.endTime]
        .map((value) => text(value).slice(0, 5))
        .filter(Boolean)
        .join('〜'),
      label: [row?.label, row?.note].map(text).filter(Boolean).join(' / '),
    }))
    // CMSで空の行が保存されていることがあるため、時間も内容もない行は表示しません
    .filter((entry) => entry.time || entry.label);

const uniqueImages = (images: Array<ImageModel | null>, exclude?: string) => {
  const seen = new Set(exclude ? [exclude] : []);
  return images.filter((image): image is ImageModel => {
    if (!image || seen.has(image.src)) return false;
    seen.add(image.src);
    return true;
  });
};

const toArtist = (node: any): EventArtist => {
  const info = node.artistInformation ?? {};
  const name = text(info.name) || text(node.title);
  const thumbnails = (info.thumbnails?.nodes ?? []).map((image: any) =>
    toImage({ node: image }, name),
  );
  const image =
    toImage(info.profileImage, name) ?? toImage(node.featuredImage, name) ?? thumbnails[0] ?? null;
  const content = text(node.content);
  return {
    slug: node.slug,
    name,
    jobTitle: text(info.title),
    // React版と同じく、JSON形式で保存された本文はプロフィール本文として扱いません
    profileHtml: content && !/^[{[]/.test(content) ? rewriteInternalLinks(content) : '',
    profileText: text(info.profileText),
    image,
    thumbnails: uniqueImages(thumbnails, image?.src),
    website: text(info.website),
    instagram: text(info.instagram),
    books: (info.relatedBooks ?? [])
      .map((book: any) => ({ title: text(book?.title), publisher: text(book?.publisher) }))
      .filter((book: { title: string }) => book.title),
  };
};

const toEvent = (node: any, artistsBySlug: Map<string, EventArtist>): EventEntry => {
  const cpt = node.eventCpt ?? {};
  const ext = node.eventDetailExt ?? {};
  const slug = normalizeSlug(node.slug);
  const recurrence = cpt.recurrence ?? {};
  const regionNode = (node.eventRegions?.nodes ?? []).find((item: any) => item?.name);
  const topRegion = regionNode?.parent?.node ?? regionNode;
  const categorySlug = node.eventCategories?.nodes?.find((item: any) => item?.slug)?.slug ?? null;
  const venues = (cpt.venueRef?.nodes ?? []).map((item: any) => text(item?.title)).filter(Boolean);
  const regions = (node.eventRegions?.nodes ?? [])
    .map((item: any) => text(item?.name))
    .filter(Boolean);
  const summaryHtml = rewriteInternalLinks(text(cpt.summary));
  const detailHtml = rewriteInternalLinks(text(ext.detailBody) || text(node.content));
  const image = toImage(cpt.mainImage, node.title ?? '');
  const slots = (cpt.singleSlots ?? []).filter((slot: any) => day(slot?.date));
  const capacity =
    typeof cpt.capacity === 'number' ? `${cpt.capacity.toLocaleString('ja-JP')}名` : null;
  return {
    id: node.id,
    databaseId: node.databaseId,
    slug,
    title: node.title ?? '',
    path: eventPath(slug),
    modified: node.modified ?? null,
    computedScheduleStatus: node.computedScheduleStatus,
    currentOccurrence: node.currentOccurrence,
    nextOccurrence: node.nextOccurrence,
    reservationOccurrences: node.reservationOccurrences,
    scheduleMode: firstValue(cpt.scheduleMode),
    singleSlots: slots.map((slot: any) => ({
      date: day(slot.date),
      startTime: slot.startTime,
      endTime: slot.endTime,
    })),
    recurrence: {
      rangeStart: day(recurrence.rangeStart) || null,
      rangeEnd: day(recurrence.rangeEnd) || null,
      daysOfWeek: (Array.isArray(recurrence.daysOfWeek)
        ? recurrence.daysOfWeek
        : [recurrence.daysOfWeek]
      ).filter(Boolean),
      timeStart: recurrence.timeStart ?? null,
      timeEnd: recurrence.timeEnd ?? null,
      monthlyPattern: firstValue(recurrence.monthlyPattern),
      monthlyDay: typeof recurrence.monthlyDay === 'number' ? recurrence.monthlyDay : null,
      monthlyOrdinal: firstValue(recurrence.monthlyOrdinal),
      monthlyWeekday: firstValue(recurrence.monthlyWeekday),
      excludedDates: (recurrence.excludedDates ?? [])
        .map((row: any) => day(row?.date))
        .filter(Boolean),
      additionalDates: (recurrence.additionalOccurrences ?? [])
        .filter((row: any) => day(row?.date))
        .map((row: any) => ({
          date: day(row.date),
          startTime: row.startTime,
          endTime: row.endTime,
        })),
    },
    reservationOpen: typeof cpt.reservationOpen === 'boolean' ? cpt.reservationOpen : null,
    reservationUrl: text(ext.contact?.reservationOverrideUrl) || null,
    // 概要はHTMLを含むため、カード用に文字だけを取り出します。
    summary: stripHtml(cpt.summary).slice(0, 80),
    summaryHtml,
    // 概要と同じ内容なら重ねて表示しません
    detailHtml: detailHtml && detailHtml !== summaryHtml ? detailHtml : '',
    category: categorySlug
      ? { slug: categorySlug, label: CATEGORY_LABELS[categorySlug] ?? 'その他' }
      : null,
    eventType: text(cpt.eventType) || null,
    region: topRegion?.name
      ? { slug: topRegion.slug ?? topRegion.name, name: topRegion.name }
      : null,
    // 既存の一覧・詳細と同じく、会場の登録がなければ地域名を使います
    venue: venues.join('・') || regions.join('・'),
    mapUrl: text(cpt.venueMapsUrl) || null,
    price: formatPrice(cpt.price, cpt.priceType),
    priceAmount: cpt.priceType === 'free' ? 0 : typeof cpt.price === 'number' ? cpt.price : null,
    capacity,
    notes: text(cpt.notes) || null,
    contact: {
      phone: text(ext.contact?.phone) || null,
      email: text(ext.contact?.email) || null,
      formUrl: text(ext.contact?.formUrl) || null,
    },
    benefits: (ext.benefits ?? []).map((row: any) => text(row?.text)).filter(Boolean),
    belongings: (ext.belongings ?? []).map((row: any) => text(row?.text)).filter(Boolean),
    timeSchedule: toTimeEntries(ext.timeSchedule ?? []),
    slotSchedules: slots
      .map((slot: any) => ({
        date: day(slot.date),
        time: timeRange(slot.startTime, slot.endTime),
        entries: toTimeEntries(
          (slot.slotTimeSchedule ?? []).map((row: any) => ({
            startTime: row?.detailStartTime,
            endTime: row?.detailEndTime,
            label: row?.detailLabel,
            note: row?.detailNote,
          })),
        ),
      }))
      .filter((slot: { entries: EventTimeEntry[] }) => slot.entries.length > 0)
      .map((slot: { date: string; time: string; entries: EventTimeEntry[] }) => {
        const label = toDay(slot.date);
        return {
          label: `${label ? fullDayText(label) : slot.date}${slot.time ? ` ${slot.time}` : ''}`,
          entries: slot.entries,
        };
      }),
    image,
    gallery: uniqueImages(
      (ext.gallery?.nodes ?? []).map((item: any) => toImage({ node: item }, node.title ?? '')),
      image?.src,
    ),
    artists: (cpt.artists?.nodes ?? [])
      .map((item: any) => artistsBySlug.get(item?.slug))
      .filter((artist: EventArtist | undefined): artist is EventArtist => Boolean(artist)),
    eventCpt: {
      picoDisplayOrder: typeof cpt.picoDisplayOrder === 'number' ? cpt.picoDisplayOrder : null,
    },
  };
};
let eventsPromise: Promise<EventEntry[]> | undefined;
/** 公開中のイベント全件（1回のビルドで1度だけ取得）。トップ・一覧・詳細・サイトマップで共用します。 */
export const getEvents = () => {
  eventsPromise ??= (async () => {
    const nodes = (await fetchAll<Record<string, any>>(EVENTS_QUERY, 'events')).filter((node) =>
      isSafeSlug(normalizeSlug(node.slug)),
    );
    const slugs = [
      ...new Set(
        nodes.flatMap((node) =>
          (node.eventCpt?.artists?.nodes ?? [])
            .map((item: { slug?: string }) => item?.slug)
            .filter(Boolean),
        ),
      ),
    ];
    const artists =
      slugs.length > 0
        ? (
            await fetchGraphQL<{ artists: { nodes: Array<Record<string, unknown>> } }>(
              ARTISTS_QUERY,
              { slugs },
            )
          ).artists.nodes
        : [];
    const artistsBySlug = new Map(artists.map((node) => [node.slug as string, toArtist(node)]));
    return nodes.map((node) => toEvent(node, artistsBySlug));
  })();
  return eventsPromise;
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface WpPage {
  title: string;
  /** 現行（StaticWpPage）と同じく、公開日を表示します */
  date: string | null;
  /** サイト内リンクは公開URLへ付け替え済み */
  contentHtml: string;
}

const PAGE_QUERY = `
  query RenewalPage($uri: ID!) {
    page(id: $uri, idType: URI) { title date content }
  }
`;

/**
 * WordPressの固定ページ（現行の StaticWpPage と同じ取得元）。法務文書などは原稿を複製せず、ビルド時にここから取得します。
 * 見つからない・本文が空のときは、内容が欠けたページを出さないようビルドを止めます。
 */
export const getPage = async (uri: string): Promise<WpPage> => {
  const { page } = await fetchGraphQL<{
    page: { title?: string | null; date?: string | null; content?: string | null } | null;
  }>(PAGE_QUERY, { uri });
  if (!page?.title || !page.content?.trim())
    throw new Error(`WordPressの固定ページ ${uri} を取得できませんでした。ビルドを中止します。`);
  return {
    title: page.title,
    date: page.date ?? null,
    contentHtml: rewriteInternalLinks(page.content),
  };
};

export { postPath, seriesPath };
