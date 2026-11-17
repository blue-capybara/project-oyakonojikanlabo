/**
 * イベント一覧（/event）の絞り込み・並び替え・「もっと見る」。現行（EventArchivePage.tsx）と同じ項目と動作です。
 * - カテゴリー（?category=）と並び順（?sort=）はURLに保持します。カテゴリーを変えると、PICOはおすすめ順、
 *   それ以外は近い順に戻します。おすすめ順はPICOに絞り込んだときだけ選べます。
 * - 開催状況（すべて・開催中・開催予定）と開催地域はURLに保持しません（現行と同じ）。
 * - 並び替えは「これからのイベント」に適用し、「これまでのイベント」は最後の開催日の新しい順のままです。
 * JavaScriptが動かない環境では、絞り込みの欄を出さずに全件を表示します。
 */
const PICO_CATEGORY = 'event-pico';
const PAST_STEP = 12;
type Sort = 'recommended' | 'date-asc' | 'date-desc';
const ORDER_KEY: Record<Sort, string> = {
  recommended: 'oPico',
  'date-asc': 'oAsc',
  'date-desc': 'oDesc',
};

export const initEventList = () => {
  const root = document.querySelector<HTMLElement>('[data-event-list]');
  const tools = root?.querySelector<HTMLElement>('[data-event-tools]');
  const upcomingList = root?.querySelector<HTMLElement>('[data-list="upcoming"]');
  if (!root || !tools || !upcomingList) return;
  const pastList = root.querySelector<HTMLElement>('[data-list="past"]');
  const pastSection = root.querySelector<HTMLElement>('[data-section="past"]');
  const sortSelect = tools.querySelector<HTMLSelectElement>('[data-sort-select]')!;
  const picoOption = sortSelect.querySelector<HTMLOptionElement>('[data-pico-only]')!;
  const regionSelect = tools.querySelector<HTMLSelectElement>('[data-region-select]');
  const more = root.querySelector<HTMLButtonElement>('[data-more]');
  const result = tools.querySelector<HTMLElement>('[data-result]')!;
  const empty = root.querySelector<HTMLElement>('[data-empty]')!;
  const items = () => [...root.querySelectorAll<HTMLLIElement>('li[data-status]')];
  const categories = new Set(items().map((item) => item.dataset.category));

  const params = new URLSearchParams(location.search);
  const categoryParam = params.get('category');
  let category = categoryParam && categories.has(categoryParam) ? categoryParam : 'all';
  const sortParam = params.get('sort');
  let sort: Sort =
    category === PICO_CATEGORY
      ? sortParam === 'date-asc' || sortParam === 'date-desc'
        ? sortParam
        : 'recommended'
      : sortParam === 'date-desc'
        ? 'date-desc'
        : 'date-asc';
  let period = 'all';
  let region = 'all';
  let pastShown = PAST_STEP;

  const writeUrl = () => {
    const next = new URLSearchParams(location.search);
    if (category === 'all') next.delete('category');
    else next.set('category', category);
    next.set('sort', sort);
    history.replaceState(
      history.state,
      '',
      `${location.pathname}?${next.toString()}${location.hash}`,
    );
  };

  const matches = (item: HTMLElement) => {
    const status = item.dataset.status;
    return (
      (category === 'all' || item.dataset.category === category) &&
      (region === 'all' || item.dataset.region === region) &&
      (period === 'all' || status === period || (period === 'upcoming' && status === 'undated'))
    );
  };

  const apply = () => {
    // ビルド後の更新で終了したイベントは「これまで」へ、それ以外は「これから」へ置きます
    const all = items();
    for (const item of all) {
      const target = item.dataset.status === 'past' ? (pastList ?? upcomingList) : upcomingList;
      if (item.parentElement !== target) target.append(item);
    }
    const byOrder = (key: string) => (a: HTMLElement, b: HTMLElement) =>
      Number(a.dataset[key]) - Number(b.dataset[key]);
    const upcoming = [...upcomingList.children].filter(
      (item): item is HTMLLIElement => item instanceof HTMLLIElement,
    );
    upcoming.sort(byOrder(ORDER_KEY[sort])).forEach((item) => upcomingList.append(item));
    let upcomingCount = 0;
    for (const item of upcoming) {
      item.hidden = !matches(item);
      if (!item.hidden) upcomingCount += 1;
    }
    let pastCount = 0;
    let pastMatched = 0;
    if (pastList && pastSection) {
      const past = [...pastList.children].filter(
        (item): item is HTMLLIElement => item instanceof HTMLLIElement,
      );
      past.sort(byOrder('oPast')).forEach((item) => pastList.append(item));
      for (const item of past) {
        const ok = period === 'all' && matches(item);
        if (ok) pastMatched += 1;
        item.hidden = !ok || pastMatched > pastShown;
        if (!item.hidden) pastCount += 1;
      }
      pastSection.hidden = pastMatched === 0;
      if (more) more.hidden = pastMatched <= pastShown;
    }
    empty.hidden = upcomingCount > 0;
    result.textContent = `${upcomingCount + pastMatched}件のイベント${pastMatched > pastCount ? `（うち${pastMatched - pastCount}件は「もっと見る」で表示）` : ''}`;

    tools.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    });
    tools.querySelectorAll<HTMLButtonElement>('[data-period]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.period === period));
    });
    const pico = category === PICO_CATEGORY;
    picoOption.hidden = !pico;
    picoOption.disabled = !pico;
    sortSelect.value = sort;
    const active = tools.querySelector<HTMLElement>('[data-active-filter]')!;
    // カテゴリーのボタンを出していない（1種類しかない）ときも、URLで絞り込んでいることを示します
    active.hidden = category === 'all' || Boolean(tools.querySelector('[data-category]'));
    if (!active.hidden) {
      tools.querySelector('[data-active-label]')!.textContent =
        all.find((item) => item.dataset.category === category)?.dataset.categoryLabel ?? category;
    }
  };

  const setCategory = (next: string) => {
    category = next;
    sort = next === PICO_CATEGORY ? 'recommended' : 'date-asc';
    pastShown = PAST_STEP;
    writeUrl();
    apply();
  };

  tools.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.dataset.category) setCategory(button.dataset.category);
    else if (button.dataset.period) {
      period = button.dataset.period;
      pastShown = PAST_STEP;
      apply();
    } else if (button.hasAttribute('data-clear-category')) setCategory('all');
  });
  sortSelect.addEventListener('change', () => {
    sort = sortSelect.value as Sort;
    writeUrl();
    apply();
  });
  regionSelect?.addEventListener('change', () => {
    region = regionSelect.value;
    pastShown = PAST_STEP;
    apply();
  });
  more?.addEventListener('click', () => {
    const visible = () => [
      ...(pastList?.querySelectorAll<HTMLLIElement>('li:not([hidden])') ?? []),
    ];
    const before = new Set(visible());
    pastShown += PAST_STEP;
    apply();
    // 追加で表示した最初のイベントへフォーカスを移します
    visible()
      .find((item) => !before.has(item))
      ?.querySelector<HTMLAnchorElement>('a')
      ?.focus();
  });
  document.addEventListener('ojl:events-refreshed', apply);

  tools.hidden = false;
  apply();
};
