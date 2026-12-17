import { expect, it } from "vitest";
import { directoryCatalog } from "~/config/directories";
import {
  availableLists,
  directoryList,
  listDirectories,
  MIN_LIST_SIZE,
} from "~/config/directory-lists";

const list = (slug: string) =>
  listDirectories(directoryList(slug)!, directoryCatalog);

it("ranks every list by Domain Rating", () => {
  for (const { slug } of availableLists(directoryCatalog)) {
    const scores = list(slug).map((row) => row.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  }
});

it("filters free and dofollow directories", () => {
  expect(list("free").length).toBeGreaterThan(0);
  expect(list("free").every((row) => row.pricing?.startsWith("Free"))).toBe(
    true,
  );
  expect(list("dofollow").every((row) => row.linkType === "Dofollow")).toBe(
    true,
  );
  expect(list("top")).toHaveLength(
    directoryCatalog.filter((row) => row.kind === "directory").length,
  );
});

it("only offers lists with enough directories", () => {
  const lists = availableLists(directoryCatalog);
  expect(lists.map((l) => l.slug)).toContain("launch-platforms");
  for (const { slug } of lists)
    expect(list(slug).length).toBeGreaterThanOrEqual(MIN_LIST_SIZE);
  expect(directoryList("nope")).toBeNull();
});
