import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heroCopy, selectFeatureEntries } from '../src/lib/content/features.ts';
import type { ArticleModel, SeriesModel } from '../src/lib/content/models.ts';

const series = (databaseId: number, slug: string, date: string, showInFeatured: boolean) =>
  ({
    databaseId,
    slug,
    title: slug,
    date,
    excerpt: '',
    contentHtml: '',
    image: null,
    showInFeatured,
  }) as unknown as SeriesModel;
const article = (databaseId: number, slug: string, categories: string[]) =>
  ({
    databaseId,
    slug,
    title: `記事${databaseId}`,
    excerpt: '',
    contentHtml: '',
    image: null,
    categories: categories.map((name) => ({ name, slug: name.toLowerCase() })),
  }) as unknown as ArticleModel;

test('掲載指定のある連載だけを新しい順に先頭へ置き、/series/<slug> へ誘導する', () => {
  const entries = selectFeatureEntries(
    [
      series(1, 'old', '2026-01-01', true),
      series(2, 'hidden', '2026-12-01', false),
      series(3, 'new', '2026-10-01', true),
    ],
    [{ id: 'f1', article: article(10, 'post-a', ['EVENT']) }],
  );
  assert.deepEqual(
    entries.map((entry) => entry.href),
    ['/series/new', '/series/old', '/post-a'],
  );
  assert.deepEqual(entries[0].labels, ['連載']);
  assert.equal(entries[0].articleId, undefined);
});

test('記事のラベルはカテゴリー名。複数なら選ばずに並べ、なければタイトルを入れない', () => {
  const [single, multiple, none] = selectFeatureEntries(
    [],
    [
      { id: 'a', article: article(1, 'a', ['EVENT']) },
      { id: 'b', article: article(2, 'b', ['GOODS', 'LIVING']) },
      { id: 'c', article: article(3, 'c', []) },
    ],
  );
  assert.deepEqual(single.labels, ['EVENT']);
  assert.deepEqual(multiple.labels, ['GOODS', 'LIVING']);
  assert.deepEqual(none.labels, []);
  assert.equal(single.articleId, 1);
});

test('ヒーロー：見出しが空なら正式タイトルだけ。補足文だけの入力は表示しない', () => {
  assert.deepEqual(heroCopy({ title: '正式', heroTitle: '短い見出し', heroSubtitle: '補足' }), {
    heading: '短い見出し',
    lead: '補足',
  });
  assert.deepEqual(heroCopy({ title: '正式', heroTitle: '短い見出し', heroSubtitle: '' }), {
    heading: '短い見出し',
    lead: '',
  });
  assert.deepEqual(heroCopy({ title: '正式', heroTitle: '', heroSubtitle: '補足だけ' }), {
    heading: '正式',
    lead: '',
  });
});

test('特集カードのタイトルは正式タイトルのまま。ヒーロー項目は別に引き継ぐ', () => {
  const withHero = {
    ...article(10, 'post-a', []),
    heroTitle: 'H',
    heroSubtitle: 'S',
  } as ArticleModel;
  const seriesHero = {
    ...series(1, 's', '2026-01-01', true),
    heroTitle: '',
    heroSubtitle: '残る補足',
  } as SeriesModel;
  const [first, second] = selectFeatureEntries([seriesHero], [{ id: 'f', article: withHero }]);
  assert.equal(first.title, 's');
  assert.equal(first.heroTitle, '');
  assert.equal(heroCopy(first).lead, '');
  assert.equal(second.title, '記事10');
  assert.equal(second.heroTitle, 'H');
  assert.equal(second.heroSubtitle, 'S');
});
