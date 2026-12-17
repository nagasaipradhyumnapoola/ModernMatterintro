import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const youngSerif = localFont({ src: "./YoungSerif-Regular.ttf", variable: "--font-young-serif", display: "swap" });

export const metadata: Metadata = {
  title: "ModernMatter. We make your digital presence matter",
  description:
    "ModernMatter builds stunning websites, intelligent automations, custom software and seamless digital experiences. Makers of TableAssist for restaurants.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={youngSerif.variable}>
      <body>{children}</body>
    </html>
  );
}
