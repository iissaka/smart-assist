"use client";
import "../console/console.scss";
import { BarChart3, ExternalLink, FileBarChart, Home, LayoutDashboard, LogOut, MessageCircleQuestion, MessagesSquare, PhoneCall, ScrollText, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { ROLE } from "@/lib/labels";
import { CompanyFace } from "../company-mark";

type Item = { href: string; label: string; icon: LucideIcon; owner?: boolean; count?: "questions" | "leads" };
/** Menu de l'espace : l'activité du chat, son suivi, l'équipe (gérant seulement). */
const GROUPS: [string, Item[]][] = [
  ["Activité", [
    { href: "/espace", label: "Tableau de bord", icon: LayoutDashboard },
    { href: "/espace/conversations", label: "Conversations", icon: MessagesSquare },
    { href: "/espace/questions", label: "Questions à traiter", icon: MessageCircleQuestion, count: "questions" },
    { href: "/espace/demandes", label: "Demandes de rappel", icon: PhoneCall, count: "leads" },
  ]],
  ["Suivi", [
    { href: "/espace/rapports", label: "Rapports", icon: FileBarChart },
    { href: "/espace/indicateurs", label: "Indicateurs", icon: BarChart3 },
  ]],
  ["Équipe", [
    { href: "/espace/equipe", label: "Utilisateurs", icon: Users, owner: true },
    { href: "/espace/journal", label: "Journal", icon: ScrollText, owner: true },
  ]],
];
const current = (path: string) => GROUPS.flatMap(([, items]) => items).filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];

export interface ShellProps {
  company: { name: string; slug: string; logo: string | null };
  user: { name: string; email: string; role: "owner" | "member" };
  counts: { questions: number; leads: number };
  children: React.ReactNode;
}

/** Espace d'une entreprise, dans le même style que la console de la plateforme. */
export function SpaceShell({ company, user, counts, children }: ShellProps) {
  const router = useRouter();
  const path = usePathname();
  const here = current(path);
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => { tabs.current?.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [path]);
  const logout = async () => { await api("/api/auth/logout", {}); router.replace("/connexion"); router.refresh(); };
  const groups = GROUPS.map(([c, items]) => [c, items.filter((i) => !i.owner || user.role === "owner")] as const).filter(([, items]) => items.length);

  const link = (i: Item, compact = false) => {
    const active = here?.href === i.href, n = i.count ? counts[i.count] : 0;
    return (
      <li key={i.href} className="nav-item">
        <Link href={i.href} aria-current={active ? "page" : undefined} className={`nav-link ${active ? "active" : ""} ${compact ? "py-2 text-nowrap" : ""}`}>
          <i.icon aria-hidden size={19} strokeWidth={2} />{i.label}
          {n > 0 && <span className={`badge rounded-pill ms-auto ${i.count === "leads" ? "text-bg-warning" : "text-bg-danger"}`}>{n}</span>}
        </Link>
      </li>
    );
  };

  return (
    <div className="bs" lang="fr">
      <div className="console d-flex" data-bs-theme="light">
        <aside className="console-side d-none d-lg-flex flex-column px-3 py-3">
          <div className="side-brand">
            <CompanyFace company={{ logo: company.logo }} className="size-10" />
            <div className="min-w-0 lh-sm"><div className="fw-bold text-truncate">{company.name}</div><div className="small text-body-secondary">Espace de l&apos;entreprise</div></div>
          </div>
          <nav aria-label="Espace"><ul className="nav nav-pills flex-column gap-1">
            {groups.map(([caption, items]) => <Fragment key={caption}><li className="side-caption">{caption}</li>{items.map((i) => link(i))}</Fragment>)}
          </ul></nav>
          <div className="mt-auto pt-4">
            <a href={`/c/${company.slug}`} target="_blank" rel="noreferrer" className="btn btn-white w-100"><ExternalLink aria-hidden size={17} />Voir le chat</a>
          </div>
        </aside>

        <div className="console-main flex-grow-1">
          <header className="console-top d-none d-lg-flex align-items-center gap-3">
            <nav aria-label="Fil d'Ariane" className="me-auto min-w-0"><ol className="breadcrumb mb-0 align-items-center flex-nowrap">
              <li className="breadcrumb-item"><Link href="/espace" className="d-flex align-items-center gap-2"><Home aria-hidden size={16} />{company.name}</Link></li>
              {here && here.href !== "/espace" && <li className={`breadcrumb-item ${path === here.href ? "active" : ""}`} aria-current={path === here.href ? "page" : undefined}>{path === here.href ? here.label : <Link href={here.href}>{here.label}</Link>}</li>}
              {here && path !== here.href && <li className="breadcrumb-item active" aria-current="page">Détail</li>}
            </ol></nav>
            <div className="d-flex align-items-center gap-2 ps-3 border-start">
              <span aria-hidden className="avatar">{user.name.trim().charAt(0).toUpperCase() || "?"}</span>
              <div className="lh-sm"><div className="fw-semibold">{user.name}</div><div className="small text-body-secondary">{ROLE[user.role]} · {user.email}</div></div>
              <button type="button" onClick={() => void logout()} className="btn btn-link text-body-secondary p-2" aria-label="Se déconnecter" title="Se déconnecter"><LogOut aria-hidden size={18} /></button>
            </div>
          </header>
          <header className="d-lg-none sticky-top bg-white border-bottom">
            <div className="d-flex align-items-center gap-2 px-3 pt-2">
              <CompanyFace company={{ logo: company.logo }} className="size-9" />
              <span className="fw-bold text-truncate me-auto">{company.name}</span>
              <a href={`/c/${company.slug}`} target="_blank" rel="noreferrer" className="btn btn-white btn-sm" aria-label="Voir le chat"><ExternalLink aria-hidden size={16} /></a>
              <button type="button" onClick={() => void logout()} className="btn btn-white btn-sm" aria-label="Se déconnecter"><LogOut aria-hidden size={16} /></button>
            </div>
            <nav ref={tabs} aria-label="Espace" className="console-tabs overflow-auto px-2 py-2"><ul className="nav nav-pills flex-nowrap gap-1">
              {groups.flatMap(([, items]) => items).map((i) => link(i, true))}
            </ul></nav>
          </header>
          <main id="contenu" className="console-body px-3 px-md-4 px-xl-5 py-4 py-lg-5">{children}</main>
        </div>
      </div>
    </div>
  );
}

/** Titre de page, comme dans la console. */
export function PageHead({ title, lead, children }: { title: string; lead: string; children?: React.ReactNode }) {
  return (
    <div className="d-flex flex-wrap align-items-end gap-3 mb-4">
      <div className="me-auto"><h1 className="h3 mb-1">{title}</h1><p className="text-body-secondary mb-0">{lead}</p></div>
      {children}
    </div>
  );
}

/** Carte vide, avec une phrase qui dit quoi attendre. */
export function Empty({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="card"><div className="card-body text-center py-5">
      <span aria-hidden className="icon-tile mx-auto mb-3"><Icon size={22} /></span>
      <h2 className="h6 mb-1">{title}</h2><p className="text-body-secondary mb-0">{text}</p>
    </div></div>
  );
}
