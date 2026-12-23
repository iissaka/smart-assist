import { asSystem } from "../db";
import { AppError } from "../errors";
import { sha256 } from "../crypto";

/** Fenêtre fixe, en base : reste valable avec plusieurs instances. */
export async function rateLimit(scope: string, subject: string, max: number, windowSeconds: number) {
  const key = `${scope}:${sha256(subject).slice(0, 32)}`;
  const count = await asSystem(async (tx) => {
    const [row] = await tx.query<{ count: number }>(
      `insert into rate_limits (key, window_start)
       values ($1, to_timestamp(floor(extract(epoch from now()) / $2::int) * $2::int))
       on conflict (key, window_start) do update set count = rate_limits.count + 1
       returning count`,
      [key, windowSeconds],
    );
    return row!.count;
  });
  if (count > max) {
    throw new AppError("rate_limited", "Trop de tentatives en peu de temps. Patientez quelques minutes, puis réessayez.");
  }
}
