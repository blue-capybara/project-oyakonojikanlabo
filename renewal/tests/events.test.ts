/**
 * イベントの日付・状態・申し込み表示（src/lib/content/events.ts）。
 * 現在時刻は固定し、日付の境界は日本時間で確かめます。実データにない形（年をまたぐ期間・時間のない単日・
 * 予約先URLのないイベントなど）はここで補っています。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildEventDate,
  eventDateHtml,
  eventDateText,
  eventStatus,
  reservationHtml,
  reservationState,
  reservationStickyHtml,
  scheduleLines,
  staleAfter,
  tokyoDate,
  type EventReservationSource,
} from '../src/lib/content/events.ts';

const occ = (date: string, startTime: string | null = null, endTime: string | null = null) => ({
  date,
  startTime,
  endTime,
  startsAt: `${date}T${startTime ?? '00:00'}:00+09:00`,
  endsAt: `${date}T${endTime ?? '23:59'}:59+09:00`,
  isAllDay: !startTime,
  source: 'recurring',
});
const base = (fields: Partial<EventReservationSource>): EventReservationSource => ({
  path: '/event/sample',
  ...fields,
});

test('単日：年・曜日・時間を表示し、時間がなければ補わない', () => {
  const event = base({
    scheduleMode: 'single',
    singleSlots: [{ date: '2026-11-18', startTime: '12:00:00', endTime: '15:30:00' }],
    computedScheduleStatus: 'upcoming',
  });
  assert.equal(eventDateText(buildEventDate(event)), '2026年11月18日（水） 12:00〜15:30');
  const noTime = base({
    scheduleMode: 'single',
    singleSlots: [{ date: '2026-11-18' }],
    computedScheduleStatus: 'upcoming',
  });
  assert.equal(eventDateText(buildEventDate(noTime)), '2026年11月18日（水）');
});

test('期間開催：開始日だけでなく会期と開催曜日を示し、年をまたぐときは両方の年を出す', () => {
  const period = base({
    scheduleMode: 'weekly',
    recurrence: {
      rangeStart: '2026-10-30',
      rangeEnd: '2026-11-29',
      daysOfWeek: ['wed', 'fri', 'sat', 'sun'],
    },
    computedScheduleStatus: 'upcoming',
    nextOccurrence: occ('2026-11-18'),
  });
  assert.equal(
    eventDateText(buildEventDate(period)),
    '2026年10月30日（金）〜11月29日（日） 水・金・土・日に開催',
  );
  const cross = base({
    scheduleMode: 'weekly',
    recurrence: {
      rangeStart: '2026-12-20',
      rangeEnd: '2027-01-10',
      daysOfWeek: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    },
    computedScheduleStatus: 'upcoming',
  });
  const model = buildEventDate(cross);
  assert.equal(eventDateText(model), '2026年12月20日（日）〜2027年1月10日（日）');
  const html = eventDateHtml(model);
  assert.match(html, /2026年<\/span>12\/20/);
  assert.match(html, /2027年<\/span>1\/10/);
  // 期間は「〜」の前で折り返せるよう、日付ごとにまとめます
  assert.equal(html.match(/class="ev-date__part"/g)?.length, 2);
});

test('期間開催の会期中は、休館日や開館前（CMSでは upcoming）でも「開催中」とする', () => {
  const period = base({
    scheduleMode: 'weekly',
    recurrence: { rangeStart: '2026-10-30', rangeEnd: '2026-11-29', daysOfWeek: ['wed'] },
    computedScheduleStatus: 'upcoming',
  });
  // 2026-11-17 00:30 JST（UTCでは前日）
  assert.equal(eventStatus(period, new Date('2026-11-16T15:30:00Z')), 'current');
  // 開幕前日の23:59 JST
  assert.equal(eventStatus(period, new Date('2026-10-29T14:59:00Z')), 'upcoming');
  assert.equal(tokyoDate(new Date('2026-10-29T15:00:00Z')), '2026-10-30');
  assert.equal(
    eventStatus({ ...period, computedScheduleStatus: 'past' }, new Date('2026-11-29T05:00:00Z')),
    'past',
  );
});

test('複数日程：次回開催を示し、連続した期間のようには見せない。終了後は「次回開催」と書かない', () => {
  const slots = [
    { date: '2026-05-09', startTime: '11:30' },
    { date: '2026-05-09', startTime: '14:00' },
    { date: '2026-05-16', startTime: '11:30' },
  ];
  const upcoming = base({
    scheduleMode: 'single',
    singleSlots: slots,
    computedScheduleStatus: 'upcoming',
    nextOccurrence: occ('2026-05-09', '11:30'),
  });
  const model = buildEventDate(upcoming);
  assert.equal(model.kind, 'multi');
  assert.equal(eventDateText(model), '次回開催 2026年5月9日（土） 11:30〜／14:00〜 ほかの日程あり');
  assert.equal(model.end, undefined);
  const past = base({ scheduleMode: 'single', singleSlots: slots, computedScheduleStatus: 'past' });
  assert.equal(eventDateText(buildEventDate(past)), '2026年5月9日（土） ほか1日');
});

test('繰り返し（終了日なし・毎月）：次回開催と繰り返しの説明。開催日を計算して列挙しない', () => {
  const monthly = base({
    scheduleMode: 'monthly',
    recurrence: {
      rangeStart: '2026-03-28',
      rangeEnd: '2030-04-27',
      timeStart: '18:00',
      timeEnd: '22:00',
      monthlyPattern: 'ordinal_weekday',
      monthlyOrdinal: '4',
      monthlyWeekday: 'sat',
      excludedDates: ['2026-09-26', '2026-12-26'],
    },
    computedScheduleStatus: 'upcoming',
    nextOccurrence: occ('2026-11-28', '18:00:00', '22:00:00'),
  });
  assert.equal(
    eventDateText(buildEventDate(monthly)),
    '次回開催 2026年11月28日（土） 18:00〜22:00 ほかの日程あり',
  );
  assert.deepEqual(scheduleLines(monthly, '2026-11-17'), [
    '2026年3月28日（土）〜2030年4月27日（土）',
    '毎月第4土曜 18:00〜22:00',
    '開催しない日：12月26日（土）',
  ]);
});

test('日程未定・日程データなし', () => {
  assert.equal(
    eventDateText(
      buildEventDate(base({ scheduleMode: 'weekly', computedScheduleStatus: 'undated' })),
    ),
    '開催予定・日程調整中',
  );
  assert.equal(buildEventDate(base({ computedScheduleStatus: 'past' })).kind, 'none');
});

test('申し込み：React版と同じ条件・文言・申し込み先の優先順位', () => {
  const reservable = {
    computedScheduleStatus: 'upcoming',
    reservationOccurrences: [occ('2026-12-02')],
  };
  assert.deepEqual(
    reservationState(
      base({ ...reservable, reservationOpen: true, reservationUrl: 'https://forms.gle/x' }),
    ),
    {
      open: true,
      href: 'https://forms.gle/x',
      external: true,
    },
  );
  // 予約先URLがなければ、このサイトの予約ページ。reservationOpen 未設定（null）は受付停止にしない
  assert.deepEqual(reservationState(base({ ...reservable, reservationOpen: null })), {
    open: true,
    href: '/event/sample/reserve',
    external: false,
  });
  assert.deepEqual(
    reservationState(
      base({ ...reservable, reservationOpen: false, reservationUrl: 'https://forms.gle/x' }),
    ),
    { open: false, label: '申込終了' },
  );
  // 予約できる日程が90日より先：予約受付前
  assert.deepEqual(
    reservationState(
      base({
        computedScheduleStatus: 'upcoming',
        reservationOccurrences: [],
        reservationOpen: true,
      }),
    ),
    { open: false, label: '予約受付前' },
  );
  assert.deepEqual(
    reservationState(base({ computedScheduleStatus: 'undated', reservationOpen: true })),
    { open: false, label: '開催予定・日程調整中' },
  );
  assert.deepEqual(
    reservationState(
      base({
        computedScheduleStatus: 'past',
        reservationOpen: true,
        reservationUrl: 'https://forms.gle/x',
      }),
    ),
    { open: false, label: '申込終了' },
  );
});

test('表示が変わる時刻（ビルド後の更新の基準）', () => {
  const event = base({
    scheduleMode: 'weekly',
    recurrence: { rangeStart: '2026-10-30', rangeEnd: '2026-11-29', daysOfWeek: ['wed'] },
    computedScheduleStatus: 'upcoming',
    nextOccurrence: occ('2026-11-18'),
    reservationOccurrences: [occ('2026-11-18')],
  });
  assert.equal(staleAfter(event), Date.parse('2026-10-30T00:00:00+09:00'));
  assert.equal(staleAfter(base({ computedScheduleStatus: 'past' })), null);
  const single = base({
    computedScheduleStatus: 'upcoming',
    nextOccurrence: occ('2026-11-18', '12:00'),
    reservationOccurrences: [occ('2026-11-18', '12:00', '15:30')],
  });
  assert.equal(staleAfter(single), Date.parse('2026-11-18T12:00:00+09:00'));
});

test('固定予約ボタン：本文と同じリンク（文言・リンク先・target・rel）で、受け付けていないときは出さない', () => {
  const link = (html: string) =>
    html.match(/<a [^>]*>予約する.*?<\/a>/)?.[0].replace(/class="[^"]*"/, '');
  const external = { open: true, href: 'https://forms.gle/x', external: true } as const;
  assert.equal(link(reservationStickyHtml(external)), link(reservationHtml(external)));
  // 補足はボタンの下（ボタンの後）
  assert.match(
    reservationStickyHtml(external),
    /<\/a><span class="ev-sticky__note">外部の予約フォームが開きます<\/span>$/,
  );
  assert.match(reservationStickyHtml(external), /target="_blank" rel="noopener noreferrer"/);
  const internal = { open: true, href: '/event/sample/reserve', external: false } as const;
  assert.equal(link(reservationStickyHtml(internal)), link(reservationHtml(internal)));
  assert.doesNotMatch(reservationStickyHtml(internal), /ev-sticky__note|target=/);
  for (const label of ['申込終了', '予約受付前', '開催予定・日程調整中']) {
    assert.equal(reservationStickyHtml({ open: false, label }), '');
  }
});
