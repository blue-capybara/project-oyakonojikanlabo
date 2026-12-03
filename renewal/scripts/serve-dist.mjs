/**
 * ビルド結果（dist）を、現行 .htaccess と同じ考え方で配信するローカル確認用サーバー。
 *   /                → index.html
 *   /<slug>          → post-pages/<slug>.html（なければ 404.html を404で返す）
 *   /series/<slug>   → series-pages/<slug>.html
 *   /tag/<slug>      → tag-pages/<slug>.html（/page/<n> も同じ配置。/tags/<slug> は /tag/<slug> へ301）
 *   /archive         → list-pages/archive.html（/archive/page/<n> → list-pages/archive/page/<n>.html）
 *   /search          → list-pages/search.html
 *   /features        → list-pages/features.html（/features/page/<n> → list-pages/features/page/<n>.html）
 *   /event           → list-pages/event.html（/event/<slug> → event-pages/<slug>.html。/event/<slug>/reserve は現行Reactのため404）
 *   /preview/        → preview/index.html（no-store・noindex を付与）
 *   その他のファイル → そのまま
 * 本番・確認環境のApache設定そのものではありません。URL対応の確認用です。
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const PORT = Number(process.env.PORT ?? 4322);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

/** 公開URLのパスから配信するファイル（distからの相対パス）を決めます。 */
export const resolvePublicPath = (pathname) => {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.split('/').includes('..')) return null;
  if (decoded === '/') return 'index.html';
  if (/^\/preview\/?$/.test(decoded)) return 'preview/index.html';
  if (/^\/review\/?$/.test(decoded)) return 'review/index.html';
  const series = decoded.match(/^\/series\/([^/]+)\/?$/);
  if (series) return `series-pages/${series[1]}.html`;
  const tag = decoded.match(/^\/tag\/([^/]+)(\/page\/\d+)?\/?$/);
  if (tag) return `tag-pages/${tag[1]}${tag[2] ?? ''}.html`;
  if (/^\/event\/?$/.test(decoded)) return 'list-pages/event.html';
  const event = decoded.match(/^\/event\/([^/]+)\/?$/);
  if (event) return `event-pages/${event[1]}.html`;
  if (/^\/event\//.test(decoded)) return null;
  const list = decoded.match(/^\/(archive|search|features)(\/page\/\d+)?\/?$/);
  if (list && !(list[1] === 'search' && list[2])) return `list-pages/${list[1]}${list[2] ?? ''}.html`;
  const post = decoded.match(/^\/([^/.]+)\/?$/);
  if (post) return `post-pages/${post[1]}.html`;
  return decoded.slice(1);
};

const exists = async (file) => (await stat(file).catch(() => null))?.isFile() ?? false;

const send = (res, status, file, headers = {}) => {
  res.writeHead(status, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', ...headers });
  createReadStream(file).pipe(res);
};

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  createServer(async (req, res) => {
    const { pathname, search } = new URL(req.url ?? '/', 'http://localhost');
    // 現行と同じく /tags/<slug> は /tag/<slug> へ転送します
    const legacyTag = pathname.match(/^\/tags\/([^/]+)\/?$/);
    if (legacyTag) {
      res.writeHead(301, { Location: `/tag/${legacyTag[1]}${search}` });
      res.end();
      return;
    }
    const relative = resolvePublicPath(pathname);
    const file = relative ? path.join(ROOT, relative) : null;
    if (file && file.startsWith(ROOT) && (await exists(file))) {
      const headers = relative === 'preview/index.html'
        ? { 'Cache-Control': 'private, no-store, max-age=0', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' }
        : {};
      send(res, 200, file, headers);
      return;
    }
    send(res, 404, path.join(ROOT, '404.html'));
  }).listen(PORT, () => console.log(`serve-dist: http://localhost:${PORT}/`));
}
