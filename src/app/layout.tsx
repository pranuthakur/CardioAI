import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Script from "next/script";
import { ThemeProvider, themeInitScript } from "@/components/theme-provider";
import { SiteFooterHost } from "@/components/layout/site-footer-host";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "CardioAI — Smart Heart Risk Prediction",
    template: "%s | CardioAI",
  },
  description:
    "CardioAI is an educational machine-learning project that demonstrates heart disease risk prediction from structured health inputs. Not a medical diagnosis service.",
};

export const viewport: Viewport = {
  themeColor: "#0d1f33",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html suppressHydrationWarning
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Script id="theme-init" strategy="beforeInteractive">{themeInitScript}</Script>
        <ThemeProvider>
          {children}
          <SiteFooterHost />
        </ThemeProvider>
      </body>
    </html>
  );
}
