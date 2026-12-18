import Link from "next/link";

function renderTwoToneHeading(title) {
  if (typeof title !== "string") return title;
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return title;

  // Highlight trailing 2 words for longer headings (4+ words), otherwise final 1 word
  const splitCount = words.length >= 4 ? 2 : 1;
  const headPart = words.slice(0, words.length - splitCount).join(" ");
  const accentPart = words.slice(words.length - splitCount).join(" ");

  return (
    <>
      {headPart} <em>{accentPart}</em>
    </>
  );
}

export default function PageHeader({
  title = "Page Title",
  eyebrow = "",
  breadcrumbs = [{ label: "Home", href: "/" }],
  current = "Page",
}) {
  return (
    <section className="page-hero">
      <div className="container" data-reveal>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{renderTwoToneHeading(title)}</h1>
        <div className="crumbs">
          {breadcrumbs.map((crumb, idx) => (
            <span key={idx} style={{ display: "inline-flex", gap: "10px", alignItems: "center" }}>
              <Link href={crumb.href}>{crumb.label}</Link>
              <span>/</span>
            </span>
          ))}
          <span>{current}</span>
        </div>
      </div>
    </section>
  );
}
