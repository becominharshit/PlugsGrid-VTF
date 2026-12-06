import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ReportProvider } from "@/lib/report-context";
import { AppShell } from "@/components/AppShell";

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
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Outfit:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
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
