import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { LanguageProvider } from "@/components/i18n/LanguageContext";

export const metadata: Metadata = {
  title: "BhashaCare — बोलकर इलाज",
  description:
    "Voice-first rural telemedicine prototype: speak symptoms, confirm by voice, get audio prescriptions. No keys needed.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="hi" className="h-full antialiased">
      <body className="min-h-full">
        <LanguageProvider>
          <AppShell>{children}</AppShell>
        </LanguageProvider>
      </body>
    </html>
  );
}
