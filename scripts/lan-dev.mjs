// Local multi-device testing: `npm run dev:lan`
//
// Phones only allow the camera on https pages, and an https page can only talk
// to an https game server. Making phones trust two self-signed servers is
// unreliable, so this script puts everything behind ONE https address:
//
//   https://<laptop-ip>:3000/socket.io/*  ->  game server   (http://127.0.0.1:3001)
//   https://<laptop-ip>:3000/*            ->  next dev      (http://127.0.0.1:3002)
//
// The web app is started with NEXT_PUBLIC_SERVER_URL="/" (same origin).
// Start the game server separately: `npm start` in the backend repo.

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const PORT = Number(process.env.PORT || 3000);
const NEXT_PORT = Number(process.env.NEXT_DEV_PORT || 3002);
const GAME = new URL(process.env.GAME_SERVER || "http://127.0.0.1:3001");
const GAME_PORT = Number(GAME.port || 80);

const lanIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((i) => i && i.family === "IPv4" && !i.internal)
  .map((i) => i.address);

const certDir = path.resolve("certificates");
const keyFile = path.join(certDir, "dev-key.pem");
const certFile = path.join(certDir, "dev-cert.pem");
if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
  const san = [...lanIps.map((ip) => `IP:${ip}`), "IP:127.0.0.1", "DNS:localhost"].join(",");
  console.error(`Missing ${keyFile} / ${certFile}. Create them with:\n
  mkdir certificates
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -keyout certificates/dev-key.pem -out certificates/dev-cert.pem -subj "/CN=D3ATHSYNC local dev" -addext "subjectAltName=${san}"\n`);
  process.exit(1);
}

// 1. Next dev server on localhost only.
const nextBin = path.resolve("node_modules/next/dist/bin/next");
const nextProc = spawn(process.execPath, [nextBin, "dev", "--turbopack", "--hostname", "127.0.0.1", "--port", String(NEXT_PORT)], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SERVER_URL: "/" },
});
const stop = () => {
  nextProc.kill();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
nextProc.on("exit", (code) => process.exit(code ?? 0));

// 2. HTTPS front door that routes by path.
const route = (url = "") =>
  url.startsWith("/socket.io/") ? { host: GAME.hostname, port: GAME_PORT, name: "game server" } : { host: "127.0.0.1", port: NEXT_PORT, name: "web app" };

const server = https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, (req, res) => {
  const t = route(req.url);
  const upstream = http.request(
    { host: t.host, port: t.port, method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-proto": "https" } },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    }
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
    res.end(t.name === "game server" ? `Game server not reachable at ${GAME.href}. Start it with \`npm start\` in the backend.` : "Web app is still starting. Reload in a few seconds.");
  });
  req.pipe(upstream);
});

// WebSockets (socket.io + Next hot reload): replay the request head, then pipe raw bytes.
server.on("upgrade", (req, socket, head) => {
  const t = route(req.url);
  const upstream = net.connect(t.port, t.host, () => {
    let raw = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    upstream.write(raw + "\r\n");
    if (head && head.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`\n  D3ATHSYNC LAN dev  (game server expected at ${GAME.href})`);
  for (const ip of lanIps) console.log(`  → open https://${ip}:${PORT} on every device`);
  console.log("");
});
