/**
 * ビルド時にShopifyの公開JSON（/collections/<handle>.json と products.json）から商品を取得します。
 * 認証情報は使いません。価格はショップの設定どおり税込（taxes_included）です。
 * 並びはShopify管理画面のコレクションの並び順に従うため、掲載する商品はショップ側で選べます。
 */
import { SHOP_URL } from '../../config/site.ts';
import { stripHtml } from '../content/text.ts';

export interface GoodsItem {
  url: string;
  /** Shopifyの正式商品名。分解・省略せずにそのまま表示します */
  title: string;
  price: number;
  /** 画像の元URL。表示幅は imageAtWidth で指定します */
  image: string | null;
}

export interface GoodsCollection {
  title: string;
  url: string;
  /** コレクションの説明文をHTMLを除いた文字だけにし、段落ごとに分けたもの。未設定なら空の配列 */
  description: string[];
  /** コレクション画像（Shopify管理画面で登録）。未登録なら null */
  image: { src: string; alt: string } | null;
  /** Shopifyが返すコレクションの総商品数（products_count）。取得できなければ null（件数を表示しない） */
  total: number | null;
  /** 購入できる商品のうち、Shopifyの並び順で先頭から limit 件 */
  items: GoodsItem[];
}

/** 説明文のHTMLを、改行・段落の区切りを保ったまま文字だけの段落に分けます。 */
export const toParagraphs = (html: string | null | undefined) =>
  String(html ?? '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .split(/<br\s*\/?>|<\/(?:p|div|li|h[1-6])\s*>|\n/i)
    .map((part) => stripHtml(part))
    .filter(Boolean);

export const formatYen = (price: number) => `¥${price.toLocaleString('ja-JP')}`;

/** ShopifyのCDN画像に表示幅を付けます。 */
export const imageAtWidth = (src: string, width: number) =>
  `${src}${src.includes('?') ? '&' : '?'}width=${width}`;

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
        title: product.title.trim(),
        price: Math.min(...prices),
        image: image || null,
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

/** 取得に失敗したときは null を返し、ページ側では商品の代わりにオンラインショップへ案内します（記事の公開を止めないため）。 */
export const getGoodsCollection = (handle: string, limit = 4) => {
  const key = `${handle}:${limit}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        const base = new URL(`/collections/${encodeURIComponent(handle)}`, SHOP_URL).href;
        const [{ collection }, { products }] = await Promise.all([
          getJson<{
            collection: {
              title: string;
              /** コレクションの説明文（HTML）。公開JSONでは body_html ではなくこの項目名です */
              description?: string | null;
              products_count?: number;
              image?: { src?: string; alt?: string | null } | null;
            };
          }>(`${base}.json`),
          // shortcut: 1回で250件まで。250件を超えるコレクションを使うときはページ送りを追加する
          getJson<{ products: RawProduct[] }>(`${base}/products.json?limit=250`),
        ]);
        const items = toGoodsItems(products, SHOP_URL);
        if (items.length === 0) {
          console.warn(
            `[shopify] ${handle} に購入できる商品がないため、トップの商品欄はオンラインショップへの案内だけにします`,
          );
          return null;
        }
        // 未入力（空文字）は表示しないだけ。項目自体がないのは応答形式の変化なので、ログに残します
        if (!('description' in collection)) {
          console.warn(`[shopify] ${handle} の応答に description がないため、説明文を表示しません`);
        }
        const total = collection.products_count;
        return {
          title: collection.title,
          description: toParagraphs(collection.description),
          image: collection.image?.src
            ? { src: collection.image.src, alt: collection.image.alt?.trim() ?? '' }
            : null,
          url: base,
          total: typeof total === 'number' && Number.isInteger(total) && total > 0 ? total : null,
          items: items.slice(0, limit),
        };
      })().catch((error: Error) => {
        // 失敗は残さず、次の呼び出しで取り直します（開発サーバーで429などの一時的な失敗が残り続けないように）
        cache.delete(key);
        console.warn(
          `[shopify] ${handle} を取得できなかったため、トップの商品欄はオンラインショップへの案内だけにします: ${error.message}`,
        );
        return null;
      }),
    );
  }
  return cache.get(key)!;
};
