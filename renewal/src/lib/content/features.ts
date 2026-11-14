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
}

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
  })),
];
