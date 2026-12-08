/** 公開版・プレビュー版で共用する文字列処理。DOMに依存しません。 */

const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#039;': "'",
  '&#39;': "'",
  '&nbsp;': ' ',
  '&hellip;': '…',
  '&lt;': '<',
  '&gt;': '>',
};

export const decodeEntities = (value: string) =>
  value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&[a-z]+;|&#0?39;/gi, (entity) => ENTITY_MAP[entity.toLowerCase()] ?? entity);

export const stripHtml = (value: string | null | undefined) =>
  decodeEntities(
    String(value ?? '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s*\[&hellip;\]\s*/gi, '…'),
  )
    .replace(/\s+/g, ' ')
    .trim();

/** 既存のprerenderと同じ規則（抜粋または本文の先頭180文字）でdescriptionを作ります。 */
export const describe = (excerpt: string | null | undefined, content: string | null | undefined) =>
  stripHtml(excerpt || content).slice(0, 180);

const parts = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const formatted = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const get = (type: string) => formatted.find((part) => part.type === type)?.value ?? '';
  return { year: get('year'), month: get('month'), day: get('day') };
};

/** デザインの日付表記（2026.7.15）。日本時間で表示します。 */
export const formatDotDate = (value: string | null | undefined) => {
  const p = parts(value);
  return p ? `${p.year}.${p.month}.${p.day}` : '';
};

export const formatMonthDay = (value: string | null | undefined) => {
  const p = parts(value);
  return p ? `${p.month}月${p.day}日` : '';
};

/** JSON-LDを<script>内に安全に埋め込みます。 */
export const serializeJsonLd = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

/**
 * 768px未満で使うヒーロー画像の候補（1024w以下）。スマートフォンの高DPRで1536w以上を取りにいかないようにします。
 * 幅指定（w）でない候補がある、768〜1024wの候補がない、1024wを超える候補がない場合は null（全候補の img のまま）。
 */
export const narrowSrcSet = (srcSet: string): string | null => {
  const candidates = srcSet
    .split(/,\s+/)
    .map((c) => ({ c, w: Number(/\s(\d+)w$/.exec(c.trim())?.[1]) }));
  if (candidates.some(({ w }) => !w)) return null;
  const narrow = candidates.filter(({ w }) => w <= 1024);
  if (!narrow.some(({ w }) => w >= 768) || narrow.length === candidates.length) return null;
  return narrow.map(({ c }) => c.trim()).join(', ');
};
