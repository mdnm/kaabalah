import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const docsPublic = resolve(repoRoot, "docs/public");

describe("astro wheel SVG generator", () => {
  it("generates the supported docs wheel SVGs without a transit wheel", () => {
    execFileSync("npm", ["run", "generate:wheel"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: "pipe",
    });

    const natal = ["wheel-default.svg", "wheel-neutral.svg", "wheel-glyph.svg", "wheel-monochrome.svg", "wheel-no-aspects.svg"];
    for (const file of [...natal, "wheel-synastry.svg"]) {
      const svg = readFileSync(resolve(docsPublic, file), "utf8");

      expect(svg).toContain(`<svg xmlns="http://www.w3.org/2000/svg"`);
      expect(svg).toContain(`id="astro-wheel-zodiac"`);
      expect(svg).toContain(`id="astro-wheel-planets"`);
      expect(svg).not.toContain("NaN");
      expect(svg).not.toContain("undefined");
      expect(svg).not.toContain(`data-point-group="transit"`);
      expect(svg).not.toContain(`class="astro-wheel-boundary-notch"`);
    }
    for (const file of natal) {
      // Natal wheels label their angles in the ring outside the zodiac.
      expect(readFileSync(resolve(docsPublic, file), "utf8")).toContain(`id="astro-wheel-glyph-layer"`);
    }

    const synastry = readFileSync(resolve(docsPublic, "wheel-synastry.svg"), "utf8");
    expect(synastry).toContain(`data-wheel-layout="synastry"`);
    expect(synastry).toContain(`data-chart="a"`);
    expect(synastry).toContain(`data-chart="b"`);

    expect(readFileSync(resolve(docsPublic, "wheel-default.svg"), "utf8"))
      .toContain(`astro-wheel-point-tick-inner`);
    expect(readFileSync(resolve(docsPublic, "wheel-glyph.svg"), "utf8"))
      .not.toContain(`class="astro-wheel-position-rail-label"`);
    expect(readFileSync(resolve(docsPublic, "wheel-no-aspects.svg"), "utf8"))
      .not.toContain(`id="astro-wheel-aspects"`);
    expect(existsSync(resolve(docsPublic, "wheel-transit.svg"))).toBe(false);
  });
});
