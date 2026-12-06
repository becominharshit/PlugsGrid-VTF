"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { PulseGridLogo } from "@/components/PulseGridLogo";

const SIDEBAR_STORAGE_KEY = "pulsegrid_sidebar_collapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  function handleToggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  return (
    <div className="min-h-screen bg-[#000000] text-[#FAFAFA] flex flex-col">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Mobile Compact Header Bar (<= 56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-[#000000]/95 backdrop-blur border-b border-[#1F1F22] flex items-center justify-between gap-4">
        <Link href="/" aria-label="PulseGrid VTF Home">
          <PulseGridLogo size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-[#1F1F22] bg-[#09090B] text-[#FAFAFA] hover:border-[#FF6B00]/50 transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding-left] duration-200 ease-out ${
          collapsed ? "lg:pl-[72px]" : "lg:pl-[248px]"
        }`}
      >
        <main className="flex-1 w-full">{children}</main>

        <footer className="border-t border-[#1F1F22] bg-[#000000]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#71717A]">
            <span>
              PulseGrid VTF — Deterministic Visual Task Factory
            </span>
            <div className="flex items-center gap-4">
              <Link
                href="/privacy"
                className="hover:text-[#FFB84D] transition-colors"
              >
                Privacy &amp; Security
              </Link>
              <Link
                href="/terms"
                className="hover:text-[#FFB84D] transition-colors"
              >
                Terms &amp; Integrity
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
