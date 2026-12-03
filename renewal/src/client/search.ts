/**
 * 検索結果ページ（/search?q=&page=）の処理。状態はURLだけから決めるため、直接アクセス・再読み込み・戻る/進むでも表示と一致します。
 * - 検索：現行サイトと同じWPGraphQLの記事検索（posts の search。公開記事のみ、認証なし）を新しい順で取得
 * - 表示：ビルド時に作った記事カード（<template id="search-cards">）を slug で取り出す。検索語は textContent で出す
 * - ページ送り：12件ずつ。条件（q）はリンクのURLに保持
 */
import { GRAPHQL_ENDPOINT, SEARCH_PATH, TITLE_SUFFIX } from '../config/site';
import { PER_PAGE } from '../lib/content/listing';

const QUERY = `query SearchPosts($search: String!, $after: String) {
  posts(first: 100, after: $after, where: { search: $search, orderby: { field: DATE, order: DESC } }) {
    pageInfo { hasNextPage endCursor }
    nodes { slug }
  }
}`;
/** shortcut: 最大1000件まで取得。記事数が大きく増えたら検索APIのページ送りを使う */
const MAX_ROUNDS = 10;

/** data.ts の normalizeSlug と同じ規則（日本語slugは符号化されて届く） */
const normalizeSlug = (value: string) => {
  try {
    return decodeURIComponent(value.trim().replace(/^\/+|\/+$/g, ''));
  } catch {
    return '';
  }
};

interface SearchResponse {
  data?: {
    posts?: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      nodes: Array<{ slug: string }>;
    };
  };
}

const fetchSlugs = async (search: string) => {
  const slugs: string[] = [];
  let after: string | null = null;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const response: Response = await fetch(GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { search, after } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = (await response.json()) as SearchResponse;
    const posts = json.data?.posts;
    if (!posts) throw new Error('検索結果を読み取れませんでした');
    slugs.push(...posts.nodes.map((node) => normalizeSlug(node.slug)));
    if (!posts.pageInfo.hasNextPage) break;
    after = posts.pageInfo.endCursor;
  }
  return slugs;
};

const searchUrl = (q: string, page: number) => {
  const params = new URLSearchParams({ q });
  if (page > 1) params.set('page', String(page));
  return `${SEARCH_PATH}?${params}`;
};

const el = <T extends HTMLElement>(tag: string, className?: string, text?: string) => {
  const node = document.createElement(tag) as T;
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** components/Pagination.astro と同じ構造・クラスのページ送り */
const buildPagination = (q: string, page: number, total: number) => {
  const nav = el('nav', 'pagination');
  nav.setAttribute('aria-label', 'ページ送り');
  const step = (target: number, label: string, rel: string) => {
    const link = el<HTMLAnchorElement>('a', 'pagination__step', label);
    link.href = searchUrl(q, target);
    link.rel = rel;
    return link;
  };
  const blank = () => {
    const span = el('span', 'pagination__step');
    span.setAttribute('aria-hidden', 'true');
    return span;
  };
  nav.append(page > 1 ? step(page - 1, '← 前へ', 'prev') : blank());
  const list = el('ol', 'pagination__pages');
  const numbers = Array.from({ length: total }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === total || Math.abs(n - page) <= 1,
  );
  numbers.forEach((n, index) => {
    if (index > 0 && n - numbers[index - 1] > 1) {
      const gap = el('li', 'pagination__gap', '…');
      gap.setAttribute('aria-hidden', 'true');
      list.append(gap);
    }
    const item = el('li');
    if (n === page) {
      const current = el('span', 'pagination__page', String(n));
      current.setAttribute('aria-current', 'page');
      item.append(current);
    } else {
      const link = el<HTMLAnchorElement>('a', 'pagination__page', String(n));
      link.href = searchUrl(q, n);
      link.setAttribute('aria-label', `${n}ページ目`);
      item.append(link);
    }
    list.append(item);
  });
  nav.append(list);
  const next = page < total ? step(page + 1, '次へ →', 'next') : blank();
  if (page < total) next.classList.add('pagination__step--next');
  nav.append(next);
  return nav;
};

export const initSearch = async () => {
  const params = new URLSearchParams(location.search);
  const q = (params.get('q') ?? '').trim().slice(0, 100);
  const rawPage = params.get('page');
  const page = rawPage === null ? 1 : Number(rawPage);

  const input = document.getElementById('search-q') as HTMLInputElement | null;
  const title = document.querySelector<HTMLElement>('[data-listing-title]');
  const status = document.querySelector<HTMLElement>('[data-search-status]');
  const results = document.querySelector<HTMLElement>('[data-search-results]');
  const list = document.querySelector<HTMLElement>('[data-search-list]');
  const paging = document.querySelector<HTMLElement>('[data-search-pagination]');
  const message = document.querySelector<HTMLElement>('[data-search-message]');
  const messageTitle = document.querySelector<HTMLElement>('[data-search-message-title]');
  const messageText = document.querySelector<HTMLElement>('[data-search-message-text]');
  const template = document.getElementById('search-cards') as HTMLTemplateElement | null;
  if (
    !input ||
    !title ||
    !status ||
    !results ||
    !list ||
    !paging ||
    !message ||
    !messageTitle ||
    !messageText ||
    !template
  )
    return;

  const showMessage = (heading: string, text: string) => {
    results.hidden = true;
    messageTitle.textContent = heading;
    messageText.textContent = text;
    message.hidden = false;
  };

  input.value = q;
  if (!q) {
    status.textContent = '';
    showMessage('キーワードを入力してください', '作品名や作家名、気になる言葉で読み物を探せます。');
    input.focus();
    return;
  }

  title.textContent = `「${q}」の検索結果`;
  document.title = `「${q}」の検索結果${TITLE_SUFFIX}`;
  status.textContent = '検索しています…';

  let slugs: string[];
  try {
    slugs = await fetchSlugs(q);
  } catch {
    status.textContent = '';
    showMessage(
      '検索できませんでした',
      '通信に失敗しました。時間をおいて、もう一度お試しください。',
    );
    return;
  }

  const cards = new Map(
    [...template.content.querySelectorAll<HTMLElement>('li[data-slug]')].map((li) => [
      li.dataset.slug,
      li,
    ]),
  );
  // 公開版に出ている記事（このビルドのカードがある記事）だけを、検索結果の順に並べます
  const matched = [...new Set(slugs)].flatMap((slug) => cards.get(slug) ?? []);
  if (matched.length === 0) {
    status.textContent = '0件';
    showMessage(
      `「${q}」に一致する読み物は見つかりませんでした`,
      '別のキーワードで検索し直すか、読み物一覧からお探しください。',
    );
    return;
  }

  const total = Math.ceil(matched.length / PER_PAGE);
  if (!Number.isInteger(page) || page < 1 || page > total) {
    status.textContent = `${matched.length}件`;
    showMessage(
      'このページはありません',
      `検索結果は${total}ページまでです。1ページ目からご覧ください。`,
    );
    const first = el<HTMLAnchorElement>('a', 'more-link', '検索結果の1ページ目へ　→');
    first.href = searchUrl(q, 1);
    message.append(first);
    return;
  }

  const from = (page - 1) * PER_PAGE;
  const shown = matched.slice(from, from + PER_PAGE);
  status.textContent = `${matched.length}件`;
  status.append(el('span', '', `${from + 1}〜${from + shown.length}件目を表示`));
  list.replaceChildren(...shown.map((li) => li.cloneNode(true)));
  paging.replaceChildren(total > 1 ? buildPagination(q, page, total) : '');
  message.hidden = true;
  results.hidden = false;
};
