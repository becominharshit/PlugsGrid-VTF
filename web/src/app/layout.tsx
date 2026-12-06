import type { Metadata } from "next";
import { Geist, JetBrains_Mono, Outfit } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ReportProvider } from "@/lib/report-context";
import { AppShell } from "@/components/AppShell";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-outfit",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PulseGrid VTF — Deterministic Visual Task Factory",
  description:
    "True-Black Solar-Neon diagnostic studio for multi-channel ICU vital-sign trend chart VLM evaluation (normalized units), AST mutation validation evidence, and live seed synthesis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${geist.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#000000] text-[#FAFAFA] font-sans antialiased selection:bg-[#FF6B00]/30 selection:text-[#FFF3C4]">
        <AuthProvider>
          <ReportProvider>
            <AppShell>{children}</AppShell>
          </ReportProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
