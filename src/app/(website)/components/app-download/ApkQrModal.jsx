"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode, Smartphone, X } from "lucide-react";
import { useAppDownloadModal } from "./AppDownloadModalContext";
import { APK_FILENAME, APK_RELATIVE_PATH, getPublicApkDownloadUrl } from "./apkConfig";
import styles from "./AppDownload.module.css";

function AndroidRobotIcon({ size = 17 }) {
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

export default function ApkQrModal() {
  const { isOpen, closeQrModal } = useAppDownloadModal();
  const [closing, setClosing] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [publicApkUrl, setPublicApkUrl] = useState("");

  const handleClose = useCallback(() => {
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      closeQrModal();
    }, 190);
  }, [closeQrModal]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const targetUrl = getPublicApkDownloadUrl();

    QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#071E26",
        light: "#FFFFFF",
      },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setPublicApkUrl(targetUrl);
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPublicApkUrl(targetUrl);
          setQrDataUrl("");
        }
      });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`${styles.modalBackdrop} ${
        closing ? styles.modalBackdropClosing : ""
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="apkQrModalTitle"
      onClick={handleClose}
    >
      <div
        className={`${styles.modalCard} ${
          closing ? styles.modalCardClosing : ""
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <button
            type="button"
            className={styles.closeIconBtn}
            onClick={handleClose}
            aria-label="Close download modal"
          >
            <X size={18} />
          </button>

          <div className={styles.logoPill}>
            <img
              src="/images/website/CSTCricketAcademyLogo.png"
              alt="CST Sports"
              className={styles.logoImg}
            />
          </div>
        </div>

        <div className={styles.modalBody}>
          <h3 id="apkQrModalTitle" className={styles.modalTitle}>
            Download CST Academy MIS
          </h3>
          <p className={styles.modalSubtitle}>
            Scan this QR code using your mobile camera to download our app.
          </p>

          <div className={styles.qrFrame}>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code to download ${APK_FILENAME}`}
                className={styles.qrImage}
              />
            ) : (
              <div className="d-flex flex-column align-items-center justify-content-center text-muted gap-2">
                <QrCode size={42} />
                <span className="small">Generating QR...</span>
              </div>
            )}
          </div>

          {publicApkUrl && (
            <div className={styles.qrUrlBadge} title={publicApkUrl}>
              <Smartphone size={13} className="flex-shrink-0" />
              <span>{publicApkUrl}</span>
            </div>
          )}

          <a
            href={APK_RELATIVE_PATH}
            download={APK_FILENAME}
            className={styles.modalDownloadBtn}
          >
            <AndroidRobotIcon size={18} />
            <Download size={17} />
            <span>Download App</span>
          </a>

          <div className={styles.installTipBox}>
            <strong>Direct APK Install Tip:</strong> Android Chrome shows a standard
            warning for all direct APK downloads outside Google Play. Tap{" "}
            <strong>Download anyway</strong>, open the file, and allow{" "}
            <strong>Install from this source</strong>.
          </div>

          <button
            type="button"
            className={styles.modalCloseTextBtn}
            onClick={handleClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
