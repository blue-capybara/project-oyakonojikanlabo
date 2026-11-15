/**
 * ビルド時にShopifyの公開JSON（/collections/<handle>.json と products.json）から商品を取得します。
 * 認証情報は使いません。価格はショップの設定どおり税込（taxes_included）です。
 * 並びはShopify管理画面のコレクションの並び順に従うため、掲載する商品はショップ側で選べます。
 */
import { SHOP_URL } from '../../config/site.ts';

export interface GoodsItem {
  url: string;
  /** 商品名の先頭の【作品名】。ない商品は null */
  work: string | null;
  name: string;
  /** 商品名の末尾の（セット内容）。ない商品は null */
  contents: string | null;
  price: number;
  image: string | null;
}

export interface GoodsCollection {
  title: string;
  url: string;
  /** 購入できる商品の件数（公開JSONに出る商品のうち在庫のあるもの） */
  total: number;
  items: GoodsItem[];
}

/** 「【ねないこだれだ】ねないこだれだセット ver.G(指人形/おりがみ/パズル)」を作品名・商品名・内容に分けます。 */
export const parseProductTitle = (title: string): Pick<GoodsItem, 'work' | 'name' | 'contents'> => {
  const match = title.trim().match(/^(?:【([^】]+)】)?\s*(.+?)\s*(?:[（(]([^()（）]+)[)）])?$/);
  if (!match) return { work: null, name: title.trim(), contents: null };
  return {
    work: match[1]?.trim() || null,
    name: match[2].trim(),
    contents: match[3]?.trim() || null,
  };
};

export const formatYen = (price: number) => `¥${price.toLocaleString('ja-JP')}`;

interface RawProduct {
  handle: string;
  title: string;
  images?: Array<{ src?: string }>;
  variants?: Array<{ price?: string; available?: boolean }>;
}

/** 公開JSONの商品を表示用に変換します。在庫のない商品と価格を読めない商品は除きます。 */
export const toGoodsItems = (products: RawProduct[], origin: string): GoodsItem[] =>
  products.flatMap((product) => {
    const variants = (product.variants ?? []).filter((variant) => variant.available);
    const prices = variants
      .map((variant) => Number(variant.price))
      .filter((price) => Number.isFinite(price) && price > 0);
    if (!product.handle || prices.length === 0) return [];
    const image = product.images?.[0]?.src;
    return [
      {
        url: new URL(`/products/${encodeURIComponent(product.handle)}`, origin).href,
        ...parseProductTitle(product.title),
        price: Math.min(...prices),
        image: image ? `${image}${image.includes('?') ? '&' : '?'}width=400` : null,
      },
    ];
  });

/** 429（アクセス過多）と5xxは、Retry-After（なければ数秒）待って3回まで試します。 */
const getJson = async <T>(url: string, attempt = 1): Promise<T> => {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
  });
  if ((response.status === 429 || response.status >= 500) && attempt < 3) {
    const wait = Math.min(Number(response.headers.get('retry-after')) || attempt * 3, 15);
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    return getJson<T>(url, attempt + 1);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return (await response.json()) as T;
};

const cache = new Map<string, Promise<GoodsCollection | null>>();

/** 取得に失敗したときは null を返し、ページ側でセクションを出しません（記事の公開を止めないため）。 */
export const getGoodsCollection = (handle: string, limit = 4) => {
  const key = `${handle}:${limit}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        const base = new URL(`/collections/${encodeURIComponent(handle)}`, SHOP_URL).href;
        const [{ collection }, { products }] = await Promise.all([
          getJson<{ collection: { title: string } }>(`${base}.json`),
          // shortcut: 1回で250件まで。250件を超えるコレクションを使うときはページ送りを追加する
          getJson<{ products: RawProduct[] }>(`${base}/products.json?limit=250`),
        ]);
        const items = toGoodsItems(products, SHOP_URL);
        if (items.length === 0) return null;
        return {
          title: collection.title,
          url: base,
          total: items.length,
          items: items.slice(0, limit),
        };
      })().catch((error: Error) => {
        console.warn(
          `[shopify] ${handle} を取得できなかったため、今月の道具を表示しません: ${error.message}`,
        );
        return null;
      }),
    );
  }
  return cache.get(key)!;
};
