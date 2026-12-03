/**
 * プレビュー専用：innerHTML で入れた本文のscriptは実行されないため、ここで1回だけ実行します。
 * 公開版では使いません（静的HTMLのscriptはブラウザーが実行するので、重複実行になります）。
 *
 * - JSON-LDなどデータ用のscriptは実行対象外です。
 * - 実行済みの印（data-ojl-activated）を付け、同じ要素を2回実行しません。
 * - 旧実装のShadow DOM・document Proxyは使いません。本文は通常のDOMにあるため、
 *   記事のscriptが document.querySelector で本文の要素を見つけられます。
 * - 読み込み完了後に登録された DOMContentLoaded / load の処理は、登録時にすぐ実行します。
 *   document全体へ疑似イベントを再送しないため、ほかの処理が二重に動きません。
 */
const EXECUTABLE_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module']);

export const isExecutableScript = (script: HTMLScriptElement) =>
  EXECUTABLE_TYPES.has((script.getAttribute('type') ?? '').trim().toLowerCase());

type Listener = EventListenerOrEventListenerObject;

const runLateReadyListener = (type: string, listener: Listener | null) => {
  if (!listener) return false;
  if (type !== 'DOMContentLoaded' && type !== 'load') return false;
  if (type === 'DOMContentLoaded' && document.readyState === 'loading') return false;
  if (type === 'load' && document.readyState !== 'complete') return false;
  const event = new Event(type);
  queueMicrotask(() =>
    typeof listener === 'function' ? listener.call(document, event) : listener.handleEvent(event),
  );
  return true;
};

/** 記事のscript実行中だけ、読み込み完了後の DOMContentLoaded 登録を即時実行に置き換えます。 */
const withLateReadyListeners = (run: () => void) => {
  const originalDocument = document.addEventListener;
  const originalWindow = window.addEventListener;
  document.addEventListener = function (
    this: Document,
    type: string,
    listener: Listener | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (!listener || runLateReadyListener(type, listener)) return;
    originalDocument.call(this, type, listener, options);
  } as typeof document.addEventListener;
  window.addEventListener = function (
    this: Window,
    type: string,
    listener: Listener | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (!listener || runLateReadyListener(type, listener)) return;
    originalWindow.call(this, type, listener, options);
  } as typeof window.addEventListener;
  try {
    run();
  } finally {
    document.addEventListener = originalDocument;
    window.addEventListener = originalWindow;
  }
};

const cloneScript = (original: HTMLScriptElement) => {
  const runnable = document.createElement('script');
  for (const attribute of Array.from(original.attributes))
    runnable.setAttribute(attribute.name, attribute.value);
  runnable.dataset.ojlActivated = 'true';
  runnable.textContent = original.textContent;
  return runnable;
};

/** root 内の未実行scriptを文書順に実行し、実行した数を返します。 */
export const activateScripts = (root: ParentNode) => {
  const scripts = Array.from(
    root.querySelectorAll<HTMLScriptElement>('script:not([data-ojl-activated])'),
  ).filter(isExecutableScript);
  for (const original of scripts) {
    const runnable = cloneScript(original);
    // インラインscriptは置き換えた時点で同期的に実行されます。外部scriptは非同期で読み込まれます。
    withLateReadyListeners(() => original.replaceWith(runnable));
  }
  return scripts.length;
};
