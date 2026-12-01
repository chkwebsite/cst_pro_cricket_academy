"use client";

import { Download, QrCode } from "lucide-react";
import { useAppDownloadModal } from "./AppDownloadModalContext";
import { APK_FILENAME, APK_RELATIVE_PATH } from "./apkConfig";
import styles from "./AppDownload.module.css";

function AndroidIcon({ size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.6 9.48l1.84-3.18a.48.48 0 0 0-.17-.66.48.48 0 0 0-.66.18l-1.87 3.23A11.43 11.43 0 0 0 12 8.1c-1.72 0-3.34.36-4.74.95L5.39 5.82a.48.48 0 0 0-.66-.18.48.48 0 0 0-.17.66l1.84 3.18A10.72 10.72 0 0 0 2 18h20a10.72 10.72 0 0 0-4.4-8.52zM8.5 14.5a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm7 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
    </svg>
  );
}

/**
 * Reusable Download App & Scan to Download CTA group shared between HeroSection and Footer.
 */
export default function AppDownloadButtons({ variant = "hero" }) {
  const { openQrModal } = useAppDownloadModal();

  if (variant === "footer") {
    return (
      <div className={styles.footerDownloadBox}>
        <div className={styles.footerDownloadHeader}>
          <span className={styles.footerDownloadAndroidIcon}>
            <AndroidIcon size={15} />
          </span>
          <h4 className={styles.footerDownloadTitle}>Download CST Academy MIS</h4>
        </div>

        <div className={styles.footerAppActions}>
          <a
            href={APK_RELATIVE_PATH}
            download={APK_FILENAME}
            className={styles.footerAppBtnDownload}
          >
            <AndroidIcon size={15} />
            <Download size={14} />
            <span>Download App</span>
          </a>

          <button
            type="button"
            onClick={openQrModal}
            className={styles.footerAppBtnScan}
          >
            <QrCode size={15} />
            <span>Scan to Download</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.heroAppActions}>
      <a
        href={APK_RELATIVE_PATH}
        download={APK_FILENAME}
        className={styles.heroAppBtnPrimary}
      >
        <AndroidIcon size={17} />
        <Download size={15} />
        <span>Download App</span>
      </a>

      <button
        type="button"
        onClick={openQrModal}
        className={styles.heroAppBtnSecondary}
      >
        <QrCode size={16} />
        <span>Scan to Download</span>
      </button>
    </div>
  );
}
