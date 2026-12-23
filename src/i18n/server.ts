import { cookies } from "next/headers";
import { isLocale, type Locale } from "./locales";

export async function currentLocale(): Promise<Locale> {
  const v = (await cookies()).get("asa_locale")?.value;
  return isLocale(v) ? v : "fr";
}
