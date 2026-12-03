/**
 * Astroの出力を、現行の配信構成（.htaccess のリライト先）に合わせて並べ替えます。
 *
 *   公開URL              Astroのページ              Astroの出力          配信用の配置
 *   /                    pages/index.astro          index.html           index.html
 *   /<slug>              pages/[slug].astro         <slug>.html          post-pages/<slug>.html
 *   /series/<slug>       pages/series/[slug].astro  series/<slug>.html   series-pages/<slug>.html
 *   /tag/<slug>          pages/tag/[slug]/[...page] tag/<slug>.html      tag-pages/<slug>.html
 *   /tag/<slug>/page/<n>                            tag/<slug>/page/<n>.html  tag-pages/<slug>/page/<n>.html
 *   /archive             pages/archive/[...page]    archive.html         list-pages/archive.html
 *   /archive/page/<n>                               archive/page/<n>.html list-pages/archive/page/<n>.html
 *   /search              pages/search.astro         search.html          list-pages/search.html
 *   /features            pages/features/[...page]   features.html        list-pages/features.html
 *   /features/page/<n>                              features/page/<n>.html list-pages/features/page/<n>.html
 *   /event               pages/event/index.astro    event.html           list-pages/event.html
 *   /event/<slug>        pages/event/[slug].astro   event/<slug>.html    event-pages/<slug>.html（/event/<slug>/reserve は現行Reactのまま）
 *   /concept・/about     pages/concept.astro 等     concept.html 等      post-pages/concept.html 等（記事と同じ配信ルールで届く）
 *   /pico                pages/pico.astro           pico.html            post-pages/pico.html（同上）
 *   /contact・/privacy-policy・/notationbased
 *                        pages/contact.astro 等     contact.html 等      post-pages/contact.html 等（同上。現行の .htaccess でもReactのルートより先に一致）
 *   /oyako-brands/       pages/oyako-brands.astro   oyako-brands.html    post-pages/oyako-brands.html（公開時に .htaccess の別管理の除外を切り替える）
 *   /preview/            pages/preview.astro        preview.html         preview/index.html
 *   /review/（確認用）    pages/review/[...page].astro review.html         review/index.html（production では生成しない）
 *
 * 開発サーバーでは公開URLのまま表示できます。canonical・内部リンク・サイトマップは
 * 公開URLから作るため、post-pages などの内部配信用ディレクトリは含まれません。
 */
import { mkdir, readdir, rename, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_PAGES = new Set(['index.html', '404.html', '410.html']);

/** 出力ファイル一覧（distからの相対パス）から、移動元→移動先の一覧を作ります。 */
export const planMoves = (files) =>
  files.flatMap((file) => {
    const normalized = file.split(path.sep).join('/');
    if (normalized === 'preview.html') return [[normalized, 'preview/index.html']];
    if (normalized === 'review.html') return [[normalized, 'review/index.html']];
    if (/^series\/[^/]+\.html$/.test(normalized)) {
      return [[normalized, `series-pages/${normalized.slice('series/'.length)}`]];
    }
    if (/^tag\/[^/]+(?:\/page\/\d+)?\.html$/.test(normalized)) {
      return [[normalized, `tag-pages/${normalized.slice('tag/'.length)}`]];
    }
    if (/^event\/[^/]+\.html$/.test(normalized)) {
      return [[normalized, `event-pages/${normalized.slice('event/'.length)}`]];
    }
    if (/^(?:archive|search|features|event)\.html$/.test(normalized) || /^(?:archive|features)\/page\/\d+\.html$/.test(normalized)) {
      return [[normalized, `list-pages/${normalized}`]];
    }
    if (/^[^/]+\.html$/.test(normalized) && !ROOT_PAGES.has(normalized)) {
      return [[normalized, `post-pages/${normalized}`]];
    }
    return [];
  });

const listFiles = async (dir, base = dir) => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
    }),
  );
  return nested.flat();
};

/** 移動後に残った空のディレクトリだけを消します（ファイルが残っていれば rmdir が失敗して残ります）。 */
const removeEmptyDirs = async (dir) => {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) if (entry.isDirectory()) await removeEmptyDirs(path.join(dir, entry.name));
  await rmdir(dir).catch(() => undefined);
};

export default function packOutput() {
  return {
    name: 'ojl-pack-output',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const moves = planMoves(await listFiles(outDir));
        for (const [from, to] of moves) {
          await mkdir(path.dirname(path.join(outDir, to)), { recursive: true });
          await rename(path.join(outDir, from), path.join(outDir, to));
        }
        for (const name of ['series', 'tag', 'archive', 'features', 'event']) await removeEmptyDirs(path.join(outDir, name));
        logger.info(`配信用の配置へ ${moves.length} ファイルを移動しました`);
      },
    },
  };
}
