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

/**
 * プライバシーポリシー第9条「お問い合わせ窓口」の担当部署を、社内で承認済みの表記にします（2026-11-27 承認）。
 * CMSの原稿は変更しないため、表示時に定義リストの「担当部署」の値だけを置き換えます。本文のほかの箇所は変えません。
 * あわせて、第2条第1項・第3条第3項の例示から「運転免許証番号」を削除します（2026-11-30 先方依頼）。
 * 原稿が変わって対象を見つけられないときは、旧表記のまま出さないようビルドを止めます。
 * CMSの原稿を正式に更新したら、この関数と privacy-policy.astro の呼び出し、tests/legal.test.ts の該当テストを削除してください。
 */
const PRIVACY_DEPARTMENT = 'ライブエンタープライズ内 web事業部';
const PRIVACY_DEPARTMENT_ROW = /(<dt>\s*担当部署\s*<\/dt>\s*<dd>)\s*([^<]*?)\s*(<\/dd>)/g;
const PRIVACY_REMOVALS = [
  ['クレジットカード番号、運転免許証番号などの個人情報', 'クレジットカード番号などの個人情報'],
  [
    'クレジットカード番号、運転免許証番号、配達証明付き郵便',
    'クレジットカード番号、配達証明付き郵便',
  ],
] as const;

export const applyPrivacyPolicyCorrections = (html: string): string => {
  const rows = [...html.matchAll(PRIVACY_DEPARTMENT_ROW)];
  if (rows.length !== 1)
    throw new Error(
      `プライバシーポリシーの「担当部署」が${rows.length}か所あります（1か所の想定）。原稿を確認してください`,
    );
  if (rows[0][2] !== PRIVACY_DEPARTMENT && rows[0][2] !== '親子の時間研究所')
    throw new Error(`プライバシーポリシーの「担当部署」が想定外の値です：${rows[0][2]}`);
  let result = html.replace(PRIVACY_DEPARTMENT_ROW, `$1${PRIVACY_DEPARTMENT}$3`);
  for (const [before, after] of PRIVACY_REMOVALS) {
    const count = result.split(before).length - 1;
    if (count === 1) result = result.replace(before, after);
    else if (count > 1 || !result.includes(after))
      throw new Error(
        `プライバシーポリシーの「${before}」が${count}か所あります（1か所の想定）。原稿を確認してください`,
      );
  }
  if (result.includes('運転免許証番号'))
    throw new Error(
      'プライバシーポリシーに想定外の「運転免許証番号」が残っています。原稿を確認してください',
    );
  return result;
};
