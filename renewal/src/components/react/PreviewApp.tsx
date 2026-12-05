/**
 * /preview/ の本体（ブラウザーだけで動くReactアイランド）。WordPressの「プレビュー」から開かれ、
 * 署名付きAPIで下書き・自動保存・予約投稿・連載・固定ページを取得し、公開版と同じ部品・CSSで表示します。
 * 公開ビルドを待たず、取得した内容はどこにも保存しません。
 * URLに署名トークンがあるため、本文のJavaScriptは実行しません（sanitizePreviewHtml）。
 */
import { useEffect, useRef, useState } from 'react';
import { enhanceWpContent } from '../../client/enhance';
import { PREVIEW_ENDPOINT, TITLE_SUFFIX } from '../../config/site';
import { buildArticleBodyHtml } from '../../lib/content/articleBody';
import { rewriteInternalLinks } from '../../lib/content/links';
import { escapeStyleText, scopeCustomCss } from '../../lib/content/scopeCss';
import {
  fetchPreview,
  localizePreviewLink,
  parsePreviewLocation,
  PreviewError,
  toPreviewResult,
  type PreviewResult,
} from '../../lib/preview/api';
import { sanitizePreviewHtml } from '../../lib/preview/sanitize';
import ArticleView from './ArticleView';
import SeriesView from './SeriesView';

const STATUS_LABELS: Record<string, string> = {
  draft: '下書き',
  'auto-draft': '下書き',
  pending: 'レビュー待ち',
  future: '予約投稿',
  private: '非公開',
  publish: '公開済み（保存前・自動保存の内容を含む）',
};

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; result: PreviewResult };

const loadFixture = async (name: string): Promise<unknown> => {
  // 開発時だけ：有効な署名トークンはWordPressにログインした編集者しか発行できないため、ローカルでは架空のデータで表示を確認します。
  const fixtures: Record<string, () => Promise<unknown>> = import.meta.env.DEV
    ? import.meta.glob('../../fixtures/preview-*.json', { import: 'default' })
    : {};
  const loader = fixtures[`../../fixtures/preview-${name}.json`];
  if (!loader) throw new Error(`fixture not found: ${name}`);
  return loader();
};

const load = async (): Promise<State> => {
  const localize = (href: string) => localizePreviewLink(href, location.origin, location.pathname);
  try {
    const fixture = import.meta.env.DEV
      ? new URLSearchParams(location.search).get('fixture')
      : null;
    let data: unknown;
    if (fixture) {
      data = await loadFixture(fixture);
    } else {
      const request = parsePreviewLocation(location.search, location.hash);
      if (!request) {
        return {
          kind: 'error',
          message:
            'プレビューの情報が見つかりません。WordPressの編集画面から「プレビュー」を開いてください。',
        };
      }
      data = await fetchPreview(PREVIEW_ENDPOINT, request);
    }
    return { kind: 'ready', result: toPreviewResult(data, localize) };
  } catch (error) {
    return {
      kind: 'error',
      message:
        error instanceof PreviewError
          ? error.message
          : 'プレビューを表示できませんでした。時間をおいて再度お試しください。',
    };
  }
};

export default function PreviewApp() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    load().then((next) => active && setState(next));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const banner = document.getElementById('preview-banner');
    if (state.kind !== 'ready' || !root) {
      if (banner && state.kind === 'error') banner.textContent = 'プレビューを表示できませんでした';
      return;
    }
    const { result } = state;
    const title = result.type === 'series' ? result.series.title : result.article.title;
    document.title = `【プレビュー】${title}${TITLE_SUFFIX}`;
    if (banner) {
      banner.textContent =
        result.type === 'series'
          ? 'プレビュー表示中：連載の紹介（未公開の内容を含みます）'
          : `プレビュー表示中${result.postType === 'page' ? '（固定ページ）' : ''}：${STATUS_LABELS[result.status] ?? '未公開の内容'}`;
    }
    let style: HTMLStyleElement | null = null;
    if (result.type === 'post') {
      const css = scopeCustomCss(result.article.customCss);
      if (css) {
        style = document.createElement('style');
        style.dataset.previewCustomCss = 'true';
        style.textContent = escapeStyleText(css);
        document.head.append(style);
      }
    }
    root.querySelectorAll<HTMLElement>('.wp-content').forEach(enhanceWpContent);
    return () => style?.remove();
  }, [state]);

  if (state.kind === 'loading')
    return <p className="preview-status">プレビューを読み込んでいます…</p>;
  if (state.kind === 'error') return <p className="preview-status">{state.message}</p>;
  const { result } = state;
  return (
    <div ref={rootRef}>
      {result.type === 'series' ? (
        <div className="container">
          {/* SeriesView もリンクを書き換えますが、書き換え済みのため変化しません（サニタイズを最後に行うため先に済ませます） */}
          <SeriesView
            series={{
              ...result.series,
              contentHtml: sanitizePreviewHtml(rewriteInternalLinks(result.series.contentHtml)),
            }}
          />
        </div>
      ) : (
        <ArticleView
          article={result.article}
          bodyHtml={sanitizePreviewHtml(buildArticleBodyHtml(result.article))}
        />
      )}
    </div>
  );
}
