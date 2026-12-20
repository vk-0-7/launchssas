import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * A tiny HTTP endpoint so the web app can wake the worker the moment there's
 * work (an order paid, an admin opening a CAPTCHA), instead of the worker
 * asking the database every few seconds.
 *
 *   POST /wake   Authorization: Bearer <WORKER_WAKE_SECRET>   → 204
 *   GET  /health                                              → 200
 *
 * It touches nothing but the wake signal, so a request can't do more than
 * make the worker look for work early.
 */
export function startWakeServer({
  port,
  secret,
  onWake,
}: {
  port: number;
  secret: string;
  onWake: () => void;
}) {
  const expected = digest(`Bearer ${secret}`);
  const server = createServer((request, response) => {
    const path = (request.url ?? "").split("?")[0];
    if (request.method === "GET" && path === "/health") {
      response.writeHead(200, { "Content-Type": "text/plain" }).end("ok");
      return;
    }
    if (request.method === "POST" && path === "/wake") {
      const given = digest(request.headers.authorization ?? "");
      if (!timingSafeEqual(given, expected)) {
        response.writeHead(401).end();
        return;
      }
      onWake();
      response.writeHead(204).end();
      return;
    }
    response.writeHead(404).end();
  });
  // Nothing is read from the body; don't let a slow client hold a socket.
  server.requestTimeout = 10_000;
  server.headersTimeout = 10_000;
  return new Promise<typeof server>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, () => resolve(server));
  });
}
