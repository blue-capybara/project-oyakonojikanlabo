import type { ArticleModel } from '../../lib/content/models';
import { formatDotDate, narrowSrcSet } from '../../lib/content/text';

interface Props {
  article: ArticleModel;
  /** 連載目次を差し込み済みの本文HTML（buildArticleBodyHtml の結果） */
  bodyHtml: string;
}

/**
 * 記事詳細の本体。Astroでは静的HTMLとして出力し（JSは送らない）、
 * プレビューではブラウザーで同じ部品を描画します。
 */
export default function ArticleView({ article, bodyHtml }: Props) {
  const label = article.tags[0]?.name;
  const narrow = article.image?.srcSet ? narrowSrcSet(article.image.srcSet) : null;
  const dateText = formatDotDate(article.date);
  const navigation = article.seriesNavigation;
  return (
    <article className="article" data-article-id={article.databaseId}>
      {article.image && (
        <figure className="article__hero">
          {narrow ? (
            <picture>
              <source media="(min-width: 768px)" srcSet={article.image.srcSet!} sizes="100vw" />
              <img
                src={article.image.src}
                srcSet={narrow}
                sizes="100vw"
                width={article.image.width ?? undefined}
                height={article.image.height ?? undefined}
                alt={article.image.alt}
                fetchPriority="high"
                decoding="async"
              />
            </picture>
          ) : (
            <img
              src={article.image.src}
              srcSet={article.image.srcSet ?? undefined}
              sizes={article.image.srcSet ? '100vw' : undefined}
              width={article.image.width ?? undefined}
              height={article.image.height ?? undefined}
              alt={article.image.alt}
              fetchPriority="high"
              decoding="async"
            />
          )}
        </figure>
      )}
      <div className="article__column">
        <header className="article__header">
          {navigation ? (
            <>
              <span className="pill pill--yellow">連載　第{navigation.episodeNumber}回</span>
              <p className="article__series">
                <a href={navigation.series.path}>{navigation.series.title}</a>
              </p>
            </>
          ) : (
            label && <span className="pill pill--yellow">{label}</span>
          )}
          <h1 className="article__title">{article.title}</h1>
          {dateText && (
            <p className="article__meta">
              <time dateTime={article.date ?? undefined}>{dateText}</time>
            </p>
          )}
          <div className="dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </header>
        <div className="wp-content" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
        {article.tags.length > 0 && (
          <ul className="article__tags" aria-label="タグ">
            {article.tags.map((tag) => (
              <li key={tag.slug}>
                <a href={`/tag/${encodeURIComponent(tag.slug)}`}>#{tag.name}</a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
