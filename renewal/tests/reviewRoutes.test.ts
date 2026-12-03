import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyPath, internalPath } from '../src/lib/review/routes.ts';

const implemented = new Set([
  '/',
  '/pandorobou-202611',
  '/series/toyotakazuhiko',
  '/触れる図鑑紙ヒコーキ',
]);
const ORIGIN = 'http://localhost:4321';

test('サイト内のリンクを復号済みのパスにする', () => {
  assert.equal(internalPath('/pandorobou-202611/', ORIGIN), '/pandorobou-202611');
  assert.equal(
    internalPath('https://oyakonojikanlabo.jp/series/toyotakazuhiko?x=1', ORIGIN),
    '/series/toyotakazuhiko',
  );
  assert.equal(
    internalPath(
      '/%E8%A7%A6%E3%82%8C%E3%82%8B%E5%9B%B3%E9%91%91%E7%B4%99%E3%83%92%E3%82%B3%E3%83%BC%E3%82%AD',
      ORIGIN,
    ),
    '/触れる図鑑紙ヒコーキ',
  );
  assert.equal(internalPath('https://shop.oyakonojikanlabo.jp/x', ORIGIN), null);
  assert.equal(internalPath('mailto:a@example.com', ORIGIN), null);
});

test('実装済み・未実装・未確定・別管理・ページなしを判定する', () => {
  assert.equal(classifyPath('/', implemented).status, 'implemented');
  assert.equal(classifyPath('/触れる図鑑紙ヒコーキ', implemented).status, 'implemented');
  for (const path of [
    '/archive',
    '/event',
    '/event/abc',
    '/event/abc/reserve',
    '/tag/abc',
    '/search',
    '/company-profile',
    '/contact',
    '/privacy-policy',
    '/notationbased',
    '/monzukuri-bu/arai',
    '/pico',
  ]) {
    assert.equal(classifyPath(path, implemented).status, 'unimplemented', path);
  }
  assert.equal(classifyPath('/series', implemented).status, 'undecided');
  assert.equal(classifyPath('/oyako-brands', implemented).status, 'separate');
  assert.equal(classifyPath('/lp/sunsunkidsvillage', implemented).status, 'separate');
  assert.equal(classifyPath('/old-deleted-post', implemented).status, 'missing');
  // 仮の移動先を付けたリンクは、移動できても未確定として示す
  assert.equal(classifyPath('/', implemented, true).status, 'undecided');
});
