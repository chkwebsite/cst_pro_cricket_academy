import Script from "next/script";

const GTM_ID = (process.env.NEXT_PUBLIC_GTM_ID || "GTM-NZC6HDGR").trim();

/**
 * Loads the Google Tag (GTM-NZC6HDGR) once per root layout using Next.js
 * Script with beforeInteractive so it is present in server-rendered <head>.
 */
export default function GoogleTagManager() {
  if (!GTM_ID) return null;

  return (
    <>
      <Script
        id="google-tag-script"
        async
        src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`}
        strategy="beforeInteractive"
      />
      <Script id="google-tag-init" strategy="beforeInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
        `}
      </Script>
    </>
  );
}
