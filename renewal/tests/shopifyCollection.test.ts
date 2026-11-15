import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatYen, parseProductTitle, toGoodsItems } from '../src/lib/shopify/collection.ts';

test('Shopifyの商品名を作品名・商品名・セット内容に分ける', () => {
  assert.deepEqual(
    parseProductTitle('【ねないこだれだ】ねないこだれだセット ver.G(指人形/おりがみ/パズル)'),
    {
      work: 'ねないこだれだ',
      name: 'ねないこだれだセット ver.G',
      contents: '指人形/おりがみ/パズル',
    },
  );
  assert.deepEqual(parseProductTitle('【ノンタン】ノンタンセット ver.H(6種セット)'), {
    work: 'ノンタン',
    name: 'ノンタンセット ver.H',
    contents: '6種セット',
  });
  assert.deepEqual(parseProductTitle('絵本のブランケット'), {
    work: null,
    name: '絵本のブランケット',
    contents: null,
  });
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
  assert.equal(items[0].image, 'https://cdn.example/a.jpg?v=1&width=400');
  assert.equal(formatYen(3346), '¥3,346');
});
