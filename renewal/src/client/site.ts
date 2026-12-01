/** 全ページ共通の初期化（公開版）。既存のUTM引き継ぎ処理をそのまま使います。 */
import { captureLpUtmFromUrl, installUtmLinkHandler, saveUtmFromUrl } from '../../../src/utils/utm';
import { enhanceAllWpContent } from './enhance';

/** スマートフォン・タブレットの表示（components.css の max-width: 899px と同じ境目）。PCではナビを常に表示し、ボタン自体が非表示です */
const COMPACT = matchMedia('(max-width: 899px)');
/** ヘッダーを隠す・出すまでに、同じ向きへ続けてスクロールする量（px）。小さな揺れで出入りしないようにします */
const HIDE_AFTER = 24;
// 読み返すための少しの上スクロールでは出さないよう、出すほうを大きくしています
const SHOW_AFTER = 48;
/** ナビからトップのセクション（/#goods など）へ移るとき、遷移先のトップで滑らかにスクロールする先（sessionStorage） */
const SECTION_SCROLL_KEY = 'ojl-section-scroll';
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)');
/**
 * ヘッダーの操作をGTM（本番のみ出力）の dataLayer へ送ります。GTMのない確認環境・ローカルでは何もしません。
 * GTMは前のイベントの値を持ち越すため、使わないパラメータも毎回 undefined で上書きします。
 */
type NavEvent = 'navigation_click' | 'menu_open' | 'menu_close';
const track = (
  event: NavEvent,
  params: { nav_location: string; nav_item?: string; link_url?: string; close_method?: string },
) =>
  window.dataLayer?.push({
    event,
    nav_item: undefined,
    link_url: undefined,
    close_method: undefined,
    ...params,
  });
const readSession = (key: string) => {
  try {
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return value;
  } catch {
    return null;
  }
};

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

  // 利用者が明示的に閉じたときだけ menu_close を送ります（リンクの選択・戻る・幅の変化で閉じるときは送りません）
  const closeByUser = (closeMethod: string) => {
    setOpen(false, true);
    track('menu_close', { nav_location: 'sp_menu', close_method: closeMethod });
  };
  button.addEventListener('click', () => {
    if (isOpen()) return closeByUser('menu_button');
    setOpen(true, true);
    track('menu_open', { nav_location: 'sp_header' });
  });
  // メニュー下部の「閉じる」も、左上のボタンと同じく閉じてボタンへフォーカスを戻します
  nav
    .querySelector('.site-nav__close')
    ?.addEventListener('click', () => closeByUser('close_button'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) closeByUser('escape');
  });
  // ナビ・ロゴ・検索・ショップのクリック（Enterでの選択も click になります）。遷移は止めず、その場で送るだけです
  header.addEventListener('click', (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-nav-item]');
    if (!link) return;
    const inMenu = nav.contains(link);
    track('navigation_click', {
      nav_item: link.dataset.navItem,
      nav_location: !COMPACT.matches ? 'pc_header' : inMenu ? 'sp_menu' : 'sp_header',
      // クエリ（UTM処理が外部リンクに付ける utm_*・line_id など）は集計しやすいよう除きます
      link_url: link.origin + link.pathname + link.hash,
    });
  });
  /*
   * ナビからトップのセクションへのリンク（/#goods など。記事内の目次などは対象外）は、移動の過程が分かるよう滑らかにスクロールします。
   * - トップ上では、通常のページ内リンクのまま html に scroll-behavior: smooth を一時的に付けます（URL・フォーカスの扱いはブラウザーのまま）。
   * - 下層ページからは、トップを開いてセクションの少し手前から短く滑らかにスクロールします（URLは /#goods にそろえます）。
   *   キーボードで選んだときと、動きを減らす設定のときは、通常のリンク（/#goods へ直接移動）のままにします。
   * スクロールの固定を先に解くため、どのリンクでも移動より前にメニューを閉じます。
   */
  nav.addEventListener('click', (event) => {
    const link = (event.target as Element).closest('a');
    if (!link) return;
    setOpen(false);
    const toSection =
      link.origin === location.origin && link.pathname === '/' && link.hash.length > 1;
    // 修飾キー付き（新しいタブ・ウィンドウ、ダウンロードなど）や主ボタン以外のクリックは、ブラウザー標準のリンク操作に任せます
    const modified =
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
    if (!toSection || modified || REDUCED_MOTION.matches) return;
    if (location.pathname === '/') {
      document.documentElement.style.scrollBehavior = 'smooth';
      startAutoScroll();
      return;
    }
    if (event.detail === 0) return;
    try {
      sessionStorage.setItem(SECTION_SCROLL_KEY, link.hash);
    } catch {
      return;
    }
    event.preventDefault();
    location.assign('/');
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
  // ナビからの自動スクロール中は、ヘッダーを出したまま出し入れしません。スクロールが止まるか、利用者が操作したら通常に戻します
  let autoScrolling = false;
  let autoTimer = 0;
  let autoDone: ((interrupted: boolean) => void) | null = null;
  const endAutoScroll = (interrupted: boolean) => {
    if (!autoScrolling) return;
    autoScrolling = false;
    clearTimeout(autoTimer);
    document.documentElement.style.scrollBehavior = '';
    // 利用者が操作したら、進行中の滑らかなスクロールをその位置で止め、操作を優先します
    if (interrupted) scrollTo({ top: scrollY, behavior: 'instant' });
    direction = 0;
    const done = autoDone;
    autoDone = null;
    done?.(interrupted);
  };
  const armAutoScrollEnd = () => {
    clearTimeout(autoTimer);
    autoTimer = window.setTimeout(() => endAutoScroll(false), 200);
  };
  function startAutoScroll(onDone?: (interrupted: boolean) => void) {
    autoScrolling = true;
    autoDone = onDone ?? null;
    setHidden(false);
    armAutoScrollEnd();
  }
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) {
    addEventListener(type, () => endAutoScroll(true), { passive: true });
  }
  const update = () => {
    ticking = false;
    // iOS Safari の弾むスクロールで、範囲外の位置を逆向きの動きとして扱わないようにします
    const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
    const atTop = y <= header.offsetHeight;
    if (!COMPACT.matches || isOpen() || autoScrolling) {
      lastY = anchorY = y;
    } else {
      const step = Math.sign(y - lastY);
      if (step && step !== direction) {
        direction = step;
        anchorY = lastY;
      }
      lastY = y;
      if (atTop) setHidden(false);
      else if (
        direction > 0 &&
        y - anchorY >= HIDE_AFTER &&
        !header.querySelector(':focus-visible')
      )
        setHidden(true);
      else if (direction < 0 && anchorY - y >= SHOW_AFTER) setHidden(false);
    }
    // トップのヒーロー上のヘッダーの見た目。隠れていく途中では切り替えず、次に出るときに下層ページと同じ見た目にします
    if (atTop) header.classList.remove('is-solid');
    else if (!hidden) header.classList.add('is-solid');
  };
  addEventListener(
    'scroll',
    () => {
      if (autoScrolling) armAutoScrollEnd();
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    },
    { passive: true },
  );
  header.addEventListener('focusin', () => setHidden(false));
  update();

  /*
   * 下層ページのナビから来たとき：セクションの少し手前（画面の高さの6割）へ移り、そこから短く滑らかにスクロールします（戻る・再読み込みでは繰り返しません）。
   * トップの最上部からスクロールする方式は、到着まで長く感じられたため採用していません（2026-11-30 比較）。
   */
  const pending = readSession(SECTION_SCROLL_KEY);
  const target =
    pending && location.pathname === '/' && !location.hash
      ? document.getElementById(pending.slice(1))
      : null;
  if (target) {
    document.fonts.ready.then(() => {
      scrollTo(0, Math.max(0, target.getBoundingClientRect().top + scrollY - innerHeight * 0.6));
      const settle = (interrupted: boolean) => {
        // 読み込み中にURLのハッシュを変えるとブラウザーが即座にその位置へ移動するため、URLはスクロールの後で /#goods にします
        history.replaceState(history.state, '', pending);
        if (interrupted) return;
        // 画像の読み込みなどで位置がずれたときは、最後に位置を合わせます
        const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
        if (Math.abs(target.getBoundingClientRect().top - offset) > 4)
          target.scrollIntoView({ block: 'start' });
      };
      startAutoScroll(settle);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
};

export const initSite = () => {
  initHeader();
  saveUtmFromUrl();
  captureLpUtmFromUrl();
  installUtmLinkHandler();
  enhanceAllWpContent();
};
