import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArticleModel } from '../src/lib/content/models.ts';
import { collectTags, pickTags } from '../src/lib/content/tags.ts';

const article = (slug: string, date: string, tags: Array<[string, string]>) =>
  ({ slug, date, tags: tags.map(([slug, name]) => ({ slug, name })) }) as unknown as ArticleModel;

test('公開記事のあるタグだけを集計し、記事は新しい順・タグは名前順にする', () => {
  const tags = collectTags([
    article('a', '2026-01-01', [
      ['nontan', 'ノンタン'],
      ['events', 'イベント'],
    ]),
    article('b', '2026-03-01', [['nontan', 'ノンタン']]),
  ]);
  assert.deepEqual(
    tags.map((tag) => [tag.slug, tag.articles.map((item) => item.slug)]),
    [
      ['events', ['a']],
      ['nontan', ['b', 'a']],
    ],
  );
});

test('指定した順に選び、存在しないタグ・記事のないタグは出さない', () => {
  const tags = collectTags([
    article('a', '2026-01-01', [
      ['nontan', 'ノンタン'],
      ['events', 'イベント'],
    ]),
  ]);
  assert.deepEqual(
    pickTags(tags, ['nontan', 'missing', 'events']).map((tag) => tag.name),
    ['ノンタン', 'イベント'],
  );
});
