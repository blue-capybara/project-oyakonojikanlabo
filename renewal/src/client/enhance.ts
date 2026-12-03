/**
 * 記事本文（.wp-content）の初期化。公開版・プレビュー版の両方で、本文を表示した後に1回呼びます。
 *
 * 本文中のscriptはここでは実行しません。公開版ではブラウザーが静的HTMLのscriptを通常どおり実行し、
 * プレビュー版では activateScripts（activateScripts.ts）が1回だけ実行します。
 * そのため、記事自身のscriptが担う処理（[data-okjl-campaign-root] の描画、コピーボタン等）は
 * ここで重ねて行いません。
 */
import { addUtmToLinkUrl } from '../../../src/utils/utm';

const ENHANCED = 'ojlEnhanced';

interface CampaignAsset {
  src?: string;
  width?: number;
  height?: number;
}
interface CampaignItem {
  id?: string;
  title?: string;
  href?: string;
  target?: string;
  sites?: string[];
  placements?: string[];
  priority?: number;
  startAt?: string | null;
  endAt?: string | null;
  alt?: string;
  assets?: { desktop?: CampaignAsset; mobile?: CampaignAsset };
  tracking?: { campaign?: string };
}

export const CAMPAIGNS_JSON_URL =
  'https://cms.oyakonojikanlabo.jp/wp-content/uploads/okjl-campaigns/v1/campaigns.json';
/** 既存のReact版と同じ既定値。リニューアル版のサイト識別子は未決事項です。 */
const DEFAULT_SITE = 'react';
const DEFAULT_PLACEMENT = 'global_header';

const parseDate = (value: string | null | undefined, fallback: number) => {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const selectCampaign = (
  items: CampaignItem[],
  site: string,
  placement: string,
  now = Date.now(),
) =>
  items
    .filter((item) => item.href && item.assets?.desktop?.src)
    .filter((item) => {
      const sites = item.sites?.length ? item.sites : ['all'];
      const placements = item.placements?.length ? item.placements : [DEFAULT_PLACEMENT];
      return (
        (sites.includes('all') || sites.includes(site)) &&
        placements.includes(placement) &&
        now >= parseDate(item.startAt, 0) &&
        now <= parseDate(item.endAt, Infinity)
      );
    })
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))[0];

const renderCampaignSlot = (slot: HTMLElement, item: CampaignItem | undefined) => {
  slot.textContent = '';
  if (!item?.href || !item.assets?.desktop?.src) {
    slot.hidden = true;
    return;
  }
  const link = document.createElement('a');
  const picture = document.createElement('picture');
  const image = document.createElement('img');
  slot.hidden = false;
  slot.classList.add('okjl-campaign-banner');
  slot.dataset.campaignId = item.id || '';
  if (item.tracking?.campaign) slot.dataset.trackingCampaign = item.tracking.campaign;
  link.className = 'okjl-campaign-banner__link';
  link.href = addUtmToLinkUrl(item.href);
  if (item.target === '_blank') {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  picture.className = 'okjl-campaign-banner__picture';
  if (item.assets.mobile?.src) {
    const source = document.createElement('source');
    source.media = '(max-width: 767px)';
    source.srcset = item.assets.mobile.src;
    picture.appendChild(source);
  }
  image.className = 'okjl-campaign-banner__image';
  image.src = item.assets.desktop.src;
  image.alt = item.alt || item.title || '';
  image.loading = 'lazy';
  image.decoding = 'async';
  const { width, height } = item.assets.desktop;
  if (width && height) {
    image.width = Math.round(width);
    image.height = Math.round(height);
  }
  picture.appendChild(image);
  link.appendChild(picture);
  slot.appendChild(link);
};

const initCampaignSlots = (root: HTMLElement) => {
  const slots = Array.from(root.querySelectorAll<HTMLElement>('[data-okjl-campaign-slot]'));
  if (slots.length === 0) return;
  const bucket = Math.floor(Date.now() / (5 * 60 * 1000));
  fetch(`${CAMPAIGNS_JSON_URL}?v=${bucket}`, { cache: 'no-cache' })
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null)
    .then((payload: { items?: CampaignItem[] } | null) => {
      const items = Array.isArray(payload?.items) ? payload.items : [];
      slots.forEach((slot) => {
        const site = slot.dataset.site?.trim() || DEFAULT_SITE;
        const placement = slot.dataset.placement?.trim() || DEFAULT_PLACEMENT;
        renderCampaignSlot(slot, selectCampaign(items, site, placement));
      });
    });
};

const isInteractive = (element: Element | null) =>
  !!element?.closest('a, button, input, select, textarea, label, summary');

/** Arkheのリンクボックス：箱全体のクリック・キー操作で中のリンクへ移動します。 */
const activateLinkBox = (event: Event) => {
  const target = event.target as Element | null;
  if (!target || isInteractive(target)) return false;
  // 現在のArkheは値なしの data-arkb-linkbox・data-arkb-link を出力します（旧形式の値="1"にも一致）。
  const box = target.closest<HTMLElement>('[data-arkb-linkbox]');
  const link = box?.querySelector<HTMLAnchorElement>('a[data-arkb-link][href]');
  if (!link) return false;
  event.preventDefault();
  const href = link.dataset.utmPropagation === 'off' ? link.href : addUtmToLinkUrl(link.href);
  if (link.target === '_blank') window.open(href, '_blank', 'noopener,noreferrer');
  else window.location.assign(href);
  return true;
};

/**
 * Arkheは箱全体を1つのリンクとして扱い、内側の <a aria-hidden="true"> は重複を避けるための隠しリンクです。
 * 隠しリンクがTabで止まる（読み上げは空）のを防ぐため、Tab順から外し、箱にリンクの役割とフォーカスを持たせます。
 * 箱の名前は中のテキスト（題名など）になります。見出しテキスト付きの通常リンク（ブログカード）は変更しません。
 */
const normalizeLinkBoxes = (root: HTMLElement) =>
  root
    .querySelectorAll<HTMLAnchorElement>(
      '[data-arkb-linkbox] a[data-arkb-link][aria-hidden="true"]',
    )
    .forEach((link) => {
      const box = link.closest<HTMLElement>('[data-arkb-linkbox]')!;
      link.tabIndex = -1;
      if (!box.hasAttribute('role')) box.setAttribute('role', 'link');
      if (!box.hasAttribute('tabindex')) box.tabIndex = 0;
    });

export const enhanceWpContent = (root: HTMLElement) => {
  if (root.dataset[ENHANCED] === 'true') return;
  root.dataset[ENHANCED] = 'true';
  normalizeLinkBoxes(root);
  root.addEventListener('click', activateLinkBox);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') activateLinkBox(event);
  });
  initCampaignSlots(root);
};

export const enhanceAllWpContent = (scope: ParentNode = document) =>
  scope.querySelectorAll<HTMLElement>('.wp-content').forEach(enhanceWpContent);
