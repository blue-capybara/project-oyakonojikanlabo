import type { APIRoute } from 'astro';
import { absoluteUrl, postPath, seriesPath } from '../config/site';
import { getEvents, getSnapshot } from '../lib/wp/data';

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 公開URLだけを列挙します（post-pages 等の内部配信用ディレクトリは含めません）。 */
export const GET: APIRoute = async () => {
  const [{ articles, series }, events] = await Promise.all([getSnapshot(), getEvents()]);
  const entries: Array<{ loc: string; lastmod?: string | null }> = [
    { loc: absoluteUrl('/') },
    { loc: absoluteUrl('/concept') },
    { loc: absoluteUrl('/about') },
    { loc: absoluteUrl('/pico') },
    { loc: absoluteUrl('/oyako-brands/') },
    { loc: absoluteUrl('/privacy-policy') },
    { loc: absoluteUrl('/notationbased') },
    { loc: absoluteUrl('/contact') },
    ...articles.map((article) => ({
      loc: absoluteUrl(postPath(article.slug)),
      lastmod: article.modified,
    })),
    ...series.map((item) => ({ loc: absoluteUrl(seriesPath(item.slug)), lastmod: item.modified })),
    { loc: absoluteUrl('/event') },
    // 公開中のイベント全件（終了したイベントの詳細も公開を続けるため掲載します）
    ...events.map((event) => ({ loc: absoluteUrl(event.path), lastmod: event.modified })),
  ];
  const body = entries
    .map(({ loc, lastmod }) => {
      const date = lastmod ? new Date(lastmod) : null;
      const lastmodTag =
        date && !Number.isNaN(date.getTime()) ? `<lastmod>${date.toISOString()}</lastmod>` : '';
      return `<url><loc>${escapeXml(loc)}</loc>${lastmodTag}</url>`;
    })
    .join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
