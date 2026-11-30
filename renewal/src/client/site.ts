/** 全ページ共通の初期化（公開版）。既存のUTM引き継ぎ処理をそのまま使います。 */
import { captureLpUtmFromUrl, installUtmLinkHandler, saveUtmFromUrl } from '../../../src/utils/utm';
import { enhanceAllWpContent } from './enhance';

/** スマートフォン・タブレットの表示（components.css の max-width: 899px と同じ境目）。PCではナビを常に表示し、ボタン自体が非表示です */
const COMPACT = matchMedia('(max-width: 899px)');
/** ヘッダーを隠す・出すまでに、同じ向きへ続けてスクロールする量（px）。小さな揺れで出入りしないようにします */
const HIDE_AFTER = 24;
// 読み返すための少しの上スクロールでは出さないよう、出すほうを大きくしています
const SHOW_AFTER = 48;

/**
 * SPのヘッダー：全画面メニューの開閉と、スクロールの向きによる表示・非表示。
 * - メニューを開いている間は、背景のスクロールを止め（html.is-menu-locked）、ヘッダー以外を inert にして操作・読み上げの対象から外します。
 * - 閉じるときは、ボタン・Escapeで閉じたときだけボタンへフォーカスを戻します（メニューのリンクを選んだときは移動先に任せます）。
 * - 下へ HIDE_AFTER 以上進むと隠し（is-hidden）、上へ SHOW_AFTER 以上戻すか、最上部付近に来ると出します。
 *   キーボードで操作中（ヘッダー内に :focus-visible）は隠さず、隠れているヘッダーにフォーカスが入ったら出します。
 */
const initHeader = () => {
  const header = document.querySelector<HTMLElement>('.site-header');
  const button = header?.querySelector<HTMLButtonElement>('.site-menu-button');
  const nav = header?.querySelector<HTMLElement>('.site-nav');
  if (!header || !button || !nav) return;

  let hidden = false;
  const setHidden = (next: boolean) => {
    hidden = next;
    header.classList.toggle('is-hidden', next);
  };

  // ヘッダーの外側（本文・フッターなど）で、メニューを開くときに inert にした要素。元から inert のものは触りません
  let inerted: HTMLElement[] = [];
  const isOpen = () => header.classList.contains('is-menu-open');
  const setOpen = (open: boolean, returnFocus = false) => {
    if (open === isOpen()) return;
    header.classList.toggle('is-menu-open', open);
    button.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('is-menu-locked', open);
    if (open) {
      setHidden(false);
      for (
        let element: HTMLElement = header;
        element !== document.body && element.parentElement;
        element = element.parentElement
      ) {
        for (const sibling of element.parentElement.children) {
          if (sibling === element || !(sibling instanceof HTMLElement) || sibling.inert) continue;
          sibling.inert = true;
          inerted.push(sibling);
        }
      }
      // sticky のヘッダー内の要素は、フォーカスでページの先頭へスクロールされることがあるため、位置を動かさずに移します
      nav.querySelector('a')?.focus({ preventScroll: true });
    } else {
      inerted.forEach((element) => (element.inert = false));
      inerted = [];
      if (returnFocus) button.focus({ preventScroll: true });
    }
  };

  button.addEventListener('click', () => setOpen(!isOpen(), true));
  // メニュー下部の「閉じる」も、左上のボタンと同じく閉じてボタンへフォーカスを戻します
  nav.querySelector('.site-nav__close')?.addEventListener('click', () => setOpen(false, true));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) setOpen(false, true);
  });
  // スクロールの固定を先に解くため、移動（ページ内リンクを含む）より前に閉じます
  nav.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) setOpen(false);
  });
  // 戻る・進む（ページのキャッシュからの復元を含む）や、PCの幅に変わったときに、開いたまま・隠れたままにしません
  const reset = () => {
    setOpen(false);
    setHidden(false);
  };
  addEventListener('pageshow', (event) => event.persisted && reset());
  addEventListener('popstate', reset);
  COMPACT.addEventListener('change', reset);

  let lastY = Math.max(scrollY, 0);
  let anchorY = lastY;
  let direction = 0;
  let ticking = false;
  const update = () => {
    ticking = false;
    // iOS Safari の弾むスクロールで、範囲外の位置を逆向きの動きとして扱わないようにします
    const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
    if (!COMPACT.matches || isOpen()) {
      lastY = anchorY = y;
      return;
    }
    const step = Math.sign(y - lastY);
    if (step && step !== direction) {
      direction = step;
      anchorY = lastY;
    }
    lastY = y;
    const atTop = y <= header.offsetHeight;
    if (atTop) setHidden(false);
    else if (direction > 0 && y - anchorY >= HIDE_AFTER && !header.querySelector(':focus-visible'))
      setHidden(true);
    else if (direction < 0 && anchorY - y >= SHOW_AFTER) setHidden(false);
    // トップのヒーロー上のヘッダーの見た目。隠れていく途中では切り替えず、次に出るときに下層ページと同じ見た目にします
    if (atTop) header.classList.remove('is-solid');
    else if (!hidden) header.classList.add('is-solid');
  };
  addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    },
    { passive: true },
  );
  header.addEventListener('focusin', () => setHidden(false));
  update();
};

export const initSite = () => {
  initHeader();
  saveUtmFromUrl();
  captureLpUtmFromUrl();
  installUtmLinkHandler();
  enhanceAllWpContent();
};
