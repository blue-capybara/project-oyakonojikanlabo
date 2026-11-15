/**
 * トップの「特集・連載」枠に並べる内容を決めます（表示は pages/index.astro）。
 */
import { postPath, seriesPath } from '../../config/site.ts';
import type { ArticleModel, ImageModel, SeriesModel } from './models.ts';

/** トップの「特集・連載」枠の1件。記事は個別ページへ、連載は /series/<slug> へ誘導します。 */
export interface FeatureEntry {
  id: string;
  kind: 'article' | 'series';
  href: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  image: ImageModel | null;
  /** 色付きラベル。記事はWordPressのカテゴリー名、連載はカテゴリーを持たないため「連載」 */
  labels: string[];
  /** 記事のときだけ。読み物の一覧で重複を避けるために使います */
  articleId?: number;
  /** ヒーロー用見出し・補足文（未入力は空文字）。特集カードの見出しには使いません */
  heroTitle: string;
  heroSubtitle: string;
}

/** ヒーローの見出しと補足文。見出しが空なら正式タイトルだけを表示し、補足文は出しません（CMS側の仕様）。 */
export const heroCopy = (entry: Pick<FeatureEntry, 'title' | 'heroTitle' | 'heroSubtitle'>) =>
  entry.heroTitle
    ? { heading: entry.heroTitle, lead: entry.heroSubtitle }
    : { heading: entry.title, lead: '' };

/**
 * 現行トップ（src/components/HomePage/useFeaturedContent.ts）と同じ並びにします。
 * 公開中で掲載指定（showInFeatured）のある連載を新しい順に先頭へ置き、続けて特集（features）をCMSの返す順に並べます。
 */
export const selectFeatureEntries = (
  series: SeriesModel[],
  features: Array<{ id: string; article: ArticleModel }>,
): FeatureEntry[] => [
  ...series
    .filter((item) => item.showInFeatured)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .map((item) => ({
      id: `series-${item.databaseId}`,
      kind: 'series' as const,
      href: seriesPath(item.slug),
      title: item.title,
      excerpt: item.excerpt,
      contentHtml: item.contentHtml,
      image: item.image,
      labels: ['連載'],
      heroTitle: item.heroTitle,
      heroSubtitle: item.heroSubtitle,
    })),
  ...features.map(({ id, article }) => ({
    id,
    kind: 'article' as const,
    href: postPath(article.slug),
    title: article.title,
    excerpt: article.excerpt,
    contentHtml: article.contentHtml,
    image: article.image,
    // 複数あるときの優先順位は未決定のため、選ばずにすべて表示します。カテゴリーがなければラベルを出しません。
    labels: article.categories.map((category) => category.name),
    articleId: article.databaseId,
    heroTitle: article.heroTitle,
    heroSubtitle: article.heroSubtitle,
  })),
];
