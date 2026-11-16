/** 記事のタグを集計し、タグごとの記事一覧（公開記事があるタグだけ）を作ります。 */
import type { ArticleModel } from './models';

export interface TagEntry {
  slug: string;
  name: string;
  /** そのタグの公開記事（新しい順） */
  articles: ArticleModel[];
}

const byDateDesc = (a: ArticleModel, b: ArticleModel) => (b.date ?? '').localeCompare(a.date ?? '');

/** 公開記事のあるタグを、現行の記事一覧と同じく名前順（日本語）で返します。 */
export const collectTags = (articles: ArticleModel[]): TagEntry[] => {
  const map = new Map<string, TagEntry>();
  for (const article of articles) {
    for (const tag of article.tags) {
      if (!tag.slug || !tag.name) continue;
      const entry = map.get(tag.slug) ?? { slug: tag.slug, name: tag.name, articles: [] };
      if (!entry.articles.includes(article)) entry.articles.push(article);
      map.set(tag.slug, entry);
    }
  }
  return [...map.values()]
    .map((entry) => ({ ...entry, articles: entry.articles.sort(byDateDesc) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
};

/** 指定した順にタグを選びます。存在しないタグ・公開記事のないタグは除きます（リンク切れを出さないため）。 */
export const pickTags = (tags: TagEntry[], slugs: readonly string[]) => {
  const bySlug = new Map(tags.map((tag) => [tag.slug, tag]));
  return slugs.flatMap((slug) => bySlug.get(slug) ?? []);
};
