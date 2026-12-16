import { Prisma } from "@prisma/client";
import { getSchema } from "better-auth/db";
import { expect, it } from "vitest";

it("keeps every Better Auth core field present in the Prisma models", () => {
  const schema = getSchema({});
  for (const [name, table] of Object.entries(schema)) {
    const model = Prisma.dmmf.datamodel.models.find(
      (candidate) => candidate.dbName === name,
    );
    expect(model, `Missing Prisma model for ${name}`).toBeDefined();
    for (const field of Object.keys(table.fields)) {
      expect(
        model!.fields.some((candidate) => candidate.name === field),
        `Missing authentication field ${name}.${field}`,
      ).toBe(true);
    }
  }
});
