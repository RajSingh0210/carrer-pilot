import type { Metadata, Viewport } from "next";
import { Geist_Mono, Red_Hat_Display } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

const display = Red_Hat_Display({ subsets: ["latin"], variable: "--font-display" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: { default: "CareerPilot", template: "%s | CareerPilot" },
  description: "A study plan built around the developer job you want next.",
};

/** A phone's status bar continues the page. */
export const viewport: Viewport = { themeColor: "#050607", colorScheme: "dark" };

const RootLayout = async ({ children }: { children: ReactNode }) => {
  // A page built in advance has no nonce, so the content security policy would block its scripts.
  await connection();
  return (
    <html lang="en" className={`${display.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
};

export default RootLayout;
