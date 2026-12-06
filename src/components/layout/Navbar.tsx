"use client";

import Image from "next/image";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "/", label: "Temukan Mood" },
  { href: "/#inspirasi", label: "Inspirasi" },
  { href: "/#cara-kerja", label: "Cara Kerja" },
  { href: "/#faq", label: "FAQ" },
];

const SECTION_TO_HASH: Record<string, string> = {
  "temukan-mood": "",
  inspirasi: "#inspirasi",
  "cara-kerja": "#cara-kerja",
  faq: "#faq",
};

function getHashFromHref(href: string) {
  const idx = href.indexOf("#");
  return idx !== -1 ? href.slice(idx) : "";
}

function NavControls({
  mobileOpen,
  setMobileOpen,
}: {
  mobileOpen: boolean;
  setMobileOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const pathname = usePathname();
  const [activeHash, setActiveHash] = useState("");
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isClickScrollingRef = useRef(false);

  useEffect(() => {
    if (pathname !== "/") return;

    const syncHash = () => setActiveHash(window.location.hash);
    const frameId = requestAnimationFrame(syncHash);

    window.addEventListener("hashchange", syncHash);
    window.addEventListener("popstate", syncHash);

    const observer = new IntersectionObserver(
      (entries) => {
        if (isClickScrollingRef.current) return;

        const visibleEntry = entries.find((entry) => entry.isIntersecting);
        if (visibleEntry) {
          const nextHash = SECTION_TO_HASH[visibleEntry.target.id] ?? "";
          setActiveHash(nextHash);
        }
      },
      {
        root: null,
        rootMargin: "-35% 0px -45% 0px",
        threshold: 0,
      }
    );

    const sectionIds = Object.keys(SECTION_TO_HASH);
    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("hashchange", syncHash);
      window.removeEventListener("popstate", syncHash);
      observer.disconnect();
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    };
  }, [pathname]);

  function handleSelectHref(href: string) {
    setActiveHash(getHashFromHref(href));
    setMobileOpen(false);

    // Kunci observer sebentar agar tidak berkedip saat smooth scroll berjalan
    isClickScrollingRef.current = true;
    if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    lockTimerRef.current = setTimeout(() => {
      isClickScrollingRef.current = false;
    }, 650);
  }

  return (
    <>
      <nav
        className="hidden items-center gap-6 md:flex"
        aria-label="Navigasi utama"
      >
        {NAV_LINKS.map((item) => {
          const targetHash = getHashFromHref(item.href);
          const isActive =
            pathname === "/" &&
            (targetHash === "" ? activeHash === "" : activeHash === targetHash);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => handleSelectHref(item.href)}
              className={`text-sm font-medium transition-colors ${
                isActive ? "text-brand-blue" : "text-ink-muted hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        className="inline-flex items-center justify-center rounded-lg p-2 text-ink hover:bg-surface md:hidden"
        aria-expanded={mobileOpen}
        aria-label="Buka menu navigasi"
      >
        {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {mobileOpen && (
        <nav
          className="absolute inset-x-0 top-16 border-b border-border-subtle bg-card px-4 py-3 shadow-sm md:hidden"
          aria-label="Menu mobile"
        >
          <div className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => {
              const targetHash = getHashFromHref(item.href);
              const isActive =
                pathname === "/" &&
                (targetHash === ""
                  ? activeHash === ""
                  : activeHash === targetHash);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => handleSelectHref(item.href)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-brand-blue/10 text-brand-blue"
                      : "text-ink hover:bg-surface"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}

function NavControlsFallback() {
  return (
    <nav
      className="hidden items-center gap-6 md:flex"
      aria-label="Navigasi utama"
    >
      {NAV_LINKS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="text-sm font-medium text-ink-muted"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-cream/90 backdrop-blur-md">
      <div className="relative mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          onClick={() => setMobileOpen(false)}
        >
          <Image
            src="/logo.png"
            alt="Logo SingSong"
            width={48}
            height={48}
            className="h-12 w-12 rounded-lg object-contain"
            priority
          />
          <span className="font-display text-lg font-bold tracking-tight text-ink">
            SingSong
          </span>
        </Link>

        <Suspense fallback={<NavControlsFallback />}>
          <NavControls mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
        </Suspense>
      </div>
    </header>
  );
}