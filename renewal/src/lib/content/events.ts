/** イベントの表示用ラベル。日程の判定は既存の eventSchedule をそのまま使います。 */
import {
  formatEventOccurrence,
  getDisplayOccurrence,
  isEventScheduleReservable,
  normalizeEventScheduleStatus,
  type EventScheduleFields,
} from '../../../../src/lib/eventSchedule.ts';

export interface EventBadge {
  label: string;
  tone: 'green' | 'pink' | 'outline' | 'yellow';
}

export const eventBadge = (
  event: EventScheduleFields & { reservationOpen?: boolean },
): EventBadge => {
  const status = normalizeEventScheduleStatus(event.computedScheduleStatus);
  if (status === 'past') return { label: '開催終了', tone: 'outline' };
  if (status === 'current') return { label: '会期中', tone: 'pink' };
  if (event.reservationOpen && isEventScheduleReservable(event))
    return { label: '予約受付中', tone: 'green' };
  return { label: '開催予定', tone: 'yellow' };
};

export const eventDateLabel = (event: EventScheduleFields) =>
  formatEventOccurrence(getDisplayOccurrence(event)).fullLabel;

export const isPastEvent = (event: EventScheduleFields) =>
  normalizeEventScheduleStatus(event.computedScheduleStatus) === 'past';
