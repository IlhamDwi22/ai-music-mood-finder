import Image from "next/image";
import Link from "next/link";

const FOOTER_LINKS = [
  { href: "/#temukan-mood", label: "Temukan Mood" },
  { href: "/#inspirasi", label: "Inspirasi Cepat" },
  { href: "/#cara-kerja", label: "Cara Kerja" },
  { href: "/#faq", label: "Pertanyaan Umum" },
];

export function Footer() {
  return (
    <footer className="border-t border-border-subtle bg-card text-ink-muted">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-10 px-4 py-12 sm:px-6 md:grid-cols-3">
        <div>
          <Link href="/" className="inline-flex items-center gap-2.5">
            <Image
              src="/logo.png"
              alt="Logo SingSong"
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg object-contain"
            />
            <span className="font-display text-lg font-bold tracking-tight text-ink">
              SingSong
            </span>
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-relaxed">
            Temukan musik dari cerita perasaanmu. AI memahami emosi saat ini dan
            tujuan suasana hatimu untuk merangkai playlist dari katalog nyata.
          </p>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-ink">
            Navigasi
          </h3>
          <ul className="mt-3 flex flex-col gap-2.5 text-sm">
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="transition-colors hover:text-brand-blue"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-ink">
            Privasi &amp; Catatan
          </h3>
          <p className="mt-3 text-sm leading-relaxed">
            Teks ceritamu diproses oleh AI secara aman dan tidak disimpan sebagai
            teks mentah di database. Pemutaran lagu menggunakan YouTube Embed
            resmi.
          </p>
          <p className="mt-3 text-xs text-ink-muted/80">
            Bukan layanan diagnosis atau terapi kesehatan mental.
          </p>
        </div>
      </div>

      <div className="border-t border-border-subtle">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs sm:flex-row sm:px-6">
          <p>&copy; 2026 SingSong — AI Music Mood Finder.</p>
          <p>Dirancang responsif untuk desktop &amp; mobile.</p>
        </div>
      </div>
    </footer>
  );
}