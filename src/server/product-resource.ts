import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";

export function isPublicAddress(address: string) {
  try {
    return ipaddr.process(address).range() === "unicast";
  } catch {
    return false;
  }
}
export async function readPublicResource(
  website: string,
  options: {
    accept: string;
    maxBytes: number;
    timeoutMs: number;
  },
) {
  let url = new URL(website);
  const signal = AbortSignal.timeout(options.timeoutMs);
  for (let redirect = 0; redirect < 5; redirect++) {
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      throw new Error("Enter a public HTTP or HTTPS website.");
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    const addresses = await lookup(hostname, { all: true });
    if (
      !addresses.length ||
      addresses.some((item) => !isPublicAddress(item.address))
    )
      throw new Error("Enter a public website URL.");
    const address = addresses[0]!;
    const pinnedLookup: LookupFunction = (_host, options, callback) => {
      if (typeof options === "object" && options.all) callback(null, addresses);
      else callback(null, address.address, address.family);
    };
    const response = await new Promise<{
      status: number;
      location?: string;
      bytes: Buffer;
      contentType: string;
    }>((resolve, reject) => {
      const req = (url.protocol === "https:" ? httpsRequest : httpRequest)(
        url,
        {
          lookup: pinnedLookup,
          signal,
          agent: false,
          headers: {
            "User-Agent": "GetLaunched/1.0 (product listing preview)",
            Accept: options.accept,
            "Accept-Encoding": "identity",
          },
        },
        (res) => {
          const status = res.statusCode ?? 500;
          if (status >= 300 && status < 400) {
            res.resume();
            resolve({
              status,
              location: res.headers.location,
              bytes: Buffer.alloc(0),
              contentType: "",
            });
            return;
          }
          if (status !== 200) {
            res.resume();
            reject(
              new Error(
                "This website could not be read. Enter the details manually.",
              ),
            );
            return;
          }
          let size = 0;
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > options.maxBytes) {
              req.destroy(new Error("Resource is too large to read."));
              return;
            }
            chunks.push(chunk);
          });
          res.on("error", reject);
          res.on("end", () =>
            resolve({
              status,
              bytes: Buffer.concat(chunks),
              contentType: res.headers["content-type"] ?? "",
            }),
          );
        },
      );
      req.on("error", reject);
      req.end();
    });
    if (response.location) {
      url = new URL(response.location, url);
      continue;
    }
    return {
      url: url.href,
      bytes: response.bytes,
      contentType: response.contentType,
    };
  }
  throw new Error("This website redirects too many times.");
}
