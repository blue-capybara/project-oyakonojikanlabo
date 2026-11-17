/**
 * イベントの日付・開催状態・申し込みの表示。トップ・一覧・詳細と、ビルド後の表示更新（client/eventRefresh.ts）で共用します。
 *
 * 開催状態と申し込みの可否は、既存の eventSchedule（CMSが計算した computedScheduleStatus・
 * currentOccurrence・nextOccurrence・reservationOccurrences）と、React版の詳細ページと同じ条件で決めます。
 * ここで加えているのは表示の組み立てだけです。
 * - 期間開催（毎週の曜日指定で、開始日と終了日があるもの）は、開始日だけでなく会期を表示します。
 *   CMSは「今この時間に開いている回」だけを current とするため、会期中の休館日や開館前の時間帯は
 *   upcoming になります。一覧で会期中の展示が「開催予定」に見えないよう、会期内の日は「開催中」と表示します。
 * - 時間の登録がない日程に、終日や開催時間を補いません。
 */
import {
  compactOccurrences,
  getDisplayOccurrence,
  isEventScheduleReservable,
  normalizeEventScheduleStatus,
  type EventOccurrence,
  type EventScheduleFields,
  type EventScheduleStatus,
} from '../../../../src/lib/eventSchedule.ts';

export interface EventSlot {
  /** YYYY-MM-DD */
  date: string;
  startTime?: string | null;
  endTime?: string | null;
}

export interface EventRecurrence {
  rangeStart?: string | null;
  rangeEnd?: string | null;
  /** mon〜sun */
  daysOfWeek?: string[];
  timeStart?: string | null;
  timeEnd?: string | null;
  monthlyPattern?: string | null;
  monthlyDay?: number | null;
  monthlyOrdinal?: string | null;
  monthlyWeekday?: string | null;
  excludedDates?: string[];
  additionalDates?: EventSlot[];
}

/** 日程の表示に使う項目。scheduleMode・recurrence・singleSlots は時間がたっても変わらない登録内容です。 */
export interface EventScheduleSource extends EventScheduleFields {
  scheduleMode?: string | null;
  recurrence?: EventRecurrence | null;
  singleSlots?: EventSlot[];
}

export interface EventReservationSource extends EventScheduleSource {
  path: string;
  /** null（未設定）は受付停止として扱いません（React版と同じ） */
  reservationOpen?: boolean | null;
  reservationUrl?: string | null;
}

export interface DayLabel {
  iso: string;
  year: number;
  month: number;
  day: number;
  weekday: string;
}

export interface EventDateModel {
  kind: 'single' | 'period' | 'multi' | 'undated' | 'none';
  lead?: string;
  start?: DayLabel;
  end?: DayLabel;
  time?: string;
  note?: string;
}

export interface EventBadge {
  label: string;
  tone: 'green' | 'pink' | 'outline' | 'yellow';
}

export type ReservationState =
  | { open: true; href: string; external: boolean }
  | { open: false; label: string };

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  weekday: 'short',
  timeZone: 'Asia/Tokyo',
});
const TOKYO_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tokyo',
});
const WEEK_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const WEEK_LABELS: Record<string, string> = {
  mon: '月',
  tue: '火',
  wed: '水',
  thu: '木',
  fri: '金',
  sat: '土',
  sun: '日',
};

/** 日本時間の日付（YYYY-MM-DD） */
export const tokyoDate = (now: Date) => TOKYO_DATE_FORMATTER.format(now);

/** CMSの日付（2026-10-30 や 2026-10-30T00:00:00+00:00）は、入力された日付の部分だけを使います。 */
export const toDay = (value?: string | null): DayLabel | null => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${iso}T12:00:00+09:00`);
  if (Number.isNaN(date.getTime())) return null;
  return {
    iso,
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    weekday: WEEKDAY_FORMATTER.format(date),
  };
};

const hm = (value?: string | null) => (value ? value.trim().slice(0, 5) : '');
/** formatEventOccurrence と同じ書き方（開始〜終了、開始〜、〜終了） */
export const timeRange = (start?: string | null, end?: string | null) => {
  const from = hm(start);
  const to = hm(end);
  return from ? `${from}〜${to}` : to ? `〜${to}` : '';
};
const occurrenceTime = (occurrence?: EventOccurrence | null) =>
  timeRange(occurrence?.startTime, occurrence?.endTime);

const weekdaysLabel = (days?: string[]) => {
  const list = WEEK_ORDER.filter((day) => days?.includes(day));
  return list.length > 0 && list.length < 7 ? list.map((day) => WEEK_LABELS[day]).join('・') : '';
};

/** 期間開催：毎週の曜日指定で、終了日が開始日より後のもの（原画展など） */
export const isPeriodEvent = (event: EventScheduleSource) => {
  const start = toDay(event.recurrence?.rangeStart);
  const end = toDay(event.recurrence?.rangeEnd);
  return event.scheduleMode === 'weekly' && Boolean(start && end && end.iso > start.iso);
};

/** 繰り返しの説明（詳細の開催情報用）。例：毎週木曜、隔週水曜、毎月第4土曜、毎月15日 */
export const recurrenceLabel = (event: EventScheduleSource) => {
  const recurrence = event.recurrence;
  if (!recurrence) return '';
  if (event.scheduleMode === 'weekly' || event.scheduleMode === 'biweekly') {
    const prefix = event.scheduleMode === 'weekly' ? '毎週' : '隔週';
    if (recurrence.daysOfWeek?.length === 7) return event.scheduleMode === 'weekly' ? '毎日' : '';
    const days = weekdaysLabel(recurrence.daysOfWeek);
    return days ? `${prefix}${days}曜` : '';
  }
  if (event.scheduleMode === 'monthly') {
    if (recurrence.monthlyPattern === 'day_of_month' && recurrence.monthlyDay)
      return `毎月${recurrence.monthlyDay}日`;
    const weekday = WEEK_LABELS[recurrence.monthlyWeekday ?? ''];
    if (recurrence.monthlyOrdinal && weekday)
      return `毎月第${recurrence.monthlyOrdinal}${weekday}曜`;
  }
  return '';
};

const slotTimesOn = (slots: EventSlot[], iso: string) =>
  [
    ...new Set(
      slots
        .filter((slot) => slot.date === iso)
        .map((slot) => timeRange(slot.startTime, slot.endTime))
        .filter(Boolean),
    ),
  ].join('／');

/** 一覧・詳細の大きな日付の内容を決めます。 */
export const buildEventDate = (event: EventScheduleSource): EventDateModel => {
  const status = normalizeEventScheduleStatus(event.computedScheduleStatus);
  const display = getDisplayOccurrence(event);
  const nextLead = display && display === event.nextOccurrence ? '次回開催' : undefined;

  if (event.scheduleMode && event.scheduleMode !== 'single') {
    const recurrence = event.recurrence ?? {};
    const start = toDay(recurrence.rangeStart);
    const end = toDay(recurrence.rangeEnd);
    const time = timeRange(recurrence.timeStart, recurrence.timeEnd);
    if (start && end && start.iso === end.iso)
      return { kind: 'single', start, time: time || occurrenceTime(display) };
    if (start && end && isPeriodEvent(event)) {
      const days = weekdaysLabel(recurrence.daysOfWeek);
      return { kind: 'period', start, end, time, note: days ? `${days}に開催` : undefined };
    }
    if (status === 'past' && start && end)
      return { kind: 'period', start, end, time, note: recurrenceLabel(event) || undefined };
    const day = toDay(display?.date);
    if (day) {
      const hasMore =
        compactOccurrences(event.reservationOccurrences).some((item) => item.date > day.iso) ||
        !end ||
        end.iso > day.iso;
      return {
        kind: 'multi',
        lead: nextLead,
        start: day,
        time: occurrenceTime(display) || time,
        note: hasMore ? 'ほかの日程あり' : undefined,
      };
    }
  } else {
    const slots = (event.singleSlots ?? []).filter((slot) => toDay(slot.date));
    const dates = [...new Set(slots.map((slot) => slot.date))].sort();
    if (dates.length === 1)
      return { kind: 'single', start: toDay(dates[0])!, time: slotTimesOn(slots, dates[0]) };
    if (dates.length > 1) {
      const day = status !== 'past' ? toDay(display?.date) : null;
      if (day) {
        const hasMore = dates.some((date) => date > day.iso);
        return {
          kind: 'multi',
          lead: nextLead,
          start: day,
          time: slotTimesOn(slots, day.iso) || occurrenceTime(display),
          note: hasMore ? 'ほかの日程あり' : undefined,
        };
      }
      // 終了した複数日程：「次回開催」とは書かず、初日とほかの日数を示します
      return { kind: 'multi', start: toDay(dates[0])!, note: `ほか${dates.length - 1}日` };
    }
  }
  if (status === 'undated') return { kind: 'undated', lead: '開催予定' };
  const day = toDay(display?.date);
  if (day) return { kind: 'single', start: day, time: occurrenceTime(display) };
  return { kind: 'none' };
};

/** 開催状態。CMSの判定に、期間開催の会期中だけ「開催中」を加えます（冒頭の説明を参照）。 */
export const eventStatus = (event: EventScheduleSource, now: Date): EventScheduleStatus => {
  const status = normalizeEventScheduleStatus(event.computedScheduleStatus);
  if (status === 'upcoming' && isPeriodEvent(event)) {
    const today = tokyoDate(now);
    if (
      today >= toDay(event.recurrence?.rangeStart)!.iso &&
      today <= toDay(event.recurrence?.rangeEnd)!.iso
    )
      return 'current';
  }
  return status;
};

export const STATUS_BADGES: Record<EventScheduleStatus, EventBadge> = {
  current: { label: '開催中', tone: 'pink' },
  upcoming: { label: '開催予定', tone: 'yellow' },
  undated: { label: '日程調整中', tone: 'outline' },
  past: { label: '開催終了', tone: 'outline' },
};

/**
 * 申し込みの状態。React版の詳細ページ（EventDetailPage.tsx）と同じ条件と文言です。
 * 受付停止（reservationOpen が false）または予約できる日程がなければ受け付けません。
 * 申し込み先は、予約先URLの登録があればそれを、なければこのサイトの予約ページ（/event/<slug>/reserve）を使います。
 */
export const reservationState = (event: EventReservationSource): ReservationState => {
  const status = normalizeEventScheduleStatus(event.computedScheduleStatus);
  const reservable = isEventScheduleReservable(event);
  if (event.reservationOpen === false || !reservable) {
    const label =
      status === 'undated'
        ? '開催予定・日程調整中'
        : status === 'upcoming' && event.reservationOpen !== false && !reservable
          ? '予約受付前'
          : '申込終了';
    return { open: false, label };
  }
  const url = event.reservationUrl?.trim();
  if (url) return { open: true, href: url, external: /^https?:\/\//i.test(url) };
  return { open: true, href: `${event.path}/reserve`, external: false };
};

/** トップのイベント欄のバッジ（1つだけ表示）。一覧・詳細と同じ状態判定を使います。 */
export const eventBadge = (event: EventReservationSource, now: Date): EventBadge => {
  const status = eventStatus(event, now);
  if (status === 'past' || status === 'current') return STATUS_BADGES[status];
  if (reservationState(event).open) return { label: '予約受付中', tone: 'green' };
  return STATUS_BADGES[status];
};

export const isPastEvent = (event: EventScheduleFields) =>
  normalizeEventScheduleStatus(event.computedScheduleStatus) === 'past';

export const fullDayText = (day: DayLabel, withYear = true) =>
  `${withYear ? `${day.year}年` : ''}${day.month}月${day.day}日（${day.weekday}）`;

/** 1行の日付（トップのカード、ほかのイベント、読み上げ用） */
export const eventDateText = (model: EventDateModel) => {
  if (model.kind === 'undated') return '開催予定・日程調整中';
  if (!model.start) return '';
  const date =
    model.kind === 'period' && model.end
      ? `${fullDayText(model.start)}〜${fullDayText(model.end, model.end.year !== model.start.year)}`
      : fullDayText(model.start);
  return [model.lead, `${date}${model.time ? ` ${model.time}` : ''}`, model.note]
    .filter(Boolean)
    .join(' ');
};

/** 表示内容が変わる最も早い時刻（ミリ秒）。これを過ぎたページは、ブラウザーでCMSの最新の判定を取り直します。 */
export const staleAfter = (event: EventScheduleSource): number | null => {
  const times = [
    event.currentOccurrence?.endsAt,
    event.nextOccurrence?.startsAt,
    compactOccurrences(event.reservationOccurrences)[0]?.endsAt,
  ];
  if (isPeriodEvent(event)) {
    times.push(`${toDay(event.recurrence?.rangeStart)!.iso}T00:00:00+09:00`);
    const end = new Date(`${toDay(event.recurrence?.rangeEnd)!.iso}T00:00:00+09:00`);
    end.setUTCDate(end.getUTCDate() + 1);
    times.push(end.toISOString());
  }
  const values = times
    .map((value) => (value ? Date.parse(value) : NaN))
    .filter((value) => !Number.isNaN(value));
  return values.length > 0 ? Math.min(...values) : null;
};

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );

const dayHtml = (day: DayLabel, withYear: boolean) =>
  `<time datetime="${day.iso}">${withYear ? `<span class="ev-date__y">${day.year}年</span>` : ''}${day.month}/${day.day}<span class="ev-date__wd">（${day.weekday}）</span></time>`;

/** 大きな日付のHTML。Astroのページとブラウザーでの更新で同じものを使います。 */
export const eventDateHtml = (model: EventDateModel) => {
  if (model.kind === 'none') return '';
  const text = `<span class="visually-hidden">${escapeHtml(eventDateText(model))}</span>`;
  if (model.kind === 'undated' || !model.start) {
    return `${text}<span class="ev-date__visual" aria-hidden="true"><span class="ev-date__lead">開催予定</span><span class="ev-date__main ev-date__main--text">日程調整中</span></span>`;
  }
  const crossYear = Boolean(model.end && model.end.year !== model.start.year);
  const main = model.end
    ? `<span class="ev-date__part">${dayHtml(model.start, crossYear)}</span><span class="ev-date__part">〜${dayHtml(model.end, crossYear)}</span>`
    : `<span class="ev-date__part">${dayHtml(model.start, false)}</span>`;
  return [
    text,
    '<span class="ev-date__visual" aria-hidden="true">',
    model.lead ? `<span class="ev-date__lead">${escapeHtml(model.lead)}</span>` : '',
    crossYear ? '' : `<span class="ev-date__year">${model.start.year}年</span>`,
    `<span class="ev-date__main">${main}</span>`,
    model.time ? `<span class="ev-date__time">${escapeHtml(model.time)}</span>` : '',
    model.note ? `<span class="ev-date__note">${escapeHtml(model.note)}</span>` : '',
    '</span>',
  ].join('');
};

const pill = (badge: EventBadge) =>
  `<span class="pill pill--small pill--${badge.tone}">${escapeHtml(badge.label)}</span>`;

/** 開催状態と、受付中のときだけ「予約受付中」。開催状態から受付状態を推測しません。 */
export const eventBadgesHtml = (event: EventReservationSource, now: Date) =>
  pill(STATUS_BADGES[eventStatus(event, now)]) +
  (reservationState(event).open ? pill({ label: '予約受付中', tone: 'green' }) : '');

/** 予約ボタンのリンク。本文と画面下部の固定ボタンで同じ文言・リンク先・target・rel を使います。 */
const reservationLinkHtml = (state: Extract<ReservationState, { open: true }>, className: string) =>
  `<a class="${className}" href="${escapeHtml(state.href)}"${state.external ? ' target="_blank" rel="noopener noreferrer"' : ''}>予約する${state.external ? '<span class="visually-hidden">（新しいタブで開きます）</span>' : ''}</a>`;

/** 申し込みボタン、または受け付けていない理由。受け付けていないときはボタンの形にしません。 */
export const reservationHtml = (state: ReservationState) =>
  state.open
    ? `${reservationLinkHtml(state, 'ev-cta')}${state.external ? '<p class="ev-cta-note">外部サイトの申し込みフォームが新しいタブで開きます。</p>' : ''}`
    : `<p class="ev-cta-closed">${escapeHtml(state.label)}</p>`;

/** スマートフォンの画面下部に固定する予約ボタン。受け付けていないときは空（固定帯ごと非表示にします）。 */
export const reservationStickyHtml = (state: ReservationState) =>
  state.open
    ? `${reservationLinkHtml(state, 'ev-cta ev-sticky__button')}${state.external ? '<span class="ev-sticky__note">外部の予約フォームが開きます</span>' : ''}`
    : '';

/**
 * 詳細の開催情報欄の「日時」。登録されている日程だけを並べ、繰り返しの開催日を計算して列挙はしません。
 * today（日本時間の日付）より前の「開催しない日」は省きます。
 */
export const scheduleLines = (event: EventScheduleSource, today: string): string[] => {
  const model = buildEventDate(event);
  if (model.kind === 'undated') return ['開催予定・日程調整中'];
  if (!event.scheduleMode || event.scheduleMode === 'single') {
    const slots = (event.singleSlots ?? []).filter((slot) => toDay(slot.date));
    const dates = [...new Set(slots.map((slot) => slot.date))].sort();
    if (dates.length === 0)
      return model.start ? [eventDateText({ ...model, lead: undefined, note: undefined })] : [];
    return dates.map((date) => {
      const times = slotTimesOn(slots, date);
      return `${fullDayText(toDay(date)!)}${times ? ` ${times}` : ''}`;
    });
  }
  const recurrence = event.recurrence ?? {};
  const start = toDay(recurrence.rangeStart);
  const end = toDay(recurrence.rangeEnd);
  const lines: string[] = [];
  if (start && end && start.iso === end.iso) {
    lines.push(eventDateText({ kind: 'single', start, time: model.time }));
  } else {
    if (start)
      lines.push(`${fullDayText(start)}〜${end ? fullDayText(end, end.year !== start.year) : ''}`);
    const rule = recurrenceLabel(event);
    const time = timeRange(recurrence.timeStart, recurrence.timeEnd);
    if (rule || time) lines.push([rule, time].filter(Boolean).join(' '));
  }
  const extra = (recurrence.additionalDates ?? []).map((slot) => {
    const time = timeRange(slot.startTime, slot.endTime);
    return `${fullDayText(toDay(slot.date)!, false)}${time ? ` ${time}` : ''}`;
  });
  if (extra.length > 0) lines.push(`追加の開催日：${extra.join('、')}`);
  const excluded = (recurrence.excludedDates ?? []).filter((date) => date >= today).sort();
  if (excluded.length > 0)
    lines.push(
      `開催しない日：${excluded.map((date) => fullDayText(toDay(date)!, false)).join('、')}`,
    );
  return lines;
};
