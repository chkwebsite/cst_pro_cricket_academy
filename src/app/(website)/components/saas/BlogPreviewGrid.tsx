import React from "react";
import Link from "next/link";
import { Calendar, Clock, ArrowRight } from "lucide-react";
import { BLOG_ARTICLES } from "../../data/blogData";

export default function BlogPreviewGrid({
  limit,
}: {
  limit?: number;
}) {
  const articles = limit ? BLOG_ARTICLES.slice(0, limit) : BLOG_ARTICLES;

  return (
    <div className="row g-4">
      {articles.map((post) => (
        <div key={post.slug} className="col-md-6 col-lg-3">
          <article className="saas-card p-0 overflow-hidden h-100 d-flex flex-column justify-content-between">
            <div>
              <Link
                href={`/blog/${post.slug}`}
                style={{ display: "block", aspectRatio: "16 / 10", overflow: "hidden" }}
              >
                <img
                  src={post.featuredImage}
                  alt={post.imageAlt}
                  width={400}
                  height={250}
                  loading="lazy"
                  decoding="async"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </Link>

              <div className="p-4 pb-2">
                <span
                  className="badge rounded-pill mb-2"
                  style={{
                    background: "rgba(255, 107, 53, 0.12)",
                    color: "#FF6B35",
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "5px 10px",
                  }}
                >
                  {post.category}
                </span>

                <h3 className="saas-h3" style={{ fontSize: "16.5px", lineHeight: "1.35" }}>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="text-decoration-none"
                    style={{ color: "#142238" }}
                  >
                    {post.title}
                  </Link>
                </h3>

                <p
                  style={{
                    fontSize: "13px",
                    lineHeight: "1.6",
                    color: "#687487",
                    marginBottom: "12px",
                  }}
                >
                  {post.excerpt}
                </p>
              </div>
            </div>

            <div className="px-4 pb-4 pt-2 d-flex align-items-center justify-content-between gap-2">
              <div
                className="d-flex align-items-center gap-2"
                style={{ fontSize: "11.5px", color: "#687487" }}
              >
                <Calendar size={12} />
                <span>{post.publishedAt}</span>
                <span>•</span>
                <Clock size={12} />
                <span>{post.readTime}</span>
              </div>
              <Link
                href={`/blog/${post.slug}`}
                aria-label={`Read ${post.title}`}
                style={{ color: "#FF6B35" }}
              >
                <ArrowRight size={16} />
              </Link>
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}
