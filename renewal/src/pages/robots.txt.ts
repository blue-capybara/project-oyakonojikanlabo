import type { APIRoute } from 'astro';
import { IS_PRODUCTION } from '../config/env';
import { absoluteUrl } from '../config/site';

/**
 * production では現行のrobots.txtの内容を維持し、それ以外（確認環境など）は全拒否にします。
 * /preview は Disallow にしません。クロールを止めると、ページの noindex（meta・X-Robots-Tag）を検索エンジンが読めないためです。
 */
export const GET: APIRoute = () => {
  const body = IS_PRODUCTION
    ? [
        'User-agent: *',
        'Disallow: /wp-admin/',
        'Disallow: /type/column/',
        'Disallow: /sample-page/',
        'Disallow: /type/product/',
        'Allow: /wp-admin/admin-ajax.php',
        `Sitemap: ${absoluteUrl('/sitemap.xml')}`,
      ]
    : ['User-agent: *', 'Disallow: /'];
  return new Response(`${body.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
