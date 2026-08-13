"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Menu, X } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { generatePdfReport } from "@/lib/pdfGenerator";

export default function Navbar() {
  const { lang, setLang, t } = useLanguage();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleExportPdf = () => {
    generatePdfReport("dashboard-report-area", "PulseMind_ECG_Report.pdf");
    setIsMenuOpen(false);
  };

  return (
    <header className="navbar bg-base-200/80 backdrop-blur-md border-b border-base-300 px-4 sm:px-6 py-3 sticky top-0 z-50 flex-col items-stretch">
      <div className="flex items-center justify-between">
        <div className="flex-1 flex items-center gap-3 min-w-0">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-emerald-400 min-w-0">
            <span className="relative flex h-3 w-3 flex-shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
            <span className="truncate">{t("appName")}</span>
          </Link>
          <span className="hidden sm:inline text-xs text-base-content/60 border-l border-base-300 pl-3 truncate">
            {t("appSubtitle")}
          </span>
        </div>

        {/* Desktop: ফুল নাভ, ইনলাইন */}
        <div className="hidden lg:flex items-center gap-3">
          <nav className="flex items-center gap-2 mr-2">
            <Link href="/" className="btn btn-ghost btn-sm text-sm hover:text-emerald-400 transition-colors">
              {t("dashboard")}
            </Link>
            <Link href="/education" className="btn btn-ghost btn-sm text-sm hover:text-emerald-400 transition-colors">
              {t("education")}
            </Link>
          </nav>

          <div className="join border border-emerald-500/30 rounded-lg p-0.5 bg-base-300/40">
            <button
              onClick={() => setLang("en")}
              className={`join-item btn btn-xs px-2.5 ${
                lang === "en" ? "btn-emerald text-white bg-emerald-600 hover:bg-emerald-700" : "btn-ghost"
              }`}
            >
              EN
            </button>
            <button
              onClick={() => setLang("bn")}
              className={`join-item btn btn-xs px-2.5 ${
                lang === "bn" ? "btn-emerald text-white bg-emerald-600 hover:bg-emerald-700" : "btn-ghost"
              }`}
            >
              বাং
            </button>
          </div>

          <button
            onClick={handleExportPdf}
            className="btn btn-emerald btn-sm bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-medium shadow-md shadow-emerald-950/30 flex items-center gap-1"
          >
            <Download className="w-4 h-4" />
            {t("exportPdf")}
          </button>
        </div>

        {/* মোবাইল: হ্যামবার্গার টগল */}
        <button
          onClick={() => setIsMenuOpen((open) => !open)}
          className="lg:hidden btn btn-ghost btn-sm btn-circle"
          aria-label={isMenuOpen ? "Close menu" : "Open menu"}
        >
          {isMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* মোবাইল: dropdown প্যানেল */}
      {isMenuOpen && (
        <div className="lg:hidden flex flex-col gap-2 pt-3 mt-3 border-t border-base-300">
          <Link
            href="/"
            onClick={() => setIsMenuOpen(false)}
            className="btn btn-ghost btn-sm justify-start hover:text-emerald-400"
          >
            {t("dashboard")}
          </Link>
          <Link
            href="/education"
            onClick={() => setIsMenuOpen(false)}
            className="btn btn-ghost btn-sm justify-start hover:text-emerald-400"
          >
            {t("education")}
          </Link>

          <div className="join border border-emerald-500/30 rounded-lg p-0.5 bg-base-300/40 w-fit">
            <button
              onClick={() => setLang("en")}
              className={`join-item btn btn-xs px-2.5 ${
                lang === "en" ? "btn-emerald text-white bg-emerald-600 hover:bg-emerald-700" : "btn-ghost"
              }`}
            >
              EN
            </button>
            <button
              onClick={() => setLang("bn")}
              className={`join-item btn btn-xs px-2.5 ${
                lang === "bn" ? "btn-emerald text-white bg-emerald-600 hover:bg-emerald-700" : "btn-ghost"
              }`}
            >
              বাং
            </button>
          </div>

          <button
            onClick={handleExportPdf}
            className="btn btn-emerald btn-sm bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-medium flex items-center justify-center gap-1"
          >
            <Download className="w-4 h-4" />
            {t("exportPdf")}
          </button>
        </div>
      )}
    </header>
  );
}
