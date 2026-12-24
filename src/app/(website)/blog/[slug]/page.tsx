import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { Calendar, Clock, User, ArrowLeft, Share2, CheckCircle2, ArrowRight } from "lucide-react";
import PageHeader from "../../components/layout/PageHeader";
import {
  SITE_URL,
  buildAbsoluteUrl,
  buildBreadcrumbSchema,
  createWebsiteMetadata,
} from "../../components/lib/seo";
import { BLOG_ARTICLES, getBlogBySlug } from "../../data/blogData";

export function generateStaticParams() {
  return BLOG_ARTICLES.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = getBlogBySlug(slug);
  if (!article) {
    return createWebsiteMetadata({
      title: "Article Not Found",
      description: "Requested blog article could not be found.",
      path: `/blog/${slug}`,
      robots: { index: false, follow: false },
    });
  }

  return createWebsiteMetadata({
    title: article.metaTitle,
    description: article.metaDescription,
    path: `/blog/${article.slug}`,
    type: "article",
    image: article.featuredImage,
    imageAlt: article.imageAlt,
    keywords: article.keywords,
    ogTitle: article.metaTitle,
    ogDescription: article.metaDescription,
  });
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getBlogBySlug(slug);

  if (!article) {
    notFound();
  }

  const canonicalUrl = buildAbsoluteUrl(`/blog/${article.slug}`);
  const related = BLOG_ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);

  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
    { name: article.title, path: `/blog/${article.slug}` },
  ]);

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.metaDescription,
    image: [buildAbsoluteUrl(article.featuredImage)],
    datePublished: article.publishedAt,
    dateModified: article.publishedAt,
    author: {
      "@type": "Organization",
      name: article.author.name,
    },
    publisher: {
      "@type": "Organization",
      name: "CST Sports",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: buildAbsoluteUrl("/images/website/CSTCricketAcademyLogo.png"),
      },
    },
    mainEntityOfPage: canonicalUrl,
  };

  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedTitle = encodeURIComponent(article.title);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      <PageHeader
        title={article.title}
        eyebrow={article.category}
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Blog", href: "/blog" },
        ]}
        current={article.category}
      />

      <section className="saas-section saas-section--white">
        <div className="saas-container" style={{ maxWidth: "920px" }}>
          <Link
            href="/blog"
            className="d-inline-flex align-items-center gap-2 text-decoration-none fw-semibold mb-4"
            style={{ fontSize: "13.5px", color: "#10243A" }}
          >
            <ArrowLeft size={15} />
            <span>Back to All Articles</span>
          </Link>

          <article>
            {/* Meta & Author Bar */}
            <div
              className="d-flex flex-wrap align-items-center gap-4 pb-4 mb-4"
              style={{ borderBottom: "1px solid #E3EAF3", fontSize: "13.5px", color: "#687487" }}
            >
              <span className="d-inline-flex align-items-center gap-2 fw-semibold text-dark">
                <User size={15} color="#FF6B35" />
                {article.author.name} ({article.author.role})
              </span>
              <span className="d-inline-flex align-items-center gap-2">
                <Calendar size={15} color="#073F3A" />
                {article.publishedAt}
              </span>
              <span className="d-inline-flex align-items-center gap-2">
                <Clock size={15} color="#073F3A" />
                {article.readTime}
              </span>
            </div>

            {/* Featured Image */}
            <div
              className="mb-5"
              style={{
                borderRadius: "20px",
                overflow: "hidden",
                border: "1px solid #E3EAF3",
                aspectRatio: "16 / 9",
              }}
            >
              <img
                src={article.featuredImage}
                alt={article.imageAlt}
                width={920}
                height={518}
                fetchPriority="high"
                decoding="async"
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
            </div>

            {/* Lead Excerpt */}
            <p
              className="p-4 rounded-4 mb-5"
              style={{
                background: "#F7F9FC",
                borderLeft: "4px solid #FF6B35",
                fontSize: "16.5px",
                lineHeight: "1.75",
                color: "#142238",
                fontWeight: 500,
              }}
            >
              {article.excerpt}
            </p>

            {/* Body Sections */}
            <div className="d-grid gap-5">
              {article.sections.map((sec) => (
                <section key={sec.heading}>
                  <h2 className="saas-h2" style={{ fontSize: "24px", marginBottom: "14px" }}>
                    {sec.heading}
                  </h2>
                  <div className="d-grid gap-3">
                    {sec.paragraphs.map((p) => (
                      <p
                        key={p}
                        style={{
                          fontSize: "15.5px",
                          lineHeight: "1.8",
                          color: "#475569",
                          margin: 0,
                        }}
                      >
                        {p}
                      </p>
                    ))}
                  </div>
                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="list-unstyled d-grid gap-2 mt-4">
                      {sec.bullets.map((b) => (
                        <li
                          key={b}
                          className="d-flex align-items-start gap-2"
                          style={{ fontSize: "15px", color: "#142238", fontWeight: 500 }}
                        >
                          <CheckCircle2
                            size={18}
                            color="#073F3A"
                            className="flex-shrink-0 mt-1"
                          />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {/* Contextual Platform Links */}
            <div
              className="mt-5 p-4 rounded-4"
              style={{ background: "#F7F9FC", border: "1px solid #E3EAF3" }}
            >
              <h2 className="saas-h3 mb-2">Explore CST Sports MIS Modules</h2>
              <p style={{ fontSize: "13.5px", color: "#687487", marginBottom: "14px" }}>
                See how our cloud Cricket Academy Management Software handles daily workflows end to end:
              </p>
              <div className="d-flex flex-wrap gap-2">
                <Link href="/features" className="btn btn-sm btn-outline-dark rounded-pill px-3">
                  15 Software Modules
                </Link>
                <Link href="/solutions" className="btn btn-sm btn-outline-dark rounded-pill px-3">
                  Cricket ERP Solutions
                </Link>
                <Link href="/ground-booking" className="btn btn-sm btn-outline-dark rounded-pill px-3">
                  Cricket Ground Management
                </Link>
                <Link href="/matches" className="btn btn-sm btn-outline-dark rounded-pill px-3">
                  Matches &amp; Scorecards
                </Link>
                <Link href="/price" className="btn btn-sm btn-outline-dark rounded-pill px-3">
                  Plans &amp; 1-Month Free Trial
                </Link>
                <Link href="/mobile-app" className="btn btn-sm btn-outline-dark rounded-pill px-3">
                  Flutter Android App
                </Link>
                <Link href="/contact#demo-form" className="btn btn-sm btn-dark rounded-pill px-3">
                  Book a Free Live Demo
                </Link>
              </div>
            </div>

            {/* Social Sharing Box */}
            <div
              className="mt-5 p-4 rounded-4 d-flex flex-wrap align-items-center justify-content-between gap-3"
              style={{ background: "#F7F9FC", border: "1px solid #E3EAF3" }}
            >
              <div className="d-flex align-items-center gap-2 fw-bold text-dark">
                <Share2 size={17} color="#FF6B35" />
                <span>Share This Guide</span>
              </div>
              <div className="d-flex flex-wrap gap-2">
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm btn-outline-dark rounded-pill px-3"
                >
                  LinkedIn
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm btn-outline-dark rounded-pill px-3"
                >
                  X (Twitter)
                </a>
                <a
                  href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm btn-outline-success rounded-pill px-3"
                >
                  WhatsApp
                </a>
                <a
                  href={`mailto:?subject=${encodedTitle}&body=${encodedUrl}`}
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3"
                >
                  Email
                </a>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Related Articles */}
      <section className="saas-section">
        <div className="saas-container">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
            <h2 className="saas-h2 mb-0" style={{ fontSize: "26px" }}>
              Related <em>Articles</em>
            </h2>
            <Link href="/blog" className="saas-btn saas-btn--outline">
              <span>All Insights</span>
              <ArrowRight size={15} />
            </Link>
          </div>

          <div className="row g-4">
            {related.map((item) => (
              <div key={item.slug} className="col-md-4">
                <article className="saas-card h-100 d-flex flex-column justify-content-between">
                  <div>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "#FF6B35",
                        textTransform: "uppercase",
                      }}
                    >
                      {item.category}
                    </span>
                    <h3 className="saas-h3 mt-2">{item.title}</h3>
                    <p style={{ fontSize: "13px", color: "#687487", lineHeight: "1.6" }}>
                      {item.excerpt}
                    </p>
                  </div>
                  <Link
                    href={`/blog/${item.slug}`}
                    className="d-inline-flex align-items-center gap-2 text-decoration-none fw-bold mt-2"
                    style={{ fontSize: "13px", color: "#FF6B35" }}
                  >
                    <span>Read Article</span>
                    <ArrowRight size={14} />
                  </Link>
                </article>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
