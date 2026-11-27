/**
 * トップのヒーロー左下の季節表示（「小雪のころ — 2026.11」）。閲覧時点の日本時間で、二十四節気と年月を決めます。
 *
 * 日付の情報源：国立天文台 暦計算室「暦要項」の「二十四節気および雑節」（年ごとのページ）。
 *   https://eco.mtk.nao.ac.jp/koyomi/yoko/2026/rekiyou262.html（年の部分を変えると各年のページ）
 * 対応年：2025〜2027年（2026-11-27 時点で公開されている年。2028年はまだ公開されていません）。
 * 追加方法：翌年の暦要項が公開されたら、SEKKI_DAYS にその年の24個の節入り日（月-日）を小寒から冬至の順に足します。
 *
 * 切り替えは節入り時刻ではなく、節入り日の日本時間0時です。表にない年は、誤った節気を出さないよう年月だけにします。
 */
const SEKKI_NAMES = [
  '小寒',
  '大寒',
  '立春',
  '雨水',
  '啓蟄',
  '春分',
  '清明',
  '穀雨',
  '立夏',
  '小満',
  '芒種',
  '夏至',
  '小暑',
  '大暑',
  '立秋',
  '処暑',
  '白露',
  '秋分',
  '寒露',
  '霜降',
  '立冬',
  '小雪',
  '大雪',
  '冬至',
] as const;

const SEKKI_DAYS: Record<number, readonly string[]> = {
  2025: [
    '01-05',
    '01-20',
    '02-03',
    '02-18',
    '03-05',
    '03-20',
    '04-04',
    '04-20',
    '05-05',
    '05-21',
    '06-05',
    '06-21',
    '07-07',
    '07-22',
    '08-07',
    '08-23',
    '09-07',
    '09-23',
    '10-08',
    '10-23',
    '11-07',
    '11-22',
    '12-07',
    '12-22',
  ],
  2026: [
    '01-05',
    '01-20',
    '02-04',
    '02-19',
    '03-05',
    '03-20',
    '04-05',
    '04-20',
    '05-05',
    '05-21',
    '06-06',
    '06-21',
    '07-07',
    '07-23',
    '08-07',
    '08-23',
    '09-07',
    '09-23',
    '10-08',
    '10-23',
    '11-07',
    '11-22',
    '12-07',
    '12-22',
  ],
  2027: [
    '01-05',
    '01-20',
    '02-04',
    '02-19',
    '03-06',
    '03-21',
    '04-05',
    '04-20',
    '05-06',
    '05-21',
    '06-06',
    '06-21',
    '07-07',
    '07-23',
    '08-08',
    '08-23',
    '09-08',
    '09-23',
    '10-08',
    '10-24',
    '11-08',
    '11-22',
    '12-07',
    '12-22',
  ],
};

/** 日本時間の年月日。日本は夏時間がないため、UTCに9時間足して数えます（端末のタイムゾーンに左右されません） */
const tokyoDate = (date: Date) => {
  const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const month = String(jst.getUTCMonth() + 1).padStart(2, '0');
  return {
    year: jst.getUTCFullYear(),
    month,
    monthDay: `${month}-${String(jst.getUTCDate()).padStart(2, '0')}`,
  };
};

/** その日の節気名。表にない年、または年初で前年の冬至が表にない場合は undefined */
const sekkiName = (date: Date): string | undefined => {
  const { year, monthDay } = tokyoDate(date);
  const days = SEKKI_DAYS[year];
  if (!days) return undefined;
  const index = days.findLastIndex((day) => day <= monthDay);
  if (index >= 0) return SEKKI_NAMES[index];
  // 小寒の前は前年の冬至を引き継ぎます
  return SEKKI_DAYS[year - 1] ? '冬至' : undefined;
};

export const seasonLabel = (date: Date): string => {
  const { year, month } = tokyoDate(date);
  const name = sekkiName(date);
  return name ? `${name}のころ — ${year}.${month}` : `${year}.${month}`;
};
