/**
 * Accès depuis un téléphone : les navigateurs n'autorisent la localisation qu'en HTTPS (ou sur localhost).
 * Lance l'application (port 3000) et un relais HTTPS local (port 3443) avec un certificat créé sur cet ordinateur.
 * Le téléphone affichera un avertissement la première fois : le certificat n'est signé par personne, il faut l'accepter.
 * Usage : npm run build, puis npm run mobile. Réservé à un réseau local de confiance.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { createRequire } from "node:module";
import { networkInterfaces } from "node:os";
import path from "node:path";

const APP = Number(process.env.PORT ?? 3000);
const SECURE = Number(process.env.HTTPS_PORT ?? 3443);
const dir = path.join(".data", "https");
// Wi-Fi d'abord : les autres cartes sont souvent virtuelles (machines virtuelles, VPN).
const lan = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => ({ name, ip: i.address })))
  .sort((a, b) => Number(/wi-?fi|wlan/i.test(b.name)) - Number(/wi-?fi|wlan/i.test(a.name)));
const ips = lan.map((x) => x.ip);

function openssl() {
  const candidates = [process.env.OPENSSL, "openssl", "C:/Program Files/Git/usr/bin/openssl.exe", "C:/Program Files/Git/ucrt64/bin/openssl.exe", "C:/Program Files/Git/mingw64/bin/openssl.exe"];
  for (const c of candidates.filter(Boolean)) {
    try { execFileSync(c, ["version"], { stdio: "ignore" }); return c; } catch { /* suivant */ }
  }
  throw new Error("OpenSSL est introuvable. Installez Git pour Windows, ou indiquez son chemin dans la variable OPENSSL.");
}

function certificate() {
  mkdirSync(dir, { recursive: true });
  const names = ["localhost", "127.0.0.1", ...ips];
  const stamp = path.join(dir, "names.json");
  if (!existsSync(path.join(dir, "cert.pem")) || readFileSync(stamp, "utf8") !== JSON.stringify(names)) {
    const san = names.map((n) => (/^[\d.]+$/.test(n) ? `IP:${n}` : `DNS:${n}`)).join(",");
    execFileSync(openssl(), ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "365", "-subj", "/CN=Smart Assist local",
      "-addext", `subjectAltName=${san}`, "-keyout", path.join(dir, "key.pem"), "-out", path.join(dir, "cert.pem")], { stdio: "ignore" });
    writeFileSync(stamp, JSON.stringify(names));
  }
  return { key: readFileSync(path.join(dir, "key.pem")), cert: readFileSync(path.join(dir, "cert.pem")) };
}

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
// Le relais transmet l'adresse et le protocole d'origine : l'application doit les croire pour fabriquer des QR codes en https.
const app = spawn(process.execPath, [next, "start", "-p", String(APP)], { stdio: "inherit", env: { ...process.env, TRUST_PROXY: "true" } });
app.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => app.kill(sig));

https.createServer(certificate(), (req, res) => {
  const headers = { ...req.headers, "x-forwarded-proto": "https", "x-forwarded-for": req.socket.remoteAddress ?? "" };
  const up = http.request({ host: "127.0.0.1", port: APP, method: req.method, path: req.url, headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" }); res.end("Application en cours de démarrage. Réessayez dans un instant."); });
  req.pipe(up);
}).listen(SECURE, () => {
  console.log(`\nSur cet ordinateur : http://localhost:${APP}`);
  for (const { name, ip } of lan) console.log(`Sur un téléphone du même réseau (${name}) : https://${ip}:${SECURE}`);
  console.log("Au premier accès, le téléphone signale un certificat inconnu : choisissez « Paramètres avancés », puis « Continuer ».\n");
});
