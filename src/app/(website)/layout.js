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
import { DEFAULT_OG_IMAGE, DEFAULT_OG_IMAGE_PATH, SITE_NAME, SITE_URL } from "./components/lib/seo";

const siteUrl = SITE_URL;

export const metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: SITE_NAME,
  title: {
    default: "CST Cricket Academy Management System (MIS) | All-in-One Cricket Academy Software",
    template: "%s | CST Cricket Academy MIS",
  },
  description:
    "Register your cricket academy on CST Sports Cloud MIS. Manage players, admissions, 12-month fees, coaches, batches, ground bookings, live matches, and tournaments in one platform.",
  keywords: [
    "Cricket Academy Management System",
    "Cricket Academy MIS",
    "Cricket Academy Software",
    "Sports Academy Management System",
    "Cricket Academy Registration Online",
    "Player Management System",
    "Cricket Match Management Software",
    "Cricket Tournament Management System",
    "Cricket Ground Booking Management",
    "Academy Fee Management Software",
    "12 Month Fee Collection Matrix",
    "Cricket Batch and Attendance Management",
    "Multi Branch Cricket Academy SaaS",
    "Live Cricket Scorecard Software",
    "CST Cricket Academy",
    "CST Sports",
  ],
  authors: [{ name: "CST Sports Academy Management System" }],
  creator: "CST Sports",
  publisher: "CST Sports",
  category: "Sports Academy Management Software",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: SITE_NAME,
    title: "CST Cricket Academy Management System (MIS) | Register & Manage Your Academy",
    description:
      "All-in-one cloud MIS for cricket academies: academy registration, player admissions, 12-month fee matrix, ground slot booking, live match scorecards, and tournament management.",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "CST Cricket Academy Management System (MIS) | All-in-One Academy Software",
    description:
      "Register your cricket academy online and manage players, fees, grounds, coaches, live matches, and tournaments from one cloud MIS portal.",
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
