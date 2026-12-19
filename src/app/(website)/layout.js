import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import "./website.css";
import "./cst-theme.css";
import "./cst-polish.css";
import "./saas-theme.css";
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
  getGoogleSiteVerificationCode,
  mergeSeoKeywords,
} from "./components/lib/seo";
import { COMPANY_CONTACT } from "./data/platformData";

const siteUrl = SITE_URL;
const googleVerificationCode = getGoogleSiteVerificationCode();

const websiteSchemaGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "CST Sports",
      alternateName: ["CST Sports MIS", "CST MIS", "Academy MIS", "Cricket Academy MIS"],
      url: siteUrl,
      logo: `${siteUrl}/images/website/CSTCricketAcademyLogo.png`,
      email: COMPANY_CONTACT.email,
      telephone: COMPANY_CONTACT.phone,
      address: {
        "@type": "PostalAddress",
        streetAddress: "Maruti Kunj Road",
        addressLocality: "Gurugram",
        addressRegion: "Haryana",
        postalCode: "122002",
        addressCountry: "IN",
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        telephone: COMPANY_CONTACT.phone,
        email: COMPANY_CONTACT.email,
        areaServed: "IN",
        availableLanguage: ["English", "Hindi"],
      },
      description:
        "CST Sports builds Cricket Academy Management Software, Sports Academy Management Software, and cloud Sports Management System solutions in India.",
      areaServed: "IN",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${siteUrl}/#software`,
      name: "CST Sports MIS — Cricket & Sports Academy Management Software",
      alternateName: ["CST MIS", "Cricket Academy MIS", "Academy MIS", "Cricket MIS"],
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android",
      softwareVersion: "1.0.32",
      url: siteUrl,
      screenshot: `${siteUrl}/images/website/cst-og-banner.png`,
      inLanguage: "en-IN",
      keywords: PRIMARY_SEO_KEYWORDS.join(", "),
      description:
        "Cloud Cricket Academy Management Software and Sports Academy ERP Software for player admissions, 12-month fee matrix, attendance tracking, multi-branch operations, ground slots, matches, and tournaments.",
      featureList: [
        "Player & Admission Management",
        "12-Month Academy Fee Collection Matrix",
        "Digital Batch & Staff Attendance Tracking",
        "Coach & Branch Operations Management",
        "Multi-Branch Tenant Data Isolation",
        "Cricket Match & Tournament NRR Standings",
        "Online Turf Ground Slot Booking",
        "Flutter Android Companion Mobile App",
      ],
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
        description: "1-Month Free Trial with Paid Monthly, Quarterly, Half-Yearly & Yearly SaaS Plans",
      },
      publisher: { "@id": `${siteUrl}/#organization` },
    },
  ],
};

export const metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: SITE_NAME,
  title: {
    default: "CST Sports MIS – Cricket & Sports Academy Management Software",
    template: "%s | CST Sports MIS",
  },
  description:
    "CST Sports MIS is India's cloud Cricket Academy Management Software and Sports Management System for player admissions, fees, attendance, coaches, matches & tournaments.",
  keywords: mergeSeoKeywords([
    "Cricket Academy Management Software",
    "Cricket Academy Software",
    "Cricket Academy MIS",
    "Academy MIS",
    "Cricket MIS",
    "CST MIS",
    "Sports Academy Management Software",
    "Sports Management System",
    "Cricket Academy Fee Management Software",
    "Cricket Player Management Software",
    "Cricket Coaching Management Software",
    "Cricket Tournament Management Software",
  ]),
  authors: [{ name: "CST Sports" }],
  creator: "CST Sports",
  publisher: "CST Sports",
  category: "Sports Academy Management Software",
  ...(googleVerificationCode
    ? { verification: { google: googleVerificationCode } }
    : {}),
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: SITE_NAME,
    title: "CST Sports MIS – Cricket & Sports Academy Management Software",
    description:
      "All-in-one Cricket Academy Management Software and Sports Management System for player admissions, 12-month fee tracking, attendance, coaches, matches, and tournaments.",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "CST Sports MIS – Cricket & Sports Academy Management Software",
    description:
      "Manage player admissions, fees, attendance, coaches, grounds, matches, and tournaments across branches with CST Sports MIS.",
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
