/**
 * 法務文書（WordPressの固定ページ）の本文を、見出し（h2）ごとの項目に分けます。
 * 特定商取引法に基づく表記を、項目名と内容の一覧（定義リスト）で表示するために使います。
 * 文言は変えず、区切りの位置だけを決めます。WordPressの余白ブロック（wp-block-spacer）は項目の間隔をCSSで取るため除きます。
 */
export interface LegalSection {
  headingHtml: string;
  bodyHtml: string;
}

const SPACER = /<div\b[^>]*\bclass="[^"]*\bwp-block-spacer\b[^"]*"[^>]*>\s*<\/div>/gi;

export const splitByHeading = (html: string): { leadHtml: string; sections: LegalSection[] } => {
  // split に捕獲グループを使うと [h2より前, 見出し1, 本文1, 見出し2, 本文2, …] の順に並びます
  const parts = html.replace(SPACER, '').split(/<h2\b[^>]*>([\s\S]*?)<\/h2\s*>/i);
  const sections: LegalSection[] = [];
  for (let index = 1; index < parts.length; index += 2) {
    sections.push({ headingHtml: parts[index].trim(), bodyHtml: (parts[index + 1] ?? '').trim() });
  }
  return { leadHtml: parts[0].trim(), sections };
};
