/** 読み物一覧・タグ別一覧・検索結果で共用するページ分割。 */

/** 1ページの記事数 */
export const PER_PAGE = 12;

/** 1ページ目は基準のURL、2ページ目以降は <基準>/page/<n>（静的に生成し、存在しない番号は404） */
export const listPagePath = (basePath: string, page: number) =>
  page <= 1 ? basePath : `${basePath}/page/${page}`;

/** Astroの残余パラメーター（undefined か 'page/<n>'）。1ページ目は undefined */
export const pageParam = (page: number) => (page <= 1 ? undefined : `page/${page}`);

/** 全件を PER_PAGE 件ずつに分け、重複・欠落なく並べたページの配列を返します（0件なら空配列）。 */
export const paginate = <T>(items: readonly T[], perPage = PER_PAGE) => {
  const total = Math.ceil(items.length / perPage);
  return Array.from({ length: total }, (_, index) => ({
    page: index + 1,
    total,
    items: items.slice(index * perPage, (index + 1) * perPage),
    /** 全体の何件目から何件目か（1始まり） */
    from: index * perPage + 1,
    to: Math.min((index + 1) * perPage, items.length),
  }));
};
