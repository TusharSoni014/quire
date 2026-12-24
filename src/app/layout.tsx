import type { Metadata } from "next";
import { Funnel_Display, Funnel_Sans, Geist_Mono, Literata } from "next/font/google";

import { Providers } from "@/components/providers";

import "./globals.css";

const display = Funnel_Display({ variable: "--font-funnel-display", subsets: ["latin"] });
const sans = Funnel_Sans({ variable: "--font-funnel-sans", subsets: ["latin"] });
// A typeface drawn for long reading. Everything people write is set in it.
const page = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });

export const metadata: Metadata = {
  title: { default: "Quire", template: "%s | Quire" },
  description:
    "An open-source document editor. Write, add pictures, share by email, and import Word, Markdown and text files.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${page.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
