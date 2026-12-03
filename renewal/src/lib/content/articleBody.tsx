import { renderToStaticMarkup } from 'react-dom/server';
import {
  hasSeriesNavigationSlot,
  replaceSeriesNavigationSlots,
} from '../../../../src/lib/seriesToc.mjs';
import SeriesToc from '../../components/react/SeriesToc';
import { rewriteInternalLinks } from './links';
import type { ArticleModel } from './models';
import { removeInertWpMarkup } from './wpCompat';

/**
 * 本文HTMLに連載目次を差し込みます。WordPressの専用ブロック（配置枠）があればその位置に、
 * なければ本文の末尾に置きます。本文中のscriptはここでは変更しません。
 */
export const buildArticleBodyHtml = (
  article: Pick<ArticleModel, 'contentHtml' | 'seriesNavigation' | 'title'>,
) => {
  const content = removeInertWpMarkup(rewriteInternalLinks(article.contentHtml ?? ''));
  if (!article.seriesNavigation) return replaceSeriesNavigationSlots(content, '');
  const toc = renderToStaticMarkup(
    <SeriesToc navigation={article.seriesNavigation} currentTitle={article.title} />,
  );
  return hasSeriesNavigationSlot(content)
    ? replaceSeriesNavigationSlots(content, toc)
    : `${content}\n${toc}`;
};
