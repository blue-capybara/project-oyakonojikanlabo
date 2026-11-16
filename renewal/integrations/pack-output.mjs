/**
 * Astroの出力を、現行の配信構成（.htaccess のリライト先）に合わせて並べ替えます。
 *
 *   公開URL              Astroのページ              Astroの出力          配信用の配置
 *   /                    pages/index.astro          index.html           index.html
 *   /<slug>              pages/[slug].astro         <slug>.html          post-pages/<slug>.html
 *   /series/<slug>       pages/series/[slug].astro  series/<slug>.html   series-pages/<slug>.html
 *   /tag/<slug>          pages/tag/[slug].astro     tag/<slug>.html      tag-pages/<slug>.html
 *   /preview/            pages/preview.astro        preview.html         preview/index.html
 *   /review/（確認用）    pages/review/[...page].astro review.html         review/index.html（production では生成しない）
 *
 * 開発サーバーでは公開URLのまま表示できます。canonical・内部リンク・サイトマップは
 * 公開URLから作るため、post-pages などの内部配信用ディレクトリは含まれません。
 */
import { mkdir, readdir, rename, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_PAGES = new Set(['index.html', '404.html']);

/** 出力ファイル一覧（distからの相対パス）から、移動元→移動先の一覧を作ります。 */
export const planMoves = (files) =>
  files.flatMap((file) => {
    const normalized = file.split(path.sep).join('/');
    if (normalized === 'preview.html') return [[normalized, 'preview/index.html']];
    if (normalized === 'review.html') return [[normalized, 'review/index.html']];
    if (/^series\/[^/]+\.html$/.test(normalized)) {
      return [[normalized, `series-pages/${normalized.slice('series/'.length)}`]];
    }
    if (/^tag\/[^/]+\.html$/.test(normalized)) {
      return [[normalized, `tag-pages/${normalized.slice('tag/'.length)}`]];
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
        await rmdir(path.join(outDir, 'series')).catch(() => undefined);
        await rmdir(path.join(outDir, 'tag')).catch(() => undefined);
        logger.info(`配信用の配置へ ${moves.length} ファイルを移動しました`);
      },
    },
  };
}
