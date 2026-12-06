import type { Metadata } from "next";
import { DM_Sans, Space_Grotesk } from "next/font/google";
import { Navbar } from "@/components/layout/Navbar";
import { BottomPlayerBar } from "@/components/music-player/BottomPlayerBar";
import { PlayerProvider } from "@/components/music-player/PlayerContext";
import "./globals.css";
import { Footer } from "@/components/layout/Footer";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SingSong — Temukan Musik dari Cerita Perasaanmu",
  description:
    "Ceritakan perasaanmu dengan bahasa sehari-hari, lalu biarkan AI meracik playlist dari katalog lagu yang selaras dengan suasana hatimu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${dmSans.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-cream text-ink font-sans">
        <PlayerProvider>
          <Navbar />
          <main className="flex-1 w-full">{children}</main>
          <Footer />
          <BottomPlayerBar />
        </PlayerProvider>
      </body>
    </html>
  );
}
