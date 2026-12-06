"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bookmark,
  FlaskConical,
  House,
  Images,
  LogIn,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  X,
} from "lucide-react";
import { PulseGridLogo } from "@/components/PulseGridLogo";
import { useAuth } from "@/lib/auth-context";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: House },
  { href: "/lab", label: "Benchmark Lab", icon: Activity },
  { href: "/gallery", label: "Failure Gallery", icon: Images },
  { href: "/validation", label: "Validation", icon: ShieldCheck },
  { href: "/studio", label: "Studio", icon: FlaskConical },
  { href: "/workspace", label: "Saved runs", icon: Bookmark },
] as const;

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [mobileOpen]);

  function renderNavigation(compact: boolean) {
    const alignment = compact ? "justify-center" : "gap-3 px-3";
    const accountClass = `flex min-h-10 w-full items-center rounded-lg border border-line bg-surface text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-raised ${alignment}`;

    return (
      <>
        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                onClick={onCloseMobile}
                aria-current={active ? "page" : undefined}
                aria-label={compact ? label : undefined}
                title={compact ? label : undefined}
                className={`group flex min-h-10 items-center rounded-lg border text-[13px] font-medium transition-colors ${alignment} ${
                  active
                    ? "border-line bg-raised text-ink"
                    : "border-transparent text-secondary hover:bg-surface hover:text-ink"
                }`}
              >
                <Icon size={17} aria-hidden="true" className={active ? "shrink-0 text-accent" : "shrink-0 text-muted group-hover:text-ink"} />
                {!compact && label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-line p-3">
          {user ? (
            <>
              {!compact && <p className="truncate px-1 text-xs text-muted" title={user.email}>{user.email ?? "Workspace user"}</p>}
              <button
                type="button"
                onClick={() => {
                  signOut();
                  onCloseMobile();
                }}
                className={accountClass}
                aria-label={compact ? "Sign out" : undefined}
                title={compact ? "Sign out" : undefined}
              >
                <LogOut size={16} aria-hidden="true" className="shrink-0 text-muted" />
                {!compact && "Sign out"}
              </button>
            </>
          ) : (
            <Link
              href="/login"
              onClick={onCloseMobile}
              className={accountClass}
              aria-current={pathname === "/login" ? "page" : undefined}
              aria-label={compact ? "Sign in" : undefined}
              title={compact ? "Sign in" : undefined}
            >
              <LogIn size={16} aria-hidden="true" className="shrink-0 text-accent" />
              {!compact && "Sign in"}
            </Link>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <aside
        aria-label="Sidebar"
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-canvas motion-safe:transition-[width] motion-safe:duration-200 lg:flex ${
          collapsed ? "w-[68px]" : "w-[216px]"
        }`}
      >
        <div className={`flex min-h-[66px] items-center border-b border-line ${collapsed ? "justify-center" : "justify-between px-4"}`}>
          <Link href="/" aria-label="PulseGrid home" className="rounded-lg">
            <PulseGridLogo collapsed={collapsed} />
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <PanelLeftClose size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="mx-auto mt-3 grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <PanelLeftOpen size={16} aria-hidden="true" />
          </button>
        )}

        {renderNavigation(collapsed)}
      </aside>

      <dialog
        id="mobile-navigation"
        ref={dialogRef}
        aria-label="Navigation"
        onCancel={onCloseMobile}
        onClick={(event) => {
          if (event.target === event.currentTarget) onCloseMobile();
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-[min(82vw,17rem)] max-w-none border-r border-line bg-canvas p-0 text-ink backdrop:bg-black/75 lg:hidden"
      >
        <div className="mobile-drawer flex h-full flex-col">
          <div className="flex min-h-14 items-center justify-between border-b border-line px-4">
            <Link href="/" onClick={onCloseMobile} aria-label="PulseGrid home">
              <PulseGridLogo size="sm" />
            </Link>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              autoFocus
              className="grid size-9 place-items-center rounded-lg text-secondary hover:bg-raised hover:text-ink"
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          {renderNavigation(false)}
        </div>
      </dialog>
    </>
  );
}
