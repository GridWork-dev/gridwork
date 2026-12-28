// The archived copy pins the exact bytes of its local configuration.
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "..");

const VENDORED = [
  "tools/oxlint-config/base.oxlintrc.json",
  "tools/oxlint-config/react.oxlintrc.json",
  "tools/oxlint-config/plugin.js",
  ".oxfmtrc.json",
  "site/tools/design-tokens/contract.ts",
  "site/tools/design-tokens/index.ts",
] as const;

const RECORDED: Readonly<Record<string, string>> = {
  "tools/oxlint-config/base.oxlintrc.json":
    "3ddab0c9ddfb1144553edd2edf8fa3451e6d1702c35e66dc2b344c7c10caed48",
  "tools/oxlint-config/react.oxlintrc.json":
    "bc5b6c36e6339a21fec7cb5545b49956eba51c17e7c17af410f96063cb2ba92b",
  "tools/oxlint-config/plugin.js":
    "a1edfc795ce74b2ff3fffb95a2dcdb79eeb5ee08157b3c997d88e5b85b7baaff",
  ".oxfmtrc.json": "eb65d3de5e8a93ac12de03f7c52162a8d98357c39bba6fccc1a14d1bd92fbf6f",
  "site/tools/design-tokens/contract.ts":
    "67e8ea45950b10d28dc129aa6ab3ac3e0fd2544624688e758bf0be0f3f34a543",
  "site/tools/design-tokens/index.ts":
    "be06cab29810e3a29c3c8aebb091450d4ad47a43745a036ca716fdd5ddd841ba",
};

/** SHA-256 of the file's raw bytes. Byte-for-byte, not parsed-and-compared: a reordered
 *  key or a reworded comment is still drift from a shared floor. */
function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

describe("vendored house configs match their recorded bytes (the vendor-by-copy rule)", () => {
  // Asserted against VENDORED rather than a literal, so a file added to one list and
  // forgotten in the other fails here instead of going unwatched by the half that runs in
  // CI. `expect(...).toHaveLength` on an empty VENDORED would pass a `for` loop silently.
  it("records a digest for every vendored file", () => {
    expect(Object.keys(RECORDED).sort()).toEqual([...VENDORED].sort());
    expect(VENDORED.length).toBeGreaterThan(0);
  });

  for (const local of VENDORED) {
    it(`${local} matches its recorded digest`, () => {
      const localPath = join(REPO_ROOT, local);
      expect(existsSync(localPath), `${local} missing from this repo`).toBe(true);
      expect(
        sha256(localPath),
        `${local} differs from the recorded archive copy`,
      ).toBe(RECORDED[local]);
    });
  }
});
