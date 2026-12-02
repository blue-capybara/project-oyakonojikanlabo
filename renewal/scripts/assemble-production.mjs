/**
 * 本番の公開成果物をまとめます（docs/renewal/release-plan.md の P1 案A・P2・P5）。
 *
 *   1. Astro版の本番ビルド（ASTRO_DIST_DIR、既定 renewal/dist。RENEWAL_ENV=production で作ったもの）をコピーする
 *   2. 現行Reactの本番ビルド（REACT_DIST_DIR、既定 dist/prod）から、Astro版にないファイルを同梱する。
 *      入口の index.html は react-app.html に改名し、.htaccess でAstro版に移行していないURLだけReactへ渡す
 *   3. renewal/deploy/htaccess-production.conf にCMSのURLライフサイクル（301・410）を挿入して .htaccess を作る
 *      （既存の scripts/postbuild.mjs を使う。取得できなければ停止する）
 *   4. 検査：必要なファイル、301・410のルールが空でないこと、301・410がAstro版のURLを隠していないこと
 *
 * 出力先は OUT_DIR（既定 dist/release）。パスはリポジトリ直下からの相対です。
 */
import { execFileSync } from 'node:child_process';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const resolve = (value, fallback) => path.resolve(REPO_ROOT, value ?? fallback);

// Reactの成果物のうち、同梱しないもの（Astro版が担当する記事・連載、別管理のディレクトリ、生成し直すもの）
const REACT_SKIP = new Set([
  '.htaccess',
  'index.html',
  'post-pages',
  'post-cache',
  'series-pages',
  'series-cache',
  'series-index.json',
  'lp',
  'oyako-brands',
]);

/** 配信ルールの前にある書き換えで届く、Astro版の公開URL（先頭の / なし、デコード済み）。 */
export const listAstroPaths = (files) =>
  files.flatMap((file) => {
    const match =
      /^post-pages\/([^/]+)\.html$/.exec(file) ??
      /^(series|event)-pages\/([^/]+)\.html$/.exec(file) ??
      /^list-pages\/(.+)\.html$/.exec(file) ??
      /^tag-pages\/([^/]+)\.html$/.exec(file);
    if (!match) return file === 'index.html' ? [''] : [];
    if (file.startsWith('post-pages/')) return [match[1]];
    if (file.startsWith('list-pages/')) return [match[1]];
    if (file.startsWith('tag-pages/')) return [`tag/${match[1]}`];
    return [`${match[1]}/${match[2]}`];
  });

const LIFECYCLE_BLOCK = /# BEGIN OJL URL LIFECYCLE\n([\s\S]*?)# END OJL URL LIFECYCLE/;

/**
 * CMSが出力するURLライフサイクルのルールを、Astro版の .htaccess で意図どおり動く形にします（CMS側は変更しない）。
 *   - `Redirect 301 /from /to`（mod_alias）は、mod_rewrite の [R=404] が先に応答すると効かないため、
 *     同じ前方一致の RewriteRule に置き換え、ブロックの位置（記事・一覧より前）で判定させる。
 *   - RewriteRule の転送先にある %エンコード（日本語のURL）は、%<数字> がRewriteCondの後方参照になるため \% にする。
 */
export const adaptLifecycleRules = (rules) =>
  rules
    .split('\n')
    .map((line) => {
      const redirect = /^Redirect\s+301\s+\/(\S*?)\/?\s+(\S+)\s*$/.exec(line);
      if (redirect) {
        const from = redirect[1].replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
        return `RewriteRule ^${from}(/.*)?$ ${redirect[2].replace(/(?<!\\)%/g, '\\%')}$1 [R=301,L,NE]`;
      }
      return line.replace(/^(RewriteRule\s+\S+\s+)(\S+)/, (_, head, target) => head + target.replace(/(?<!\\)%/g, '\\%'));
    })
    .join('\n');

/** URLライフサイクルのルール（CMSが生成）のうち、Astro版のURLに一致するものを返します。 */
export const findShadowedPaths = (rules, paths) => {
  const hits = [];
  let uriCondition = null;
  for (const raw of rules.split('\n')) {
    const line = raw.trim();
    try {
      matchLine(line);
    } catch (error) {
      throw new Error(`URLライフサイクルのルールを解釈できません（CMSの出力を確認してください）: ${line}`, { cause: error });
    }
  }
  return hits;

  function matchLine(line) {
    const redirect = /^Redirect\s+301\s+(\S+)\s/.exec(line);
    if (redirect) {
      // mod_alias はパスの前方一致（区切りは /）
      const from = redirect[1].replace(/\/$/, '');
      for (const p of paths) if (`/${p}` === from || `/${p}`.startsWith(`${from}/`)) hits.push([p, line]);
      return;
    }
    const condition = /^RewriteCond\s+%\{REQUEST_URI\}\s+(\S+)/.exec(line);
    if (condition) {
      uriCondition = new RegExp(condition[1]);
      return;
    }
    const rule = /^RewriteRule\s+(\S+)\s+\S+(?:\s+\[([^\]]*)\])?/.exec(line);
    if (!rule) return;
    const pattern = new RegExp(rule[1], /(?:^|,)NC(?:,|$)/.test(rule[2] ?? '') ? 'i' : '');
    for (const p of paths) {
      if (pattern.test(p) && (!uriCondition || uriCondition.test(`/${p}`))) hits.push([p, line]);
    }
    uriCondition = null;
  }
};

const listFiles = async (dir, base = dir) => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).split(path.sep).join('/')];
    }),
  );
  return nested.flat();
};

const check = (condition, message) => {
  if (!condition) throw new Error(message);
};

const main = async () => {
  const astroDir = resolve(process.env.ASTRO_DIST_DIR, 'renewal/dist');
  const reactDir = resolve(process.env.REACT_DIST_DIR, 'dist/prod');
  const outDir = resolve(process.env.OUT_DIR, 'dist/release');
  check(![astroDir, reactDir, REPO_ROOT].includes(outDir), `OUT_DIR が入力と同じです: ${outDir}`);

  const astroIndex = await readFile(path.join(astroDir, 'index.html'), 'utf8');
  check(!/<meta name="robots" content="noindex/.test(astroIndex), 'Astro版が本番ビルドではありません（RENEWAL_ENV=production でビルドしてください）');
  for (const name of ['404.html', '410.html', 'sitemap.xml', 'robots.txt']) check(existsSync(path.join(astroDir, name)), `Astro版に ${name} がありません`);
  check(existsSync(path.join(reactDir, 'index.html')), `Reactの本番ビルドがありません: ${reactDir}`);

  await rm(outDir, { recursive: true, force: true });
  await cp(astroDir, outDir, { recursive: true });
  const astroEntries = new Set(await readdir(astroDir));
  for (const entry of await readdir(reactDir)) {
    if (REACT_SKIP.has(entry) || astroEntries.has(entry)) continue;
    await cp(path.join(reactDir, entry), path.join(outDir, entry), { recursive: true });
  }
  await cp(path.join(reactDir, 'index.html'), path.join(outDir, 'react-app.html'));

  // 既存の postbuild でURLライフサイクルを挿入する。取得に失敗したら非0で終わり、ここで停止する
  execFileSync(process.execPath, [path.join(REPO_ROOT, 'scripts/postbuild.mjs')], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      HTACCESS_SOURCE: 'renewal/deploy/htaccess-production.conf',
      BUILD_OUT_DIR: path.relative(REPO_ROOT, outDir),
      URL_LIFECYCLE_REQUIRED: 'true',
    },
  });

  const generated = await readFile(path.join(outDir, '.htaccess'), 'utf8').catch(() => '');
  const htaccess = generated.replace(LIFECYCLE_BLOCK, (_, rules) => `# BEGIN OJL URL LIFECYCLE\n${adaptLifecycleRules(rules)}# END OJL URL LIFECYCLE`);
  await writeFile(path.join(outDir, '.htaccess'), htaccess, 'utf8');
  const lifecycle = LIFECYCLE_BLOCK.exec(htaccess)?.[1] ?? '';
  check(/^# BEGIN OJL FRONTEND$/m.test(htaccess) && /^# END OJL FRONTEND$/m.test(htaccess), '.htaccess に OJL FRONTEND ブロックがありません');
  check(!lifecycle.includes('# (no lifecycle rules)'), '.htaccess の301・410のルールが空です');
  check(/\[G,L/.test(lifecycle) && /R=301|Redirect 301/.test(lifecycle), '.htaccess の301・410のルールが不完全です');

  const reactEntry = await readFile(path.join(outDir, 'react-app.html'), 'utf8');
  const reactAssets = [...reactEntry.matchAll(/(?:src|href)="\/(assets\/[^"?#]+)"/g)].map((match) => match[1]);
  check(reactAssets.length > 0, 'react-app.html にReactのアセット参照がありません');
  for (const asset of reactAssets) check(existsSync(path.join(outDir, asset)), `react-app.html の参照先がありません: ${asset}`);
  check(!existsSync(path.join(outDir, 'lp')) && !existsSync(path.join(outDir, 'oyako-brands')), '別管理のディレクトリ（lp・oyako-brands）が成果物にあります');

  const shadowed = findShadowedPaths(lifecycle, listAstroPaths(await listFiles(outDir)));
  check(
    shadowed.length === 0,
    `URLライフサイクルの301・410が、Astro版のページを隠しています（CMSのURL管理を確認してください）:\n${shadowed.map(([p, rule]) => `  /${p} ← ${rule}`).join('\n')}`,
  );
  const count = (pattern) => (generated.match(pattern) ?? []).length;
  const rules = lifecycle.split('\n').filter((line) => /^Rewrite(?:Rule|Cond)\s/.test(line));
  console.log(
    `assemble-production: URLライフサイクルのルール行：301 ${rules.filter((line) => /R=301/.test(line)).length}行・410 ${rules.filter((line) => /\[G,/.test(line)).length}行` +
      `（Redirect 301 の変換 ${count(/^Redirect\s+301\s/gm)}件、転送先の%エンコードの変換 ${rules.filter((line) => /^RewriteRule\s+\S+\s+\S*\\%/.test(line)).length}件）`,
  );
  console.log(`assemble-production: ${path.relative(REPO_ROOT, outDir)}/ に本番の成果物をまとめました`);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(`assemble-production: ${error.message}`);
    process.exit(1);
  });
}
