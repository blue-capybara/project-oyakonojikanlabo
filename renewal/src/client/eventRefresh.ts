/**
 * 静的HTMLのイベント表示を、ビルド後の時間経過に合わせて更新します（トップ・一覧・詳細）。
 *
 * 開催状態と申し込みの可否はCMSが計算した値を使うため、ビルドした時点の判定がHTMLに残ります。
 * 表示が変わる時刻（staleAfter）を過ぎたイベントがあるときだけ、CMSのGraphQLから最新の判定を取り直し、
 * ビルド時と同じ関数（lib/content/events.ts）で日付・状態・申し込み欄を描き直します。
 * 取得できなかったときは、ビルド時の表示のまま変えません。
 */
import { GRAPHQL_ENDPOINT } from '../config/site';
import {
  buildEventDate,
  eventBadge,
  eventBadgesHtml,
  eventDateHtml,
  eventDateText,
  eventStatus,
  reservationHtml,
  reservationStickyHtml,
  reservationState,
  type EventReservationSource,
} from '../lib/content/events';
import { EVENT_OCCURRENCE_GRAPHQL_FIELDS } from '../../../src/lib/eventSchedule';

type Item = EventReservationSource & { id: string; staleAfter: number | null };

const apply = (event: Item, now: Date) => {
  const selector = `[data-event-id="${CSS.escape(event.id)}"]`;
  const dateHtml = eventDateHtml(buildEventDate(event));
  const status = eventStatus(event, now);
  document.querySelectorAll<HTMLElement>(selector).forEach((element) => {
    const date = element.querySelector('[data-event-date]');
    if (date) date.innerHTML = dateHtml;
    const badges = element.querySelector('[data-event-badges]');
    if (badges) badges.innerHTML = eventBadgesHtml(event, now);
    // トップのカード（バッジ1つと1行の日付）
    const badge = element.querySelector<HTMLElement>('[data-event-badge]');
    if (badge) {
      const { label, tone } = eventBadge(event, now);
      badge.textContent = label;
      badge.className = `pill pill--small pill--${tone}`;
    }
    const text = element.querySelector('[data-event-date-text]');
    if (text) text.textContent = eventDateText(buildEventDate(event));
    const item = element.closest<HTMLElement>('[data-status]');
    if (item) item.dataset.status = status;
  });
  const reservation = reservationState(event);
  const cta = reservationHtml(reservation);
  document.querySelectorAll(`[data-event-cta="${CSS.escape(event.id)}"]`).forEach((element) => {
    element.innerHTML = cta;
  });
  // 固定ボタンは本文の予約ボタンと同じ判定で出し分け、受け付けなくなったら帯ごと隠します（hiddenでTab移動・読み上げからも外れます）
  document
    .querySelectorAll<HTMLElement>(`[data-event-sticky="${CSS.escape(event.id)}"]`)
    .forEach((element) => {
      element.innerHTML = reservationStickyHtml(reservation);
      element.hidden = !reservation.open;
    });
};

export const refreshEvents = async () => {
  const source = document.getElementById('event-schedules')?.textContent;
  if (!source) return;
  const now = new Date();
  const stale = (JSON.parse(source) as Item[]).filter(
    (item) => item.staleAfter !== null && item.staleAfter <= now.getTime(),
  );
  if (stale.length === 0) return;
  const query = `query EventScheduleRefresh { ${stale
    .map(
      (item, index) =>
        `e${index}: event(id: ${JSON.stringify(item.id)}, idType: ID) { ${EVENT_OCCURRENCE_GRAPHQL_FIELDS} }`,
    )
    .join(' ')} }`;
  try {
    const response = await fetch(GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    const payload = (await response.json()) as { data?: Record<string, Partial<Item> | null> };
    if (!response.ok || !payload.data) return;
    stale.forEach((item, index) => {
      const live = payload.data?.[`e${index}`];
      if (live) apply({ ...item, ...live }, now);
    });
    document.dispatchEvent(new CustomEvent('ojl:events-refreshed'));
  } catch {
    // 通信できないときはビルド時の表示を残します
  }
};
