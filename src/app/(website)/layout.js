import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import "./website.css";
import "./cst-theme.css";
import "./cst-polish.css";
import { BootstrapJs } from "../components/utils/BootstrapClient";
import GoogleTagManager from "../components/utils/GoogleTagManager";
import { UserProvider } from "../next_panel/components/UserContext";
import { getServerSession } from "../components/lib/auth-session";
import { CartProvider } from "./components/cart/CartContext";
import CartDrawer from "./components/cart/CartDrawer";
import { TrialModalProvider } from "./components/trial/TrialModalContext";
import TrialSelectionModal from "./components/trial/TrialSelectionModal";
import { AppDownloadModalProvider } from "./components/app-download/AppDownloadModalContext";
import ApkQrModal from "./components/app-download/ApkQrModal";
import Header from "./components/layout/Header";
import Footer from "./components/layout/Footer";
import BackToTop from "./components/layout/BackToTop";
import MobileBar from "./components/layout/MobileBar";
import ScrollRevealInit from "./components/layout/ScrollRevealInit";
import ScrollProgressBar from "./components/layout/ScrollProgressBar";
import {
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_PATH,
  PRIMARY_SEO_KEYWORDS,
  SITE_NAME,
  SITE_URL,
  mergeSeoKeywords,
} from "./components/lib/seo";

const siteUrl = SITE_URL;

const websiteSchemaGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "CST Sports",
      url: siteUrl,
      logo: `${siteUrl}/images/website/CSTCricketAcademyLogo.png`,
      description:
        "CST Sports builds Cricket Academy Software India trusts: a cloud Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software.",
      areaServed: "IN",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${siteUrl}/#software`,
      name: "CST Cricket Academy Management Software (MIS)",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android",
      url: siteUrl,
      inLanguage: "en-IN",
      keywords: PRIMARY_SEO_KEYWORDS.join(", "),
      description:
        "All-in-one Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software in India with player admissions, 12-month fee matrix, ground booking, and live match scorecards.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
        description: "1-Month Free Trial with Paid Monthly, Quarterly, Half-Yearly & Annual SaaS Plans",
      },
      publisher: { "@id": `${siteUrl}/#organization` },
    },
  ],
};

export const metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: SITE_NAME,
  title: {
    default:
      "CST Cricket Academy Management Software | Sports Academy Management System India",
    template: "%s | CST Cricket Academy Management Software",
  },
  description:
    "CST Sports offers India's cloud Cricket Academy Management Software & Sports Academy Management System. Run multi-branch coaching with Sports Club Management Software & Sports Fee Management Software for admissions, 12-month fee matrices, ground slots, matches & tournaments.",
  keywords: mergeSeoKeywords([
    "Cricket Academy MIS",
    "Cricket Academy Registration Online",
    "Player Management System",
    "Cricket Match Management Software",
    "Cricket Tournament Management System",
    "Cricket Ground Booking Management",
    "12 Month Fee Collection Matrix",
    "Multi Branch Cricket Academy SaaS",
    "CST Sports",
  ]),
  authors: [{ name: "CST Sports — Cricket Academy Software India" }],
  creator: "CST Sports",
  publisher: "CST Sports",
  category: "Sports Academy Management System",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: SITE_NAME,
    title:
      "CST Cricket Academy Management Software | Sports Academy Management System India",
    description:
      "All-in-one Cricket Academy Software India: Sports Academy Management System, Sports Club Management Software, and Sports Fee Management Software for player admissions, 12-month fee matrix, ground booking & live scorecards.",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title:
      "CST Cricket Academy Management Software | Sports Club & Fee Management System",
    description:
      "Leading Cricket Academy Software India for academy registration, Sports Fee Management Software, multi-branch clubs, ground slots & tournaments.",
    images: [DEFAULT_OG_IMAGE_PATH],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/images/website/icon-512.png",
    shortcut: "/images/website/icon-512.png",
    apple: "/images/website/icon-512.png",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default async function WebsiteLayout({ children }) {
  const session = await getServerSession();

  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/png" href="/images/website/icon-512.png" />
        <link rel="apple-touch-icon" href="/images/website/icon-512.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&family=Poppins:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchemaGraph) }}
        />
        <GoogleTagManager />
        <ScrollProgressBar />
        <UserProvider initialSession={session}>
          <CartProvider>
            <TrialModalProvider>
              <AppDownloadModalProvider>
                <BootstrapJs />
                <ScrollRevealInit />
                <Header />
                <main id="main-content">{children}</main>
                <Footer />
                <BackToTop />
                <MobileBar />
                <CartDrawer />
                <TrialSelectionModal />
                <ApkQrModal />
              </AppDownloadModalProvider>
            </TrialModalProvider>
          </CartProvider>
        </UserProvider>
      </body>
    </html>
  );
}
