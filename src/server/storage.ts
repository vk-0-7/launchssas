import { createHash } from "node:crypto";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { env } from "~/env";

/**
 * Files kept in Cloudflare R2 instead of the database. The bucket is private:
 * everything is read back through our own signed-in routes.
 *
 * A stored file is referenced from the database as "r2:<key>". Older rows
 * (and any upload that failed) hold the file inline as a data URL; every
 * reader here understands both.
 */
export type ObjectStore = {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** The object's bytes, or null if there's no such object. */
  get(key: string): Promise<Buffer | null>;
  /** The object's size in bytes, or null if there's no such object. */
  size(key: string): Promise<number | null>;
  list(prefix: string): Promise<string[]>;
  remove(keys: string[]): Promise<void>;
};

const REF = "r2:";
const JPEG_DATA_URL = /^data:image\/jpeg;base64,(.+)$/;

let store: ObjectStore | null | undefined;

/** Tests swap in a store held in memory (or none, as if R2 weren't set up). */
export function setObjectStore(next: ObjectStore | null | undefined) {
  store = next;
}

function r2(): ObjectStore | null {
  if (store !== undefined) return store;
  const account = env.R2_ACCOUNT_ID;
  const bucket = env.R2_BUCKET_NAME;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (!account || !bucket || !accessKeyId || !secretAccessKey)
    return (store = null);
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${account}.r2.cloudflarestorage.com`,
    // Explicit, so the AWS keys used for email are never picked up here.
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 3,
  });
  const missing = (error: unknown) =>
    error instanceof NoSuchKey ||
    (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
      ?.httpStatusCode === 404;
  return (store = {
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          // R2 checks the bytes it received against this before storing.
          ContentMD5: createHash("md5").update(body).digest("base64"),
        }),
      );
    },
    async get(key) {
      try {
        const object = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key }),
        );
        return object.Body
          ? Buffer.from(await object.Body.transformToByteArray())
          : null;
      } catch (error) {
        if (missing(error)) return null;
        throw error;
      }
    },
    async size(key) {
      try {
        const head = await client.send(
          new HeadObjectCommand({ Bucket: bucket, Key: key }),
        );
        return head.ContentLength ?? null;
      } catch (error) {
        if (missing(error)) return null;
        throw error;
      }
    },
    async list(prefix) {
      const keys: string[] = [];
      let token: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ContinuationToken: token,
          }),
        );
        for (const object of page.Contents ?? [])
          if (object.Key) keys.push(object.Key);
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
      return keys;
    },
    async remove(keys) {
      for (let i = 0; i < keys.length; i += 1000)
        await client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: {
              Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })),
              Quiet: true,
            },
          }),
        );
    },
  });
}

export function storageConfigured() {
  return r2() !== null;
}

/** Where a proof screenshot goes: per order, named by its content. */
export function proofKey(orderId: string, taskId: string, jpeg: Buffer) {
  const hash = createHash("sha256").update(jpeg).digest("hex").slice(0, 16);
  return `proofs/${orderId}/${taskId}/${hash}.jpg`;
}

const keyOf = (stored: string | null | undefined) =>
  stored?.startsWith(REF) ? stored.slice(REF.length) : null;

/** The JPEG bytes of a data URL, or null if it isn't one. */
export function jpegFromDataUrl(value: string | null | undefined) {
  const data = JPEG_DATA_URL.exec(value ?? "")?.[1];
  return data ? Buffer.from(data, "base64") : null;
}

/**
 * Saves a proof screenshot (a JPEG data URL from the agent) to R2 and returns
 * what to keep in the database: its reference, or the data URL itself when R2
 * isn't set up or the upload fails, so a proof is never lost.
 */
export async function storeProof(
  orderId: string,
  taskId: string,
  proof: string | null,
): Promise<string | null> {
  const jpeg = jpegFromDataUrl(proof);
  const objects = r2();
  if (!jpeg || !objects) return proof;
  const key = proofKey(orderId, taskId, jpeg);
  try {
    await objects.put(key, jpeg, "image/jpeg");
    return REF + key;
  } catch (error) {
    console.error(
      `Couldn't save the proof for ${taskId} to R2, keeping it in the database: ${error instanceof Error ? error.message : String(error)}`,
    );
    return proof;
  }
}

/** A stored proof's JPEG bytes, from R2 or inline. */
export async function readProof(stored: string | null | undefined) {
  const key = keyOf(stored);
  if (!key) return jpegFromDataUrl(stored);
  const objects = r2();
  if (!objects) return null;
  return objects.get(key);
}

/**
 * Deletes a proof that has been replaced (a newer run took a new one).
 * Best effort: an object left behind is only storage.
 */
export async function discardProof(stored: string | null | undefined) {
  const key = keyOf(stored);
  const objects = r2();
  if (!key || !objects) return;
  try {
    await objects.remove([key]);
  } catch (error) {
    console.error(
      `Couldn't delete ${key} from R2: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** Deletes every proof of these orders (when an account is deleted). */
export async function deleteOrderProofs(orderIds: string[]) {
  const objects = r2();
  if (!objects) return;
  for (const orderId of orderIds) {
    const keys = await objects.list(`proofs/${orderId}/`);
    if (keys.length) await objects.remove(keys);
  }
}

/**
 * Moves one inline proof to R2: uploads it, checks R2 has every byte, and
 * returns the reference to store. Null if it isn't an inline proof.
 */
export async function moveProof(
  orderId: string,
  taskId: string,
  stored: string | null,
) {
  const jpeg = jpegFromDataUrl(stored);
  const objects = r2();
  if (!jpeg) return null;
  if (!objects) throw new Error("R2 isn't set up.");
  const key = proofKey(orderId, taskId, jpeg);
  await objects.put(key, jpeg, "image/jpeg");
  const size = await objects.size(key);
  if (size !== jpeg.length)
    throw new Error(
      `R2 has ${size ?? "nothing"} bytes for ${key}, expected ${jpeg.length}.`,
    );
  return { ref: REF + key, key, bytes: jpeg.length };
}

/** Deletes objects uploaded for nothing (the row changed meanwhile). */
export async function removeObjects(keys: string[]) {
  const objects = r2();
  if (objects && keys.length) await objects.remove(keys);
}

/** An object store in memory, for tests. */
export function memoryStore(): ObjectStore & { objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  return {
    objects,
    async put(key, body) {
      objects.set(key, Buffer.from(body));
    },
    async get(key) {
      return objects.get(key) ?? null;
    },
    async size(key) {
      return objects.get(key)?.length ?? null;
    },
    async list(prefix) {
      return [...objects.keys()].filter((key) => key.startsWith(prefix));
    },
    async remove(keys) {
      for (const key of keys) objects.delete(key);
    },
  };
}
