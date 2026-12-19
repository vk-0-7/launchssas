import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("~/env", () => ({ env: {} }));

import {
  deleteOrderProofs,
  discardProof,
  memoryStore,
  moveProof,
  proofKey,
  readProof,
  setObjectStore,
  storeProof,
} from "./storage";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const dataUrl = "data:image/jpeg;base64," + jpeg.toString("base64");

afterEach(() => setObjectStore(undefined));

it("isn't set up without the R2 settings", async () => {
  const { storageConfigured } = await import("./storage");
  expect(storageConfigured()).toBe(false);
});

describe("proof screenshots in R2", () => {
  it("uploads a proof and keeps only its reference", async () => {
    const store = memoryStore();
    setObjectStore(store);
    const stored = await storeProof("order1", "task1", dataUrl);
    const key = proofKey("order1", "task1", jpeg);
    expect(key).toMatch(/^proofs\/order1\/task1\/[0-9a-f]{16}\.jpg$/);
    expect(stored).toBe("r2:" + key);
    expect(store.objects.get(key)).toEqual(jpeg);
    expect(await readProof(stored)).toEqual(jpeg);
  });

  it("still reads proofs kept in the database", async () => {
    setObjectStore(memoryStore());
    expect(await readProof(dataUrl)).toEqual(jpeg);
    expect(await readProof(null)).toBeNull();
    expect(await readProof("data:image/png;base64,AAAA")).toBeNull();
    expect(await readProof("r2:proofs/none/none/0.jpg")).toBeNull();
  });

  it("keeps the image in the database when R2 isn't set up or the upload fails", async () => {
    setObjectStore(null);
    expect(await storeProof("o", "t", dataUrl)).toBe(dataUrl);
    expect(await storeProof("o", "t", null)).toBeNull();

    const errors = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    setObjectStore({
      ...memoryStore(),
      put: () => Promise.reject(new Error("R2 is down")),
    });
    expect(await storeProof("o", "t", dataUrl)).toBe(dataUrl);
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it("deletes a replaced proof, and every proof of a deleted order", async () => {
    const store = memoryStore();
    setObjectStore(store);
    const a = await storeProof("o1", "t1", dataUrl);
    const other = Buffer.concat([jpeg, Buffer.from([7])]);
    await storeProof(
      "o1",
      "t2",
      "data:image/jpeg;base64," + other.toString("base64"),
    );
    await storeProof("o2", "t3", dataUrl);
    await discardProof(a);
    await discardProof(dataUrl); // inline: nothing to delete
    expect([...store.objects.keys()]).toHaveLength(2);
    await deleteOrderProofs(["o1"]);
    expect([...store.objects.keys()]).toEqual([proofKey("o2", "t3", jpeg)]);
  });

  it("only reports a move once R2 holds every byte", async () => {
    setObjectStore({ ...memoryStore(), size: () => Promise.resolve(3) });
    await expect(moveProof("o", "t", dataUrl)).rejects.toThrow(/expected 9/);
    setObjectStore(memoryStore());
    expect(await moveProof("o", "t", dataUrl)).toEqual({
      ref: "r2:" + proofKey("o", "t", jpeg),
      key: proofKey("o", "t", jpeg),
      bytes: jpeg.length,
    });
    expect(await moveProof("o", "t", null)).toBeNull();
  });
});
