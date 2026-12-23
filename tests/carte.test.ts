import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { config } from "@/server/config";
import { mapTile } from "@/server/locations/tiles";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "carte-"));
config.mapDir = dir;
const PNG = Buffer.from("89504e470d0a1a0a0000", "hex");
afterEach(() => { vi.unstubAllGlobals(); });
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

it("télécharge une image une seule fois, puis la sert depuis le serveur", async () => {
  const net = vi.fn(async () => new Response(PNG)); vi.stubGlobal("fetch", net);
  const [a, b] = await Promise.all([mapTile(13, 4143, 3787), mapTile(13, 4143, 3787)]);
  expect(a).toEqual(PNG); expect(b).toEqual(PNG);
  expect(await mapTile(13, 4143, 3787)).toEqual(PNG);
  expect(net).toHaveBeenCalledTimes(1);
});
it("sans Internet, sert une image gardée même ancienne", async () => {
  fs.utimesSync(path.join(dir, "13", "4143", "3787.png"), 0, 0);
  const net = vi.fn(async () => { throw new Error("hors ligne"); }); vi.stubGlobal("fetch", net);
  expect(await mapTile(13, 4143, 3787)).toEqual(PNG);
  expect(net).toHaveBeenCalledTimes(1);
  expect(await mapTile(13, 4144, 3787)).toBeNull();
});
it("refuse une adresse hors de la carte et une réponse qui n'est pas une image", async () => {
  const net = vi.fn(async () => new Response("<html>")); vi.stubGlobal("fetch", net);
  expect(await mapTile(2, 4, 0)).toBeNull(); expect(await mapTile(20, 1, 1)).toBeNull(); expect(await mapTile(3, 1.5, 1)).toBeNull();
  expect(net).not.toHaveBeenCalled();
  expect(await mapTile(3, 1, 1)).toBeNull();
  expect(fs.existsSync(path.join(dir, "3", "1", "1.png"))).toBe(false);
});
