import { rewriteInternalLinks } from '../../lib/content/links';
import type { SeriesModel } from '../../lib/content/models';
import { formatDotDate, formatMonthDay } from '../../lib/content/text';

interface Props {
  series: SeriesModel;
}

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * 連載画像の sizes。900px以上は2列で、4:5の枠に object-fit: cover で表示するため（article.css .series__visual）、
 * 横長の画像は枠の幅より大きく描画されます。その拡大率を掛けた幅を指定します。
 * 列幅は1216px以上で524px（(1120 - 72) / 2）、それ未満は (100vw - 余白・列間 約140px) / 2 です。
 */
const seriesVisualSizes = ({ width, height }: NonNullable<SeriesModel['image']>) => {
  const scale = Math.max(1, 1.25 * (width && height ? width / height : 16 / 9));
  return `(min-width: 1216px) ${Math.ceil(524 * scale)}px, (min-width: 900px) calc((100vw - 140px) * ${(scale / 2).toFixed(3)}), 100vw`;
};

/** 連載紹介ページの本体。公開版とプレビュー版で共通です。 */
export default function SeriesView({ series }: Props) {
  // デザインの既定表示「新しい順」。並べ替えの切替は後続で検討します。
  const episodes = [...series.episodes].sort((a, b) => b.episodeNumber - a.episodeNumber);
  const lastUpdated = series.episodes.reduce<string | null>(
    (latest, episode) =>
      episode.publishedAt && (!latest || episode.publishedAt > latest)
        ? episode.publishedAt
        : latest,
    null,
  );
  const first = series.episodes.find((episode) => episode.episodeNumber === 1);
  return (
    <div className="series">
      <nav className="breadcrumb" aria-label="パンくず">
        <a href="/">トップ</a>
        <span aria-hidden="true">›</span>
        <a href="/archive">読み物</a>
        <span aria-hidden="true">›</span>
        <span aria-current="page">連載</span>
      </nav>
      {/* 画像はタイトルの直後に置き、SPではその順に、900px以上ではCSSグリッドで右列に表示します（二重出力しない） */}
      <header className="series__header">
        <div className="eyebrow eyebrow--gold">SERIES</div>
        <h1 className="series__title">{series.title}</h1>
        {series.image && (
          <figure className="series__visual">
            <img
              src={series.image.src}
              srcSet={series.image.srcSet ?? undefined}
              sizes={series.image.srcSet ? seriesVisualSizes(series.image) : undefined}
              width={series.image.width ?? undefined}
              height={series.image.height ?? undefined}
              alt={series.image.alt}
              fetchPriority="high"
            />
          </figure>
        )}
        <p className="series__status">
          <span className="pill pill--yellow">
            {series.seriesStatus === 'completed' ? '完結' : '連載中'}
          </span>
          {series.totalEpisodes ? <span>全{series.totalEpisodes}回</span> : null}
          <span>{series.publishedCount}回公開</span>
          {lastUpdated && (
            <>
              <span className="series__sep" aria-hidden="true">
                ｜
              </span>
              <span>
                最終更新 <time dateTime={lastUpdated}>{formatDotDate(lastUpdated)}</time>
              </span>
            </>
          )}
        </p>
        <div
          className="wp-content series__lead"
          dangerouslySetInnerHTML={{ __html: rewriteInternalLinks(series.contentHtml) }}
        />
        {first ? (
          <a className="button-line series__cta" href={first.path}>
            第1回から読む　→
          </a>
        ) : (
          <p className="series__empty series__cta">記事の公開を準備しています。</p>
        )}
      </header>
      <section className="series__episodes" aria-labelledby="series-episodes">
        <div className="section-heading">
          <span className="eyebrow eyebrow--gold">EPISODES</span>
          <h2 id="series-episodes">連載の回</h2>
        </div>
        <ol className="episode-list">
          {series.upcomingEpisodes
            .filter(
              (upcoming) =>
                !series.episodes.some((e) => e.episodeNumber === upcoming.episodeNumber),
            )
            .sort((a, b) => b.episodeNumber - a.episodeNumber)
            .map((upcoming) => (
              <li key={`upcoming-${upcoming.episodeNumber}`} className="episode episode--upcoming">
                <span className="episode__number">
                  <span>第</span>
                  <span className="episode__digits">{pad(upcoming.episodeNumber)}</span>
                  <span>回</span>
                </span>
                <span className="episode__body">
                  <time dateTime={upcoming.scheduledAt}>
                    {formatMonthDay(upcoming.scheduledAt)}
                  </time>{' '}
                  公開予定
                </span>
              </li>
            ))}
          {episodes.map((episode) => (
            <li key={episode.databaseId}>
              <a className="episode" href={episode.path}>
                <span className="episode__number" aria-label={`第${episode.episodeNumber}回`}>
                  <span aria-hidden="true">第</span>
                  <span className="episode__digits" aria-hidden="true">
                    {pad(episode.episodeNumber)}
                  </span>
                  <span aria-hidden="true">回</span>
                </span>
                <span className="episode__image">
                  {episode.imageUrl ? (
                    <img src={episode.imageUrl} alt="" loading="lazy" decoding="async" />
                  ) : null}
                </span>
                <span className="episode__body">
                  {episode.publishedAt && (
                    <time className="episode__date" dateTime={episode.publishedAt}>
                      {formatDotDate(episode.publishedAt)}
                    </time>
                  )}
                  <span className="episode__title">{episode.title}</span>
                  {episode.preview && <span className="pill pill--pink">未公開（プレビュー）</span>}
                </span>
                <span className="episode__more" aria-hidden="true">
                  読む　→
                </span>
              </a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
