/** トップのヒーロー左下の季節表示。表示時と、タブへ戻ったときに日本時間の今日で書き直します */
import { seasonLabel } from '../lib/content/sekki';

export const initSeason = () => {
  const label = document.querySelector<HTMLElement>('[data-season]');
  if (!label) return;
  const update = () => {
    const text = seasonLabel(new Date());
    if (label.textContent !== text) label.textContent = text;
    label.classList.add('is-ready');
  };
  update();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') update();
  });
};
