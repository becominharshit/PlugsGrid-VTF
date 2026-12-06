"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Home,
  Images,
  LogIn,
  LogOut,
  ShieldCheck,
  X,
} from "lucide-react";
import { PulseGridLogo } from "@/components/PulseGridLogo";
import { useAuth } from "@/lib/auth-context";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/lab", label: "Benchmark Lab", icon: Activity },
  { href: "/gallery", label: "Failure Gallery", icon: Images },
  { href: "/validation", label: "Validation & Evidence", icon: ShieldCheck },
  { href: "/studio", label: "Live Seed Studio", icon: FlaskConical },
  { href: "/workspace", label: "My Saved Runs", icon: BookmarkCheck },
] as const;

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();

  function isActiveRoute(href: string): boolean {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderNavItems(isCollapsed: boolean) {
    return (
      <nav aria-label="Primary Navigation" className="flex-1 px-3 py-4 space-y-1">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = isActiveRoute(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              aria-current={active ? "page" : undefined}
              title={isCollapsed ? item.label : undefined}
              className={`group relative flex items-center ${
                isCollapsed ? "justify-center px-2" : "gap-3 px-3"
              } h-10 rounded-xl text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                active
                  ? "bg-[#14100C] text-[#FFF3C4] border border-[#FF6B00]/35"
                  : "text-[#A1A1AA] border border-transparent hover:text-[#FAFAFA] hover:bg-[#0D0D0F]"
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                  active
                    ? "text-[#FF9500]"
                    : "text-[#71717A] group-hover:text-[#FFB84D]"
                }`}
              />
              {!isCollapsed && <span className="truncate">{item.label}</span>}

              {isCollapsed && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-[#0D0D0F] border border-[#2E2E33] text-xs font-medium text-[#FAFAFA] opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 transition-all duration-150 whitespace-nowrap z-50 shadow-lg"
                >
                  {item.label}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    );
  }

  function renderFooterControls(isCollapsed: boolean) {
    return (
      <div className="px-3 pb-4 pt-3 border-t border-[#1F1F22] space-y-2">
        {user ? (
          <div className="space-y-1.5">
            {!isCollapsed && (
              <div className="px-3 py-1.5">
                <p className="text-[11px] text-[#71717A]">Signed in</p>
                <p className="text-xs font-mono text-[#FAFAFA] truncate">
                  {user.email ?? "Workspace User"}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                signOut();
                onCloseMobile();
              }}
              title={isCollapsed ? "Sign Out" : undefined}
              className={`group relative w-full flex items-center ${
                isCollapsed ? "justify-center px-2" : "gap-3 px-3"
              } h-10 rounded-xl text-sm font-medium text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#0D0D0F] transition-colors whitespace-nowrap`}
            >
              <LogOut className="w-[18px] h-[18px] shrink-0 text-[#71717A] group-hover:text-[#FF2E54]" />
              {!isCollapsed && <span>Sign Out</span>}
              {isCollapsed && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-[#0D0D0F] border border-[#2E2E33] text-xs font-medium text-[#FAFAFA] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50"
                >
                  Sign Out
                </span>
              )}
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            onClick={onCloseMobile}
            title={isCollapsed ? "Sign In" : undefined}
            className={`group relative flex items-center ${
              isCollapsed ? "justify-center px-2" : "gap-3 px-3"
            } h-10 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              isActiveRoute("/login")
                ? "bg-[#14100C] text-[#FFF3C4] border border-[#FF6B00]/35"
                : "text-[#FAFAFA] bg-[#0D0D0F] border border-[#1F1F22] hover:border-[#FF6B00]/45"
            }`}
          >
            <LogIn className="w-[18px] h-[18px] shrink-0 text-[#FF9500]" />
            {!isCollapsed && <span>Sign In</span>}
            {isCollapsed && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-[#0D0D0F] border border-[#2E2E33] text-xs font-medium text-[#FAFAFA] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50"
              >
                Sign In
              </span>
            )}
          </Link>
        )}

        {!isCollapsed && (
          <div className="px-3 pt-2 flex items-center gap-3 text-[11px] text-[#71717A]">
            <Link
              href="/privacy"
              onClick={onCloseMobile}
              className="hover:text-[#FFB84D] transition-colors"
            >
              Privacy
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              href="/terms"
              onClick={onCloseMobile}
              className="hover:text-[#FFB84D] transition-colors"
            >
              Terms
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Desktop Collapsible Left Rail (248px <-> 72px) */}
      <aside
        aria-label="Desktop Navigation Rail"
        className={`hidden lg:flex flex-col fixed inset-y-0 left-0 z-30 bg-[#050506] border-r border-[#1F1F22] transition-[width] duration-200 ease-out ${
          collapsed ? "w-[72px]" : "w-[248px]"
        }`}
      >
        <div
          className={`h-16 flex items-center border-b border-[#1F1F22] ${
            collapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <Link
            href="/"
            aria-label="PulseGrid VTF Home"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] rounded-lg"
          >
            <PulseGridLogo collapsed={collapsed} />
          </Link>

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#71717A] hover:text-[#FAFAFA] hover:bg-[#0D0D0F] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="px-3 pt-3 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="w-10 h-8 inline-flex items-center justify-center rounded-lg text-[#71717A] hover:text-[#FFB84D] hover:bg-[#0D0D0F] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {renderNavItems(collapsed)}
        {renderFooterControls(collapsed)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Menu"
        >
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[268px] max-w-[82vw] h-full bg-[#050506] border-r border-[#1F1F22] flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#1F1F22]">
              <Link href="/" onClick={onCloseMobile}>
                <PulseGridLogo size="sm" />
              </Link>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#0D0D0F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavItems(false)}
            {renderFooterControls(false)}
          </aside>
        </div>
      )}
    </>
  );
}
