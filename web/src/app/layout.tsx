import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ReportProvider } from "@/lib/report-context";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "PulseGrid VTF — Visual Task Factory",
  description: "Generate reproducible vital-sign chart tasks and benchmark how vision models interpret them.",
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
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400..600&family=Geist:wght@400..700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <AuthProvider>
          <ReportProvider>
            <AppShell>{children}</AppShell>
          </ReportProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
