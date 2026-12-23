/** Ouvre la base au démarrage : migrations, première mise en service et fichier des accès sont prêts avant la première visite. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { asSystem } = await import("./server/db");
    await asSystem((tx) => tx.query("select 1"));
    await (await import("./server/ai/learning")).loadBrain();
    (await import("./server/scheduler")).startScheduler();
  }
}
