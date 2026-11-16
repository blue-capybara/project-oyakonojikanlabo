import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listPagePath, pageParam, paginate } from '../src/lib/content/listing.ts';

test('全件を12件ずつ、重複・欠落なく分ける', () => {
  const items = Array.from({ length: 25 }, (_, i) => i);
  const pages = paginate(items);
  assert.deepEqual(
    pages.map((p) => [p.page, p.total, p.items.length, p.from, p.to]),
    [
      [1, 3, 12, 1, 12],
      [2, 3, 12, 13, 24],
      [3, 3, 1, 25, 25],
    ],
  );
  assert.deepEqual(
    pages.flatMap((p) => p.items),
    items,
  );
  assert.deepEqual(paginate([]), []);
  assert.equal(paginate(Array.from({ length: 12 })).length, 1);
});

test('1ページ目は基準のURL、2ページ目以降は /page/<n>', () => {
  assert.equal(listPagePath('/archive', 1), '/archive');
  assert.equal(listPagePath('/archive', 3), '/archive/page/3');
  assert.equal(listPagePath('/tag/nontan', 2), '/tag/nontan/page/2');
  assert.equal(pageParam(1), undefined);
  assert.equal(pageParam(2), 'page/2');
});
