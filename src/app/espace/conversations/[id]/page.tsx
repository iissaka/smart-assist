import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/space/shell";
import { dateTime, time } from "@/lib/format";
import { requireCompanyPage } from "@/server/auth/staff";
import { spaceConversation } from "@/server/space/service";

export const metadata = { title: "Conversation" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireCompanyPage(`/espace/conversations/${id}`);
  const conv = await spaceConversation(staff, id);
  if (!conv) notFound();
  return (
    <>
      <PageHead title="Conversation" lead={`Commencée le ${dateTime(conv.startedAt)}. Votre lecture est notée dans le journal.`}>
        <Link href="/espace/conversations" className="btn btn-white"><ArrowLeft aria-hidden size={17} />Toutes les conversations</Link>
      </PageHead>
      <div className="card"><div className="card-body">
        <ol className="list-unstyled d-flex flex-column gap-3 mb-0" aria-label="Messages">
          {conv.messages.map((m, i) => (
            <li key={i} className={`d-flex flex-column ${m.role === "client" ? "align-items-end" : "align-items-start"}`}>
              <div className={`rounded-4 px-3 py-2 ${m.role === "client" ? "bg-primary-subtle" : "bg-body-tertiary"}`} style={{ maxWidth: "min(85%, 60ch)", whiteSpace: "pre-line" }}>
                <span className="visually-hidden">{m.role === "client" ? "Client : " : "Chat : "}</span>{m.content}
              </div>
              <span className="small text-body-secondary mt-1">
                {m.role === "client" ? "Client" : "Chat"} · {time(m.createdAt)}
                {m.unanswered && <span className="text-danger-emphasis fw-semibold ms-2"><TriangleAlert aria-hidden size={13} className="me-1" />sans réponse</span>}
              </span>
            </li>
          ))}
        </ol>
      </div></div>
    </>
  );
}
