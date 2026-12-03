/**
 * イベント詳細の固定予約ボタン（767px以下）を、「ほかのイベント」に入ったところで下へ隠します。
 *
 * 境界は「ほかのイベント」の欄（なければフッター）の上端です。境界が帯の上端より上に来たら隠し、
 * 帯の上端より GAP だけ下まで戻ったら再表示します。その間は直前の状態のままにして、境界付近で表示が繰り返されないようにします。
 * スクロール量ではなく境界の位置で決めるため、途中の位置での再読み込みや「戻る」でスクロール位置が復元されたときも、
 * IntersectionObserver の最初の通知で正しい状態になります。
 *
 * ここで扱うのは位置による表示（is-away）だけです。受付状態（hidden。eventRefresh.ts）とメニュー（CSS）は
 * それぞれ別に帯を隠し、この処理が帯を再表示させることはありません。
 */
const GAP = 32;

export const initEventSticky = () => {
  const bar = document.querySelector<HTMLElement>('[data-event-sticky]');
  const boundary =
    document.querySelector<HTMLElement>('.ev-others') ??
    document.querySelector<HTMLElement>('.site-footer');
  if (!bar || !boundary) return;

  let away = false;
  // 帯の中にフォーカスがある間は隠さず、フォーカスが帯から出たあとに隠します（フォーカスを勝手に移さないため）
  let pendingAway = false;
  const setAway = (next: boolean) => {
    if (next && bar.contains(document.activeElement)) {
      pendingAway = true;
      return;
    }
    pendingAway = false;
    if (away === next) return;
    away = next;
    bar.classList.toggle('is-away', next);
    bar.inert = next;
  };
  bar.addEventListener('focusout', () => {
    requestAnimationFrame(() => {
      if (pendingAway && !bar.contains(document.activeElement)) setAway(true);
    });
  });

  let observers: IntersectionObserver[] = [];
  const watch = (bottomInset: number, onChange: (crossed: boolean) => void) => {
    const observer = new IntersectionObserver(
      ([entry]) =>
        onChange(
          entry.boundingClientRect.top < (entry.rootBounds?.bottom ?? innerHeight - bottomInset),
        ),
      { rootMargin: `0px 0px ${-bottomInset}px 0px`, threshold: [0, 1] },
    );
    observer.observe(boundary);
    return observer;
  };
  const observe = () => {
    // メニューを開いている間や受付終了で帯が表示されていないときは高さが0。直前の監視をそのまま使います
    const height = bar.offsetHeight;
    if (height === 0) return;
    document.documentElement.style.setProperty('--ev-sticky-height', `${height}px`);
    observers.forEach((observer) => observer.disconnect());
    observers = [
      watch(height, (crossed) => crossed && setAway(true)),
      watch(Math.max(height - GAP, 0), (crossed) => !crossed && setAway(false)),
    ];
  };
  // 補足文の折り返し・画面の回転・メニューを閉じたときなど、帯の高さが変わったら境界を測り直します
  new ResizeObserver(observe).observe(bar);
};
