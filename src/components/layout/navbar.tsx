"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Menu,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDetective } from "@/components/providers/detective-provider";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/matches", label: "AI Matches" },
  { href: "/verify", label: "Verification" },
  { href: "/admin", label: "Admin Console" },
];

export function Navbar() {
  const pathname = usePathname();
  const { unreadCount, currentUser, setRole } = useDetective();
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleRole = () => {
    setRole(currentUser.role === "admin" ? "user" : "admin");
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-foreground transition-opacity hover:opacity-90"
          >
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Radar className="size-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight sm:text-base">
                Lost &amp; Found Detective
              </span>
              <span className="hidden text-[11px] font-medium text-muted-foreground sm:block">
                AI Campus Recovery Network
              </span>
            </div>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_LINKS.map((link) => {
              const active =
                pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleRole}
            title="Switch between Student and Staff/Admin perspective"
            className="text-xs text-muted-foreground"
          >
            {currentUser.role === "admin" ? (
              <>
                <ShieldCheck className="size-3.5 text-indigo-600" />
                Staff View
              </>
            ) : (
              <>
                <UserCheck className="size-3.5 text-slate-600" />
                {currentUser.name}
              </>
            )}
          </Button>

          <Link
            href="/dashboard#notifications"
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-secondary"
          >
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </Link>

          <Button asChild variant="ghost" size="sm">
            <Link href="/login">Account</Link>
          </Button>

          <Button asChild variant="outline" size="sm">
            <Link href="/report/found">
              <Sparkles className="size-3.5 text-cyan-700" />
              Report Found
            </Link>
          </Button>

          <Button asChild size="sm">
            <Link href="/report/lost">
              <Search className="size-3.5" />
              Report Lost
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <Link
            href="/dashboard#notifications"
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card"
          >
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </Link>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </Button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-border bg-card px-4 py-4 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const active =
                pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium",
                    active
                      ? "bg-accent text-accent-foreground"
                      : "text-foreground hover:bg-secondary"
                  )}
                >
                  {link.label}
                  {link.href === "/dashboard" && unreadCount > 0 && (
                    <Badge variant="rose">{unreadCount} new</Badge>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4">
            <Button
              asChild
              variant="ghost"
              onClick={() => setMobileOpen(false)}
            >
              <Link href="/login">Account</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              onClick={() => setMobileOpen(false)}
            >
              <Link href="/report/found">Found</Link>
            </Button>
            <Button asChild onClick={() => setMobileOpen(false)}>
              <Link href="/report/lost">Lost</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
