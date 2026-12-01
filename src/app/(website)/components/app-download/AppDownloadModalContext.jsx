"use client";

import { createContext, useCallback, useContext, useState } from "react";

const AppDownloadModalContext = createContext({
  isOpen: false,
  openQrModal: () => {},
  closeQrModal: () => {},
});

export function AppDownloadModalProvider({ children }) {
  const [isOpen, setIsOpen] = useState(false);

  const openQrModal = useCallback(() => setIsOpen(true), []);
  const closeQrModal = useCallback(() => setIsOpen(false), []);

  return (
    <AppDownloadModalContext.Provider
      value={{ isOpen, openQrModal, closeQrModal }}
    >
      {children}
    </AppDownloadModalContext.Provider>
  );
}

export function useAppDownloadModal() {
  const context = useContext(AppDownloadModalContext);
  if (!context) {
    throw new Error(
      "useAppDownloadModal must be used within an AppDownloadModalProvider"
    );
  }
  return context;
}
