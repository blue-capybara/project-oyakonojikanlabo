/**
 * 記事・連載の表示用モデル。公開ビルド（GraphQL）とプレビュー（署名付きREST）の両方を
 * この形に揃えてから、同じReact部品で表示します。
 */
export interface ImageModel {
  src: string;
  srcSet?: string | null;
  sizes?: string | null;
  width?: number | null;
  height?: number | null;
  alt: string;
}

export interface EpisodeModel {
  databaseId: number;
  episodeNumber: number;
  title: string;
  path: string;
  publishedAt?: string | null;
  imageUrl?: string | null;
  /** 未公開回（プレビュー時のみ） */
  preview?: boolean;
}

export interface UpcomingEpisodeModel {
  episodeNumber: number;
  scheduledAt: string;
}

export interface SeriesNavigationModel {
  episodeNumber: number;
  series: {
    databaseId: number;
    slug: string;
    title: string;
    /** 連載紹介ページへのリンク。プレビューで連載が未公開なら署名付きリンクになります。 */
    path: string;
    episodes: EpisodeModel[];
    upcomingEpisodes: UpcomingEpisodeModel[];
  };
  previous: EpisodeModel | null;
  next: EpisodeModel | null;
}

export interface TagModel {
  name: string;
  slug: string;
}

export interface ArticleModel {
  databaseId: number;
  slug: string;
  title: string;
  date: string | null;
  modified: string | null;
  excerpt: string;
  contentHtml: string;
  customCss: string | null;
  customJs: string | null;
  image: ImageModel | null;
  tags: TagModel[];
  /** WordPressのカテゴリー（取得順のまま。表示の優先順位は決めていません） */
  categories: TagModel[];
  seriesNavigation: SeriesNavigationModel | null;
  /** トップのヒーロー用見出し・補足文（WordPressの任意入力。未入力は空文字） */
  heroTitle: string;
  heroSubtitle: string;
}

export interface SeriesModel {
  databaseId: number;
  slug: string;
  title: string;
  date: string | null;
  modified: string | null;
  excerpt: string;
  contentHtml: string;
  image: ImageModel | null;
  seriesStatus: string;
  /** 特集枠への掲載指定（WordPressの連載ごとの設定） */
  showInFeatured: boolean;
  totalEpisodes: number | null;
  publishedCount: number;
  episodes: EpisodeModel[];
  upcomingEpisodes: UpcomingEpisodeModel[];
  /** トップのヒーロー用見出し・補足文（WordPressの任意入力。未入力は空文字） */
  heroTitle: string;
  heroSubtitle: string;
}
