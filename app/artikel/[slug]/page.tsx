import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ArticleSiteHeader from "@/components/article-site-header";
import { ArticleDetailContent } from "@/components/article-localized-view";
import { getArticleAuthor, getArticleCoverUrl, getPublishedArticle, getPublishedArticleSlugs } from "@/lib/articles";
import { siteUrl } from "@/lib/seo";

export const revalidate = 300;

type ArticlePageProps = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const slugs = await getPublishedArticleSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedArticle(slug);
  if (!article) return { robots: { index: false, follow: false } };

  const articleTitle = article.title;
  const articleExcerpt = article.excerpt;
  const title = article.seo_title?.trim() || articleTitle;
  const description = article.seo_description?.trim() || articleExcerpt;
  const canonical = new URL(`/artikel/${encodeURIComponent(article.slug)}`, siteUrl).toString();
  const cover = getArticleCoverUrl(article.cover_key);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonical,
      publishedTime: article.published_at,
      authors: [getArticleAuthor(article)],
      ...(cover ? { images: [{ url: cover, alt: article.title }] } : {}),
    },
    twitter: {
      card: cover ? "summary_large_image" : "summary",
      title,
      description,
      ...(cover ? { images: [cover] } : {}),
    },
  };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { slug } = await params;
  const article = await getPublishedArticle(slug);
  if (!article) notFound();

  const cover = getArticleCoverUrl(article.cover_key);
  return (
    <main className="article-site-page">
      <ArticleSiteHeader />
      <ArticleDetailContent article={article} cover={cover} baseUrl={siteUrl.toString()} />
    </main>
  );
}
