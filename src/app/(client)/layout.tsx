import Link from "next/link";
import { ClientHeader } from "@/components/client-header";
import { currentLocale } from "@/i18n/server";
import { UI } from "@/i18n/ui";
import { config } from "@/server/config";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const ui = UI[await currentLocale()];
  return (
    <div className="flex min-h-dvh flex-col">
      <ClientHeader />
      <main id="contenu" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-10 pt-6 sm:px-6">{children}</main>
      <footer className="print:hidden mx-auto flex w-full max-w-6xl gap-5 px-4 pb-6 text-[15px] text-muted sm:px-6">
        <Link href="/confidentialite" className="inline-flex min-h-9 items-center underline underline-offset-4">{ui.nav_privacy}</Link>
        {config.demoMode && <Link href="/demo" className="inline-flex min-h-9 items-center underline underline-offset-4">{ui.nav_demo}</Link>}
      </footer>
    </div>
  );
}
