"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { PulseGridLogo } from "@/components/PulseGridLogo";

const SIDEBAR_STORAGE_KEY = "pulsegrid_sidebar_collapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1");
    } catch {
      // The sidebar still works when local storage is unavailable.
    }

    const desktop = window.matchMedia("(min-width: 1024px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setMobileOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function handleToggleCollapse() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // The sidebar still works when local storage is unavailable.
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a href="#main-content" className="sr-only z-[60] rounded-lg bg-accent px-4 py-2 text-black focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-line bg-canvas px-4 lg:hidden">
        <Link href="/" aria-label="PulseGrid home">
          <PulseGridLogo size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          className="grid size-10 place-items-center rounded-lg border border-line bg-surface text-ink transition-colors hover:border-line-strong"
        >
          <Menu size={19} aria-hidden="true" />
        </button>
      </header>

      <div className={`flex min-w-0 flex-1 flex-col motion-safe:transition-[padding-left] motion-safe:duration-200 ${collapsed ? "lg:pl-[68px]" : "lg:pl-[216px]"}`}>
        <main id="main-content" tabIndex={-1} className="w-full flex-1">{children}</main>

        <footer className="border-t border-line">
          <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3 px-5 py-5 text-xs text-muted sm:px-8 xl:px-12">
            <span>PulseGrid VTF</span>
            <div className="flex items-center gap-4">
              <Link href="/privacy" className="transition-colors hover:text-ink">Privacy</Link>
              <Link href="/terms" className="transition-colors hover:text-ink">Terms</Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
