import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./globals.css";
import GoogleTagManager from "../components/utils/GoogleTagManager";
import { mergeSeoKeywords } from "../(website)/components/lib/seo";

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"),
  title: {
    default: "Academy Portal Sign In & Registration | CST Sports MIS",
    template: "%s | CST Sports MIS",
  },
  description:
    "Sign in or register your sports academy on CST Sports MIS to manage players, admissions, fees, attendance, coaches, grounds, and matches.",
  keywords: mergeSeoKeywords([
    "CST Sports Login",
    "Register Sports Academy Online",
    "Academy Admin Sign In",
    "Player and Coach Portal",
    "Sports Academy Management Software",
  ]),
  icons: {
    icon: "/images/website/icon-512.png",
    shortcut: "/images/website/icon-512.png",
    apple: "/images/website/icon-512.png",
  },
};

export default function AuthLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/png" href="/images/website/icon-512.png" />
        <link rel="apple-touch-icon" href="/images/website/icon-512.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&family=Poppins:wght@500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <GoogleTagManager />
        {children}
      </body>
    </html>
  );
}
