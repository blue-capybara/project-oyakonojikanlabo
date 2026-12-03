/**
 * ローカル（local）専用：リンク先の状態を印で示します。確認サイト（review）・本番では読み込まれません。
 * 実装済みのページへのリンクには何も付けず、それ以外に「未実装」「URL未確定」などを付けます。
 * リンクの移動先は変えません（未実装のページへ進むと、404画面で状態を説明します）。
 */
import {
  classifyPath,
  internalPath,
  STATUS_LABELS,
  type Classification,
} from '../lib/review/routes';

const describe = (classification: Classification) =>
  [STATUS_LABELS[classification.status], classification.label, classification.note]
    .filter(Boolean)
    .join('：');

export const initReviewMarks = () => {
  const data = document.getElementById('review-implemented')?.textContent;
  if (!data) return;
  const implemented = new Set<string>(JSON.parse(data));
  const origin = location.origin;

  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    // Reactで動く部分（astro-island。お問い合わせフォームなど）は、描画前に属性を足すと不一致になるため対象外にします
    if (anchor.classList.contains('review-entry') || anchor.closest('.review-page, astro-island'))
      return;
    const path = internalPath(anchor.getAttribute('href') ?? '', origin);
    if (!path) return;
    const classification = classifyPath(path, implemented, anchor.dataset.provisional === 'true');
    anchor.dataset.reviewStatus = classification.status;
    if (classification.status === 'implemented') return;
    anchor.title = `確認用：${describe(classification)}`;
    const badge = document.createElement('span');
    badge.className = 'review-badge';
    badge.dataset.status = classification.status;
    badge.textContent = STATUS_LABELS[classification.status];
    anchor.append(badge);
  });

  // 404画面：開いたURLがリニューアル版でどの状態かを説明します。
  const note = document.getElementById('review-404-note');
  if (note) {
    const path = internalPath(location.pathname, origin) ?? location.pathname;
    const classification = classifyPath(path, implemented);
    note.textContent =
      classification.status === 'missing'
        ? `確認用：${path} はリニューアル版にありません。${classification.note ?? ''}`
        : `確認用：${path} は「${describe(classification)}」です。`;
    const link = document.createElement('a');
    link.href = '/review/';
    link.textContent = '現在確認できるページの一覧へ';
    note.append(' ', link);
    note.hidden = false;
  }
};
