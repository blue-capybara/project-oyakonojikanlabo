import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  localizePreviewLink,
  parsePreviewLocation,
  toPreviewResult,
} from '../src/lib/preview/api.ts';

const fixture = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`../src/fixtures/preview-${name}.json`, import.meta.url), 'utf8'),
  );
const localize = (href: string) => localizePreviewLink(href, 'https://review.example', '/preview/');

test('既存のCMSが発行するURL形式（?p=&series_preview=1#token=）を読み取る', () => {
  assert.deepEqual(parsePreviewLocation('?p=123&series_preview=1', '#token=abc.def'), {
    id: 123,
    token: 'abc.def',
  });
});

test('IDやトークンが不正なら読み取らない', () => {
  assert.equal(parsePreviewLocation('?p=0', '#token=a'), null);
  assert.equal(parsePreviewLocation('?p=-1', '#token=a'), null);
  assert.equal(parsePreviewLocation('?p=1.5', '#token=a'), null);
  assert.equal(parsePreviewLocation('?p=abc', '#token=a'), null);
  assert.equal(parsePreviewLocation('?p=1', ''), null);
  assert.equal(parsePreviewLocation('?p=1', `#token=${'a'.repeat(257)}`), null);
  // クエリにトークンを置いても使わない（サーバーログに残る位置のため）
  assert.equal(parsePreviewLocation('?p=1&token=abc', ''), null);
});

test('未公開回のステージングURLは、表示中のプレビュー画面へ付け替える', () => {
  assert.equal(
    localize('https://stg.oyakonojikanlabo.jp/preview?p=9&series_preview=1#token=t'),
    '/preview/?p=9&series_preview=1#token=t',
  );
  // 公開済みの回・外部URLはそのまま
  assert.equal(localize('/series-toyota-kazuhiko-1'), '/series-toyota-kazuhiko-1');
  assert.equal(
    localize('https://shop.oyakonojikanlabo.jp/products/1'),
    'https://shop.oyakonojikanlabo.jp/products/1',
  );
  assert.equal(
    localize('https://stg.oyakonojikanlabo.jp/preview'),
    'https://stg.oyakonojikanlabo.jp/preview',
  );
});

test('記事の応答を表示用モデルへ変換する', () => {
  const result = toPreviewResult(fixture('post'), localize);
  assert.equal(result.type, 'post');
  if (result.type !== 'post') return;
  assert.equal(result.status, 'draft');
  assert.equal(result.article.title, '【架空データ】下書きの連載第3回 & 表示確認');
  assert.equal(result.article.customCss?.includes('header'), true);
  assert.equal(result.article.tags[0]?.slug, 'fixture');
  const navigation = result.article.seriesNavigation;
  assert.ok(navigation);
  assert.equal(navigation.episodeNumber, 3);
  assert.equal(navigation.series.path, '/preview/?p=900000&series_preview=1#token=fixture-token');
  assert.equal(navigation.previous?.path, '/series-toyota-kazuhiko-2');
  assert.equal(navigation.series.upcomingEpisodes[0]?.episodeNumber, 4);
});

test('CMSが未対応の項目（date・tags・customCss）が無くても表示できる', () => {
  const result = toPreviewResult(
    {
      type: 'post',
      id: 5,
      title: 'T',
      content: '<p>x</p>',
      excerpt: '',
      status: 'future',
      featured_image_url: null,
      seriesNavigation: null,
    },
    localize,
  );
  assert.equal(result.type, 'post');
  if (result.type !== 'post') return;
  assert.equal(result.article.date, null);
  assert.deepEqual(result.article.tags, []);
  assert.equal(result.article.customCss, null);
  assert.equal(result.postType, 'post');
  assert.equal('customJs' in result.article, false);
  assert.equal(result.article.seriesNavigation, null);
  // CMS未反映の応答（heroTitle・heroSubtitle なし）は空文字
  assert.equal(result.article.heroTitle, '');
  assert.equal(result.article.heroSubtitle, '');
});

test('ヒーロー項目：記事はJSON直下（入力あり）、連載は series 直下（空欄）を読む', () => {
  const post = toPreviewResult(fixture('post'), localize);
  assert.ok(post.type === 'post');
  assert.equal(post.article.heroTitle, '【架空データ】ヒーロー用見出し');
  assert.equal(post.article.heroSubtitle, '【架空データ】ヒーローの補足文');
  // 正式タイトルは変えない
  assert.equal(post.article.title, '【架空データ】下書きの連載第3回 & 表示確認');
  const series = toPreviewResult(fixture('series'), localize);
  assert.ok(series.type === 'series');
  assert.equal(series.series.heroTitle, '');
  assert.equal(series.series.heroSubtitle, '');
  // null など文字列以外も空文字
  const odd = toPreviewResult({ ...fixture('post'), heroTitle: null, heroSubtitle: 1 }, localize);
  assert.ok(odd.type === 'post');
  assert.equal(odd.article.heroTitle, '');
  assert.equal(odd.article.heroSubtitle, '');
});

test('連載の応答を変換し、未公開回のリンクを付け替える', () => {
  const result = toPreviewResult(fixture('series'), localize);
  assert.equal(result.type, 'series');
  if (result.type !== 'series') return;
  assert.equal(result.series.episodes.length, 3);
  const draft = result.series.episodes.find((episode) => episode.preview);
  assert.equal(draft?.path, '/preview/?p=900001&series_preview=1#token=fixture-token');
  assert.equal(result.series.image, null);
});

test('想定外の応答は例外にする', () => {
  assert.throws(() => toPreviewResult({ type: 'page' }, localize));
  assert.throws(() => toPreviewResult(null, localize));
});

test('固定ページ：type post に postType page が付いた応答を受け入れる', () => {
  const result = toPreviewResult(
    {
      type: 'post',
      postType: 'page',
      id: 7,
      title: '固定ページ',
      content: '<p>本文</p>',
      excerpt: '',
      status: 'draft',
      featured_image_url: null,
      seriesNavigation: null,
      customJs: 'alert(1)',
    },
    localize,
  );
  assert.equal(result.type, 'post');
  if (result.type !== 'post') return;
  assert.equal(result.postType, 'page');
  assert.equal(result.article.contentHtml, '<p>本文</p>');
  assert.equal(result.article.seriesNavigation, null);
  // customJs が届いても表示用モデルには入れません（廃止済み）
  assert.equal('customJs' in result.article, false);
});
