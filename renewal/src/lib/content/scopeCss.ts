/**
 * WordPress由来のCSSを記事本文（scope）の中だけに効くよう、各セレクターへ scope を前置します。
 * 旧実装のShadow DOMに代わる隔離です。ビルド時（Node）とプレビュー時（ブラウザー）で共用します。
 *
 * - html / body / :root で始まるセレクターは scope 自身に置き換えます。
 * - @media・@supports・@container・@layer の中は再帰的に処理します。
 * - @font-face・@keyframes などセレクターを持たない規則はそのまま残します。
 * - @import は外部CSSの読み込みで隔離できないため削除します。
 */
const PASSTHROUGH_AT_RULES =
  /^@(-webkit-|-moz-)?(font-face|keyframes|property|font-feature-values|counter-style|page)\b/i;
const RECURSIVE_AT_RULES = /^@(media|supports|container|layer|document|-moz-document)\b/i;

interface Token {
  prelude: string;
  /** ブロックの中身。null は ";" で終わる文 */
  body: string | null;
}

/** コメントと文字列を考慮して、トップレベルの規則に分割します。 */
const splitRules = (css: string): Token[] => {
  const tokens: Token[] = [];
  let i = 0;
  let start = 0;
  let depth = 0;
  let preludeEnd = -1;
  const n = css.length;
  while (i < n) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      i += 1;
      while (i < n && css[i] !== ch) i += css[i] === '\\' ? 2 : 1;
      i += 1;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) preludeEnd = i;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        tokens.push({
          prelude: css.slice(start, preludeEnd).trim(),
          body: css.slice(preludeEnd + 1, i),
        });
        start = i + 1;
      }
      if (depth < 0) depth = 0;
    } else if (ch === ';' && depth === 0) {
      tokens.push({ prelude: css.slice(start, i).trim(), body: null });
      start = i + 1;
    }
    i += 1;
  }
  return tokens.filter((token) => token.prelude !== '' || token.body !== null);
};

/** カッコ・文字列の中のカンマでは分割しません。 */
const splitSelectorList = (selectors: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  for (let i = 0; i < selectors.length; i += 1) {
    const ch = selectors[i];
    if (quote) {
      if (ch === quote && selectors[i - 1] !== '\\') quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(' || ch === '[') {
      depth += 1;
    } else if (ch === ')' || ch === ']') {
      depth -= 1;
    } else if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
};

const ROOT_PREFIX = /^(?:(?::root|html)\b[^\s>+~]*)?(?:\s*>?\s*body\b[^\s>+~]*)?/i;

export const scopeSelector = (selector: string, scope: string): string => {
  const cleaned = selector.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  const match = cleaned.match(ROOT_PREFIX);
  const prefix = match?.[0] ?? '';
  if (prefix.trim() !== '') {
    const rest = cleaned.slice(prefix.length).trim();
    return rest === '' ? scope : `${scope} ${rest.replace(/^>\s*/, '> ')}`;
  }
  return `${scope} ${cleaned}`;
};

export const scopeCss = (css: string, scope: string): string =>
  splitRules(css)
    .map(({ prelude: rawPrelude, body }) => {
      // 規則の直前のコメントを除いてから、@規則かセレクターかを判定します。
      const prelude = rawPrelude.replace(/\/\*[\s\S]*?\*\//g, '').trim();
      if (body === null) {
        // @import・@charset・@namespace はブロックを持たない。隔離できないため出力しません。
        return '';
      }
      if (prelude.startsWith('@')) {
        if (PASSTHROUGH_AT_RULES.test(prelude)) return `${prelude}{${body}}`;
        if (RECURSIVE_AT_RULES.test(prelude)) return `${prelude}{${scopeCss(body, scope)}}`;
        // 未知の@規則は隔離の保証ができないため出力しません。
        return '';
      }
      const selectors = splitSelectorList(prelude).map((selector) =>
        scopeSelector(selector, scope),
      );
      return selectors.length ? `${selectors.join(',')}{${body}}` : '';
    })
    .filter(Boolean)
    .join('\n');

/** 記事固有のCSSを本文の中だけに適用し、デザインの本文スタイルより優先させます。 */
export const scopeCustomCss = (css: string | null | undefined): string => {
  const trimmed = css?.trim();
  if (!trimmed) return '';
  return `@layer wp-custom{${scopeCss(trimmed, '.wp-content')}}`;
};

/** <style> の中に置いても要素が閉じられないようにします。 */
export const escapeStyleText = (css: string) => css.replace(/<\/style/gi, '<\\/style');
