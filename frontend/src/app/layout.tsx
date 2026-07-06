import type { Metadata } from "next";
import { Space_Grotesk, Inter, IBM_Plex_Sans_Thai, Rubik } from "next/font/google";
import "./globals.css";
import { SmoothScroll } from "@/components/atoms/SmoothScroll";

const display = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const logo = Rubik({
  variable: "--font-logo",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const body = Inter({
  variable: "--font-body",
  subsets: ["latin"],
});

const thai = IBM_Plex_Sans_Thai({
  variable: "--font-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Typhoon ASR Streaming — Interactive Demo",
  description:
    "Steerable low-latency Thai speech recognition with real-time shallow fusion: cache-aware streaming models you can steer at decode time. IEEE SLT 2026 · Typhoon / SCB DataX.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${thai.variable} ${logo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
