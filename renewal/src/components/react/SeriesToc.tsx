import { formatSeriesScheduledDate, seriesTocRows } from '../../../../src/lib/seriesToc.mjs';
import type { SeriesNavigationModel } from '../../lib/content/models';

interface Props {
  navigation: SeriesNavigationModel;
  currentTitle: string;
}

/** 記事内の連載目次。既存の行生成（seriesTocRows）を使い、公開版とプレビュー版で共通にします。 */
export default function SeriesToc({ navigation, currentTitle }: Props) {
  // seriesTocRows が参照するのは回番号・題名・パス・preview だけです（公開日は使いません）。
  const rows = seriesTocRows(navigation as unknown as Parameters<typeof seriesTocRows>[0], {
    title: currentTitle,
  });
  const { previous, next } = navigation;
  return (
    <nav className="series-toc" aria-label="連載の目次">
      <div className="series-toc__label">SERIES</div>
      <p className="series-toc__title">
        <a href={navigation.series.path}>{navigation.series.title}</a>
      </p>
      <ol className="series-toc__list">
        {rows.map((row) =>
          row.type === 'upcoming' ? (
            <li key={row.episodeNumber} className="series-toc__item is-upcoming">
              <span className="series-toc__number">第{row.episodeNumber}回</span>
              <span>
                <time dateTime={row.scheduledAt}>{formatSeriesScheduledDate(row.scheduledAt)}</time>
                公開予定
              </span>
            </li>
          ) : row.current ? (
            <li key={row.episodeNumber} className="series-toc__item is-current" aria-current="page">
              <span className="series-toc__number">第{row.episodeNumber}回</span>
              <span>{row.title}</span>
              <span className="series-toc__badge">この記事</span>
            </li>
          ) : (
            <li key={row.episodeNumber} className="series-toc__item">
              <span className="series-toc__number">第{row.episodeNumber}回</span>
              <a href={row.path ?? undefined}>{row.title}</a>
            </li>
          ),
        )}
      </ol>
      {(previous || next) && (
        <div className="series-toc__pager">
          {previous ? (
            <a className="series-toc__prev" href={previous.path}>
              ← 第{previous.episodeNumber}回
            </a>
          ) : (
            <span />
          )}
          {next && (
            <a className="series-toc__next" href={next.path}>
              第{next.episodeNumber}回 →
            </a>
          )}
        </div>
      )}
      <a className="series-toc__more" href={navigation.series.path}>
        連載の紹介を見る　→
      </a>
    </nav>
  );
}
