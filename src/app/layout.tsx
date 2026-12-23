import type { Metadata, Viewport } from "next";
import "@fontsource-variable/onest";
import { LocaleProvider } from "@/i18n/provider";
import { currentLocale } from "@/i18n/server";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Smart Assist", template: "%s | Smart Assist" },
  description: "Déposez un fichier : votre entreprise a son chat.",
  robots: { index: false, follow: false },
};
// Sur téléphone, le clavier réduit la page : le champ de saisie reste visible.
export const viewport: Viewport = { themeColor: "#ffffff", interactiveWidget: "resizes-content" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await currentLocale();
  return (
    <html lang={locale}>
      <body>
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
