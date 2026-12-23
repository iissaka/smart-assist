import { companyLogo } from "@/server/companies/service";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const logo = await companyLogo((await params).slug);
  if (!logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(logo.data), { headers: { "content-type": logo.type, "cache-control": "public, max-age=86400" } });
}
