import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatYen,
  getGoodsCollection,
  imageAtWidth,
  toGoodsItems,
  toParagraphs,
} from '../src/lib/shopify/collection.ts';

test('説明文のHTMLを、段落の区切りを保って文字だけにする', () => {
  assert.deepEqual(toParagraphs(null), []);
  assert.deepEqual(
    toParagraphs(
      '<p>朝晩が<strong>冷える</strong>季節に。</p>\n<p>あたたかく&amp;楽しく。<br>二行目</p><script>alert(1)</script>',
    ),
    ['朝晩が 冷える 季節に。', 'あたたかく&楽しく。', '二行目'],
  );
  assert.deepEqual(toParagraphs('一段落目\n\n二段落目'), ['一段落目', '二段落目']);
});

test('在庫のない商品と価格のない商品を除き、在庫のある最安値を税込価格として使う', () => {
  const items = toGoodsItems(
    [
      {
        handle: 'a',
        title: '【A】Aセット(x)',
        images: [{ src: 'https://cdn.example/a.jpg?v=1' }],
        variants: [{ price: '3346', available: true }],
      },
      { handle: 'b', title: 'B', variants: [{ price: '1000', available: false }] },
      { handle: 'c', title: 'C', variants: [{ price: '', available: true }] },
      {
        handle: 'd',
        title: 'D',
        variants: [
          { price: '2000', available: true },
          { price: '1500', available: true },
          { price: '900', available: false },
        ],
      },
    ],
    'https://shop.example/',
  );
  assert.deepEqual(
    items.map((item) => [item.url, item.price]),
    [
      ['https://shop.example/products/a', 3346],
      ['https://shop.example/products/d', 1500],
    ],
  );
  assert.equal(items[0].image, 'https://cdn.example/a.jpg?v=1');
  assert.equal(items[0].title, '【A】Aセット(x)');
  assert.equal(
    imageAtWidth('https://cdn.example/a.jpg?v=1', 800),
    'https://cdn.example/a.jpg?v=1&width=800',
  );
  assert.equal(
    imageAtWidth('https://cdn.example/a.jpg', 300),
    'https://cdn.example/a.jpg?width=300',
  );
  assert.equal(formatYen(3346), '¥3,346');
});

test('取得に失敗した結果は残さず、次の呼び出しで取り直す', async (t) => {
  let fail = true;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (fail) return new Response('', { status: 404 });
    const body = String(url).includes('/products.json')
      ? {
          products: [
            { handle: 'a', title: '商品A', variants: [{ price: '1000', available: true }] },
          ],
        }
      : { collection: { title: 'テスト', description: '', products_count: 1 } };
    return Response.json(body);
  });
  t.mock.method(console, 'warn', () => {});
  assert.equal(await getGoodsCollection('cache-test'), null);
  fail = false;
  assert.equal((await getGoodsCollection('cache-test'))?.items[0]?.title, '商品A');
});
