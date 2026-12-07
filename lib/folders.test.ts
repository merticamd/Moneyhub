import { describe, expect, it } from "vitest";

import { childFolders, deepCount, folderPath, validMoveTargets } from "./folders";

const folders = [
  { id: "auto", parent_id: null, name: "Auto" },
  { id: "ond", parent_id: "auto", name: "Onderhoud" },
  { id: "banden", parent_id: "ond", name: "Banden" },
  { id: "wonen", parent_id: null, name: "Wonen" },
];

describe("mappenboom", () => {
  it("folderPath", () => {
    expect(folderPath(folders, "banden").map((f) => f.name)).toEqual(["Auto", "Onderhoud", "Banden"]);
    expect(folderPath(folders, null)).toEqual([]);
    expect(folderPath(folders, "bestaat-niet")).toEqual([]);
  });

  it("childFolders", () => {
    expect(childFolders(folders, null).map((f) => f.id)).toEqual(["auto", "wonen"]);
    expect(childFolders(folders, "auto").map((f) => f.id)).toEqual(["ond"]);
  });

  it("deepCount telt submappen mee", () => {
    const counts = new Map([
      ["auto", 2],
      ["ond", 1],
      ["banden", 3],
    ]);
    expect(deepCount(folders, counts, "auto")).toBe(6);
    expect(deepCount(folders, counts, "wonen")).toBe(0);
  });

  it("validMoveTargets sluit de map en haar submappen uit", () => {
    expect(validMoveTargets(folders, "auto").map((f) => f.id)).toEqual(["wonen"]);
    expect(validMoveTargets(folders, "banden").map((f) => f.id)).toEqual(["auto", "ond", "wonen"]);
  });

  it("folderPath stopt bij een (onmogelijke) lus", () => {
    const loop = [
      { id: "a", parent_id: "b", name: "A" },
      { id: "b", parent_id: "a", name: "B" },
    ];
    expect(folderPath(loop, "a").length).toBe(2);
  });
});
