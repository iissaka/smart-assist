"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-semibold hover:bg-canvas print:hidden">
      <Printer aria-hidden className="size-4" /> Imprimer ou enregistrer en PDF
    </button>
  );
}
