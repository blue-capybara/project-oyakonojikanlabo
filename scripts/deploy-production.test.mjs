import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  HTACCESS_BEGIN_MARKER,
  HTACCESS_END_MARKER,
  MANAGED_DIRECTORIES,
  buildHtaccessRsyncArgs,
  buildManagedDirectoryRsyncArgs,
  buildRemotePreflightCommand,
  buildRootFileRsyncArgs,
  buildRootSingleFileRsyncArgs,
  deployProduction,
  mergeHtaccess,
  readDeployConfig,
  validateExcludeRules,
  validateSourceDirectories,
} from './deploy-production.mjs';

const validEnv = {
  DEPLOY_HOST: 'example.com',
  DEPLOY_USER: 'deploy-user',
  DEPLOY_PATH: '/home/deploy/public_html/',
  DEPLOY_PORT: '2222',
};

describe('本番デプロイ設定', () => {
  it('ルート以外の安全なデプロイ先だけを許可する', () => {
    const config = readDeployConfig(validEnv, '/workspace');
    assert.equal(config.remotePath, '/home/deploy/public_html');
    assert.equal(config.port, '2222');
    assert.equal(config.dryRun, false);

    assert.throws(
      () => readDeployConfig({ ...validEnv, DEPLOY_PATH: '/' }),
      /ルート以外の安全な絶対パス/,
    );
    assert.throws(
      () => readDeployConfig({ ...validEnv, DEPLOY_PATH: '/home/../etc' }),
      /ルート以外の安全な絶対パス/,
    );
  });

  it('ルート直下は削除せず、ファイルだけを同期する', () => {
    const config = readDeployConfig({ ...validEnv, DEPLOY_DRY_RUN: 'true' }, '/workspace');
    const args = buildRootFileRsyncArgs(config);

    assert(!args.includes('--delete-delay'));
    assert(args.includes('--dry-run'));
    assert(args.includes('--exclude=*/'));
    assert(args.includes('--exclude=.htaccess'));
    assert(args.includes('--exclude=/index.html'));
    assert(args.includes('--exclude-from=/workspace/deploy/rsync-excludes.txt'));
    assert.equal(args.at(-2), '/workspace/dist/release/');
    assert.equal(args.at(-1), 'deploy-user@example.com:/home/deploy/public_html/');
  });

  it('.htaccessだけを独立して同期する', () => {
    const config = readDeployConfig({ ...validEnv, DEPLOY_DRY_RUN: 'true' }, '/workspace');
    const args = buildHtaccessRsyncArgs(config, '/tmp/ojl-deploy/.htaccess');

    assert(args.includes('--dry-run'));
    assert.equal(args.at(-2), '/tmp/ojl-deploy/.htaccess');
    assert.equal(args.at(-1), 'deploy-user@example.com:/home/deploy/public_html/.htaccess');
    assert.equal(
      buildRootSingleFileRsyncArgs(config, '/workspace/dist/release/index.html', 'index.html').at(
        -1,
      ),
      'deploy-user@example.com:/home/deploy/public_html/index.html',
    );
    assert.throws(() => buildRootSingleFileRsyncArgs(config, '/x', 'lp'), /個別に置けるのは/);
  });

  it('削除同期を管理対象ディレクトリの内部だけに限定する', () => {
    const config = readDeployConfig({ ...validEnv, DEPLOY_DRY_RUN: 'true' }, '/workspace');
    const args = buildManagedDirectoryRsyncArgs(config, 'post-pages');

    assert(args.includes('--delete-delay'));
    assert(args.includes('--dry-run'));
    assert.equal(args.at(-2), '/workspace/dist/release/post-pages/');
    assert.equal(args.at(-1), 'deploy-user@example.com:/home/deploy/public_html/post-pages/');
    assert(
      !buildManagedDirectoryRsyncArgs(config, 'post-pages', { deleteExtraneous: false }).includes(
        '--delete-delay',
      ),
    );
    assert.throws(
      () => buildManagedDirectoryRsyncArgs(config, 'subdomain.example.jp'),
      /管理対象外のディレクトリ/,
    );
  });

  it('Astro版の成果物の構成を管理し、React版の記事JSONは管理から外してサーバーに残す', () => {
    for (const directory of [
      '_astro',
      'assets',
      'list-pages',
      'tag-pages',
      'event-pages',
      'preview',
    ]) {
      assert(MANAGED_DIRECTORIES.includes(directory), directory);
    }
    for (const directory of ['post-cache', 'series-cache']) {
      assert(!MANAGED_DIRECTORIES.includes(directory), directory);
    }
    // アセットをページより先に置く
    assert(MANAGED_DIRECTORIES.indexOf('_astro') < MANAGED_DIRECTORIES.indexOf('post-pages'));
    assert(MANAGED_DIRECTORIES.indexOf('assets') < MANAGED_DIRECTORIES.indexOf('post-pages'));
  });

  it('別管理ディレクトリを管理対象に含めず、未知の生成先は停止する', () => {
    for (const directory of ['lp', 'oyako-brands']) {
      assert(!MANAGED_DIRECTORIES.includes(directory));
      assert.throws(
        () => buildManagedDirectoryRsyncArgs(readDeployConfig(validEnv), directory),
        /管理対象外のディレクトリ/,
      );
    }
    assert.doesNotThrow(() =>
      validateSourceDirectories([...MANAGED_DIRECTORIES, 'lp', 'oyako-brands']),
    );
    assert.throws(
      () => validateSourceDirectories([...MANAGED_DIRECTORIES, 'subdomain.example.jp']),
      /未登録のディレクトリ/,
    );
  });

  it('本番ルートのマーカーと別管理LPを同期前後に確認する', () => {
    const config = readDeployConfig(validEnv, '/workspace');
    const command = buildRemotePreflightCommand(config);

    assert(command.includes(".ojl-deploy-root'"));
    assert(command.includes("grep -Fqx 'oyakonojikanlabo.jp'"));
    assert(command.includes("test -d '/home/deploy/public_html/lp'"));
  });

  it('実際の除外設定を検査し、別管理ディレクトリとマーカーの保護を削除できない', () => {
    const content = readFileSync(new URL('../deploy/rsync-excludes.txt', import.meta.url), 'utf8');
    assert.doesNotThrow(() => validateExcludeRules(content));
    for (const rule of [
      '/lp',
      '/lp/***',
      '/oyako-brands',
      '/oyako-brands/***',
      '/.ojl-deploy-root',
    ]) {
      const withoutRule = content
        .split('\n')
        .filter((line) => line !== rule)
        .join('\n');
      assert.throws(() => validateExcludeRules(withoutRule), /rsync除外設定に/);
    }
  });

  it('別管理ディレクトリだけをURLライフサイクル・記事・SPA判定より先に除外する', () => {
    const content = readFileSync(
      new URL('../renewal/deploy/htaccess-production.conf', import.meta.url),
      'utf8',
    );
    for (const directory of ['lp', 'oyako-brands']) {
      const rule = `RewriteRule ^${directory}(?:/|$) - [L]`;
      const position = content.indexOf(rule);
      assert(position >= 0);
      assert(position < content.indexOf('# BEGIN OJL URL LIFECYCLE'));
      assert(position < content.indexOf('RewriteCond %{DOCUMENT_ROOT}/post-pages/'));
      const pattern = new RegExp(rule.split(' ')[1]);
      for (const url of [directory, `${directory}/`, `${directory}/css/style.css`]) {
        assert(pattern.test(url));
      }
      assert(!pattern.test(`${directory}-other/`));
    }
  });
});

describe('.htaccessの安全な統合', () => {
  const generated = `${HTACCESS_BEGIN_MARKER}
SetEnvIf Request_URI "^/wp-json/ojl/v1/htaccess-rules/?$" AllowRestApi
RewriteRule ^new$ index.html [L]
${HTACCESS_END_MARKER}
`;

  it('OJL管理部分だけを差し替え、XServer設定を前後とも保持する', () => {
    const remote = `SetEnvIf Request_URI ".*" WpLoginNoLimit

${HTACCESS_BEGIN_MARKER}
RewriteRule ^old$ index.html [L]
${HTACCESS_END_MARKER}

SetEnvIf Request_URI ".*" AllowRestApi
`;
    const merged = mergeHtaccess(remote, generated);

    assert(merged.includes('SetEnvIf Request_URI ".*" WpLoginNoLimit'));
    assert(merged.includes('SetEnvIf Request_URI ".*" AllowRestApi'));
    assert(
      merged.includes('SetEnvIf Request_URI "^/wp-json/ojl/v1/htaccess-rules/?$" AllowRestApi'),
    );
    assert(merged.includes('RewriteRule ^new$ index.html [L]'));
    assert(!merged.includes('RewriteRule ^old$ index.html [L]'));
  });

  it('初回移行時は旧ファイルからXServerの環境変数だけを救出する', () => {
    const remote = `#####wpsecurity_login#####
SetEnvIf Request_URI ".*" WpLoginNoLimit
#####end:wpsecurity_login#####
SetEnvIf Request_URI ".*" AllowXmlrpc
SetEnvIf Request_URI ".*" AllowRestApi
SetEnvIf Request_URI "^/wp-json/ojl/v1/htaccess-rules/?$" AllowWPLoginFromCloudJP
RewriteRule ^old$ index.html [L]
`;
    const merged = mergeHtaccess(remote, generated);

    assert(merged.includes('SetEnvIf Request_URI ".*" WpLoginNoLimit'));
    assert(merged.includes('#####wpsecurity_login#####'));
    assert(merged.includes('#####end:wpsecurity_login#####'));
    assert(merged.includes('SetEnvIf Request_URI ".*" AllowXmlrpc'));
    assert(merged.includes('SetEnvIf Request_URI ".*" AllowRestApi'));
    assert(!merged.includes('RewriteRule ^old$ index.html [L]'));
    assert(!merged.includes('AllowWPLoginFromCloudJP'));
    assert.equal((merged.match(/AllowRestApi/g) ?? []).length, 2);
  });

  it('壊れた管理マーカーでは本番ファイルを生成しない', () => {
    assert.throws(
      () =>
        mergeHtaccess(`${HTACCESS_BEGIN_MARKER}\nRewriteRule ^old$ index.html [L]\n`, generated),
      /本番\.htaccessのOJL管理マーカーが不正/,
    );
    assert.throws(
      () => mergeHtaccess('', 'RewriteRule ^new$ index.html [L]\n'),
      /生成した\.htaccessにOJL管理マーカーがありません/,
    );
  });
});

// 偽の ssh（オプションとホスト名を読み飛ばし、残りのコマンドを手元で実行する）で、ローカルのディレクトリを本番に見立てて配置する
const rsyncAvailable = spawnSync('rsync', ['--version']).status === 0;

describe('模擬配置先への同期', { skip: !rsyncAvailable && 'rsync がありません' }, () => {
  const setup = () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'ojl-deploy-test-'));
    const bin = path.join(root, 'bin');
    const source = path.join(root, 'release');
    const remote = path.join(root, 'public_html');
    const write = (file, content) => {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, content);
    };
    write(
      path.join(bin, 'ssh'),
      // GNU rsync は user@host を「-l user host」で渡すため、-l も値付きのオプションとして読み飛ばす
      '#!/bin/sh\nwhile [ $# -gt 0 ]; do case "$1" in -p|-o|-l) shift 2 ;; -*) shift ;; *) break ;; esac; done\nshift\nexec sh -c "$*"\n',
    );
    chmodSync(path.join(bin, 'ssh'), 0o755);
    // 成果物（Astro版＋React同梱）
    for (const directory of MANAGED_DIRECTORIES)
      write(path.join(source, directory, 'new.txt'), 'new');
    write(path.join(source, 'index.html'), 'astro top page');
    write(path.join(source, 'react-app.html'), 'react');
    write(path.join(source, '404.html'), '404');
    write(path.join(source, '410.html'), '410');
    write(
      path.join(source, '.htaccess'),
      `${HTACCESS_BEGIN_MARKER}\nRewriteRule ^new$ - [L]\n${HTACCESS_END_MARKER}\n`,
    );
    // 本番（React版）の状態と、別管理・未管理のファイル
    write(path.join(remote, '.ojl-deploy-root'), 'oyakonojikanlabo.jp\n');
    write(
      path.join(remote, '.htaccess'),
      `SetEnvIf Request_URI ".*" XServerSetting\n${HTACCESS_BEGIN_MARKER}\nRewriteRule ^old$ - [L]\n${HTACCESS_END_MARKER}\n`,
    );
    write(path.join(remote, 'index.html'), 'react top');
    write(path.join(remote, 'favicon.ico'), 'icon');
    write(path.join(remote, 'assets', 'old-hash.js'), 'old');
    write(path.join(remote, 'post-pages', 'removed-post.html'), 'old');
    write(path.join(remote, 'post-cache', 'post.json'), '{}');
    write(path.join(remote, 'series-cache', 'series.json'), '{}');
    write(path.join(remote, 'lp', 'sunsunkidsvillage', 'index.html'), 'lp');
    write(path.join(remote, 'oyako-brands', 'index.html'), 'brands');
    write(path.join(remote, 'other-system', 'index.html'), 'other');
    write(path.join(remote, '.well-known', 'x.txt'), 'wk');
    const env = {
      ...process.env,
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      DEPLOY_HOST: 'example.com',
      DEPLOY_USER: 'deploy-user',
      DEPLOY_PATH: remote,
      DEPLOY_SOURCE_DIR: source,
      DEPLOY_EXCLUDE_FILE: fileURLToPath(new URL('../deploy/rsync-excludes.txt', import.meta.url)),
    };
    const snapshot = () => {
      const walk = (dir) =>
        readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
          entry.isDirectory()
            ? walk(path.join(dir, entry.name))
            : [
                `${path.relative(remote, path.join(dir, entry.name))}=${readFileSync(path.join(dir, entry.name), 'utf8')}`,
              ],
        );
      return walk(remote).sort();
    };
    return { root, remote, env, snapshot };
  };
  // spawn は process.env の PATH で ssh・rsync を探すため、実行中だけ偽の ssh を優先させる
  const deploy = async (env) => {
    const { log } = console;
    const originalPath = process.env.PATH;
    console.log = () => {};
    process.env.PATH = env.PATH;
    try {
      await deployProduction(env);
    } finally {
      console.log = log;
      process.env.PATH = originalPath;
    }
  };

  it('dry-runでは模擬配置先を一切変更しない', async () => {
    const { root, env, snapshot } = setup();
    const before = snapshot();
    await deploy({ ...env, DEPLOY_DRY_RUN: 'true' });
    assert.deepEqual(snapshot(), before);
    rmSync(root, { recursive: true, force: true });
  });

  it('管理ディレクトリだけを入れ替え、別管理・未管理・React版の記事JSON・XServerの設定を残す', async () => {
    const { root, remote, env, snapshot } = setup();
    await deploy(env);
    const after = snapshot();
    const read = (name) => readFileSync(path.join(remote, name), 'utf8');
    for (const directory of MANAGED_DIRECTORIES) assert(after.includes(`${directory}/new.txt=new`));
    assert(!after.some((line) => line.startsWith('assets/old-hash.js')));
    assert(!after.some((line) => line.startsWith('post-pages/removed-post.html')));
    for (const kept of [
      'post-cache/post.json={}',
      'series-cache/series.json={}',
      'lp/sunsunkidsvillage/index.html=lp',
      'oyako-brands/index.html=brands',
      'other-system/index.html=other',
      '.well-known/x.txt=wk',
      'favicon.ico=icon',
      '.ojl-deploy-root=oyakonojikanlabo.jp\n',
    ]) {
      assert(after.includes(kept), kept);
    }
    assert.equal(read('index.html'), 'astro top page');
    assert.equal(read('react-app.html'), 'react');
    assert.equal(read('410.html'), '410');
    const htaccess = read('.htaccess');
    assert(
      htaccess.includes('XServerSetting') &&
        htaccess.includes('^new$') &&
        !htaccess.includes('^old$'),
    );
    rmSync(root, { recursive: true, force: true });
  });

  it('デプロイ先のマーカーがなければ何も変更せずに停止する', async () => {
    const { root, remote, env, snapshot } = setup();
    rmSync(path.join(remote, '.ojl-deploy-root'));
    const before = snapshot();
    await assert.rejects(deploy(env), /ssh が失敗しました/);
    assert.deepEqual(snapshot(), before);
    rmSync(root, { recursive: true, force: true });
  });
});
