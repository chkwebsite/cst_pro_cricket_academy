import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./globals.css";
import GoogleTagManager from "../components/utils/GoogleTagManager";
import { mergeSeoKeywords } from "../(website)/components/lib/seo";

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"),
  title: {
    default: "Academy Portal Sign In & Registration | CST Cricket Academy Management Software",
    template: "%s | CST Cricket Academy Management Software",
  },
  description:
    "Sign in or register on CST Cricket Academy Management Software & Sports Academy Management System India — unified Sports Club Management Software and Sports Fee Management Software.",
  keywords: mergeSeoKeywords([
    "Cricket Academy MIS Login",
    "Register Cricket Academy Online",
    "Cricket Academy Management Portal",
    "Academy Admin Sign In",
    "Player and Coach Portal",
    "CST Cricket Academy MIS",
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
