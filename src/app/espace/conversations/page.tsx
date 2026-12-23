import { ChevronLeft, ChevronRight, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { Empty, PageHead } from "@/components/space/shell";
import { dateTime } from "@/lib/format";
import { requireCompanyPage } from "@/server/auth/staff";
import { PAGE, spaceConversations } from "@/server/space/service";

export const metadata = { title: "Conversations" };

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const staff = await requireCompanyPage("/espace/conversations");
  const page = Math.max(0, Number((await searchParams).page) || 0);
  const list = await spaceConversations(staff, page);
  return (
    <>
      <PageHead title="Conversations" lead="Ce que les clients ont écrit au chat. Numéros et codes sont masqués ; rien n'indique qui a écrit." />
      {!list.length && !page ? <Empty icon={MessagesSquare} title="Pas encore de conversation" text="Les conversations s'affichent ici dès qu'un client écrit au chat." /> : (
        <div className="card">
          <div className="table-responsive"><table className="table table-hover align-middle mb-0">
            <thead><tr><th scope="col">Dernier message</th><th scope="col" className="text-end">Questions</th><th scope="col" className="text-end">Sans réponse</th><th scope="col"><span className="visually-hidden">Ouvrir</span></th></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.id} data-testid="conversation">
                <td>{dateTime(c.lastActiveAt)}</td>
                <td className="text-end">{c.questions}</td>
                <td className="text-end">{c.missed ? <span className="badge rounded-pill text-bg-danger">{c.missed}</span> : <span className="text-body-secondary">0</span>}</td>
                <td className="text-end"><Link href={`/espace/conversations/${c.id}`} className="btn btn-white btn-sm" aria-label={`Lire la conversation du ${dateTime(c.lastActiveAt)}`}>Lire</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
          {(page > 0 || list.length === PAGE) && (
            <div className="card-body d-flex gap-2 justify-content-end border-top">
              {page > 0 && <Link href={`/espace/conversations?page=${page - 1}`} className="btn btn-white btn-sm"><ChevronLeft aria-hidden size={16} />Plus récentes</Link>}
              {list.length === PAGE && <Link href={`/espace/conversations?page=${page + 1}`} className="btn btn-white btn-sm">Plus anciennes<ChevronRight aria-hidden size={16} /></Link>}
            </div>
          )}
        </div>
      )}
    </>
  );
}
