/**
 * データ元が未確定のトップページ要素（仮データ）。新しいCMS機能は作らず、
 * Claude Designの書き出しにある内容をそのまま置いています。確認環境では「仮」と表示します。
 * 正式なデータ元（Shopifyのコレクション、タグなど）が決まったら差し替えます。
 */
export const PROVISIONAL_GOODS = {
  title: '絵本の世界を楽しむセット',
  text: '大好きな絵本の世界を、くつしたやタオル、文房具、小物などで楽しめる組み合わせをご用意しました。自分の暮らしに迎えるのはもちろん、同じ作品が好きな方や、これから絵本に出会うお子さんへの贈りものにも。',
  collectionUrl: 'https://shop.oyakonojikanlabo.jp/collections/picture-book-sets',
  note: 'セットは単品で揃えるより、少しお求めやすくなっています。ギフトラッピングは商品とは別にお選びください。',
  items: [
    {
      id: '4560453164316',
      name: 'ねないこだれだセット ver.G',
      price: '¥3,346',
      image:
        'https://shop.oyakonojikanlabo.jp/cdn/shop/files/OY-SET-ND07_1.jpg?v=1787040920&width=400',
    },
    {
      id: '4560453164170',
      name: 'ノンタンセット ver.D',
      price: '¥1,366',
      image:
        'https://shop.oyakonojikanlabo.jp/cdn/shop/files/OY-SET-NT04_1.jpg?v=1782980775&width=400',
    },
    {
      id: '4560453164248',
      name: 'こんとあきセット ver.E',
      price: '¥1,732',
      image:
        'https://shop.oyakonojikanlabo.jp/cdn/shop/files/OY-SET-KA05_1.jpg?v=1782980775&width=400',
    },
    {
      id: '4560453164309',
      name: 'ねないこだれだセット ver.F',
      price: '¥2,336',
      image:
        'https://shop.oyakonojikanlabo.jp/cdn/shop/files/OY-SET-ND06_1.jpg?v=1787040920&width=400',
    },
  ],
} as const;

export const PROVISIONAL_BOOKS = [
  '星の王子さま',
  'きんぎょがにげた',
  'ぐりとぐら',
  'おおきなかぶ',
  'ぞうくんのさんぽ',
  'だるまちゃんとかみなりちゃん',
  'はじめてのおつかい',
  'ノラネコぐんだん',
  'こどものとも 70周年',
] as const;

/** トップの「この場所について」の文章（デザインの原稿をそのまま使用） */
export const ABOUT_COPY = {
  lead: '昔から好きだった色や形も、新しく見つけたときめきも、いまの自分の「好き」の真ん中に、ずっとあり続けてくれる。',
  text: '絵と文章が織りなす空間だからこそ、絵本でしか味わえない、特別な心が揺らぐ瞬間がある。お気に入りの一冊を飾るように、身につけるように。自分の心が踊る世界観を身にまとって、今日の気分で、大好きな「愛おしい物語」を散りばめていく。',
} as const;

export const BRANDS = [
  { name: 'PICO', text: '絵本とカフェの実店舗。世界観にふれる場所。', color: 'var(--color-pink)' },
  {
    name: 'えほんやさんMOE',
    text: '全国の書店のなかにある、絵本キャラクターグッズ専門店。',
    color: 'var(--color-yellow)',
  },
  {
    name: 'ママサポーター',
    text: 'ママの社会参加を支える、研究所の活動。',
    color: 'var(--color-green)',
  },
  {
    name: 'サンサンキッズヴィレッジ',
    text: '遊びながら学べる、就学前の知育ブランド。',
    color: 'var(--color-blue)',
  },
] as const;

/**
 * ヒーローの紹介見出しと補足文（比較用の仮文言）。キーはヒーローの移動先のパス。
 * 確認環境だけで使い、本番ビルドでは正式タイトルを表示します。CMSのデータ元は未作成です。
 */
export const PROVISIONAL_HERO_COPY: Record<string, { heading: string; lead: string }> = {
  '/series/toyotakazuhiko': {
    heading: 'ももんちゃんと、絵本のくつした。',
    lead: 'とよたかずひこさんに聞く、絵本づくりと誕生の物語',
  },
};
