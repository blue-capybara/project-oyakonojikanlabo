/** 全ページ共通の初期化（公開版）。既存のUTM引き継ぎ処理をそのまま使います。 */
import { captureLpUtmFromUrl, installUtmLinkHandler, saveUtmFromUrl } from '../../../src/utils/utm';
import { enhanceAllWpContent } from './enhance';

/** SPのメニュー開閉。PCではナビを常に表示するため、ボタン自体が非表示です。 */
const initMenu = () => {
  const button = document.querySelector<HTMLButtonElement>('.site-menu-button');
  const header = button?.closest('.site-header');
  if (!button || !header) return;
  const setOpen = (open: boolean) => {
    header.classList.toggle('is-menu-open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (event) => event.key === 'Escape' && setOpen(false));
};

export const initSite = () => {
  initMenu();
  saveUtmFromUrl();
  captureLpUtmFromUrl();
  installUtmLinkHandler();
  enhanceAllWpContent();
};
