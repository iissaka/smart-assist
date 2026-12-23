import { Robot } from "./art";
import type { ChatCompany } from "./chat";

export const titleOf = (c: Pick<ChatCompany, "engine" | "name">) => (c.engine === "visits" ? `${c.name} Smart Assist` : c.name);

/** Logo de l'entreprise, ou à défaut le robot à sa couleur. */
export function CompanyFace({ company, className = "size-9" }: { company: Pick<ChatCompany, "logo">; className?: string }) {
  return company.logo
    // eslint-disable-next-line @next/next/no-img-element -- petite image servie par l'application
    ? <img src={company.logo} alt="" className={`${className} shrink-0 rounded-full border border-line bg-white object-contain`} />
    : <span aria-hidden className={`grid ${className} shrink-0 place-items-center rounded-full bg-brand-tint`}><Robot className="size-[78%]" /></span>;
}
export const CompanyMark = ({ company }: { company: ChatCompany }) => (
  <span className="flex min-w-0 items-center gap-2.5"><CompanyFace company={company} /><span className="truncate font-bold">{titleOf(company)}</span></span>
);
