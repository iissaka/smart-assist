"use client";
import { Bot, BarChart3, BrainCircuit, FileText, FolderOpen, LayoutDashboard, LogOut, MapPin, MessageSquare, ScanLine, ScrollText, Settings, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Mark } from "@/components/ui";
import { api } from "@/lib/api";
import { ROLE } from "@/lib/labels";
import type { Staff } from "@/server/auth/staff";

type Item = [href: string, label: string, icon: LucideIcon];
const DESK: Item[] = [["/agent", "Dashboard agent", LayoutDashboard], ["/agent/accueil", "Accueil client", ScanLine], ["/agent/dossiers", "Dossiers de visite", FolderOpen]];
const ADMIN: Item[] = [["/admin", "Paramètres", Settings], ["/admin/points", "Points de service", MapPin], ["/admin/documents", "Gestion documentaire", FileText], ["/admin/ia", "IA et apprentissage", BrainCircuit]];
const KPI: Item = ["/indicateurs", "Indicateurs", BarChart3];
const LOG: Item = ["/admin/journal", "Journal d'audit", ScrollText];

export function StaffNav({ staff }: { staff: Staff }) {
  const path = usePathname();
  const router = useRouter();
  const items = staff.role === "admin" ? [["/mon-chat", "Mon chat", Bot], ["/agent", "Dashboard", LayoutDashboard], DESK[2]!, ...ADMIN.slice(1), KPI, LOG, ADMIN[0]!] as Item[] : [...DESK, KPI, ...(staff.role === "supervisor" ? [LOG] : [])];
  const active = items.map(([h]) => h).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];
  const logout = async () => {
    await api("/api/auth/logout", {});
    router.replace("/connexion");
    router.refresh();
  };
  const link = "flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-ctl px-3 font-semibold";
  return (
    <div className="red-deep text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3 focus:text-ink">Aller au contenu</a>
      <div className="flex items-center justify-between gap-4 px-4 py-3.5 lg:block"><Mark light />
        <button type="button" onClick={() => void logout()} className={`${link} text-white/85 hover:bg-white/10 lg:hidden`}><LogOut aria-hidden className="size-4.5" />Quitter</button>
      </div>
      <nav aria-label="Espace agence" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:pt-3">
        {items.map(([href, label, Icon]) => (
          <Link key={href} href={href} aria-current={href === active ? "page" : undefined} className={`${link} ${href === active ? "bg-brand text-white shadow-[0_8px_18px_-10px_#000]" : "text-white/85 hover:bg-white/10 hover:text-white"}`}>
            <Icon aria-hidden className={`size-4.5 shrink-0`} />{label}
          </Link>
        ))}
        <Link href="/c/airtel" className={`${link} text-white/85 hover:bg-white/10 hover:text-white lg:mt-auto`}><MessageSquare aria-hidden className="size-4.5 shrink-0" />Conseiller IA</Link>
      </nav>
      <div className="hidden border-t border-white/15 p-4 lg:block">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-brand"><UserRound className="size-5.5" /></span>
          <div className="min-w-0 leading-snug"><p className="font-semibold">{staff.fullName}</p><p className="text-sm text-white/80">{ROLE[staff.role]}{staff.pointName && `, ${staff.pointName}`}</p></div>
        </div>
        <button type="button" onClick={() => void logout()} className="mt-2 inline-flex min-h-9 items-center gap-2 text-[15px] font-semibold underline decoration-white/40 underline-offset-4"><LogOut aria-hidden className="size-4" />Se déconnecter</button>
      </div>
    </div>
  );
}
