import { expect, it } from "vitest";
import { getVargaDeity } from "./varga-deities";
import { SUPPORTED_VARGAS } from "./vargas";

it("returns sourced deities for all sixteen vargas in both sign parities", () => {
  for (const division of SUPPORTED_VARGAS) {
    for (const longitude of [0, 29.999, 30, 59.999]) {
      const result = getVargaDeity(longitude, division);
      expect(result.deity).toBeTruthy();
      expect(result.source).toBeTruthy();
    }
  }
});

it("uses the same unequal D30 portion for both deity conventions", () => {
  expect(getVargaDeity(10, 30)).toMatchObject({ part: 3, deity: "Jupiter", lordSign: "Sagittarius", lord: "jupiter" });
  expect(getVargaDeity(35, 30, { rule: "bphs" })).toMatchObject({ part: 2, deity: "Kubera", lord: "mercury" });
  expect(getVargaDeity(35, 30, { d30: "equal" })).toMatchObject({ deity: null, confidence: "verify" });
});

it("reverses the D60 names and their classifications together", () => {
  expect(getVargaDeity(0, 60)).toMatchObject({ part: 1, deity: "Ghora", nature: "malefic" });
  expect(getVargaDeity(30, 60)).toMatchObject({ part: 1, deity: "Chandrarekha", nature: "benefic" });
});

it("uses each D20 list forward, including its distinct sixth odd-sign deity", () => {
  expect(getVargaDeity(7.5, 20)).toMatchObject({ part: 6, deity: "Vimala", confidence: "confirmed" });
  expect(getVargaDeity(30, 20)).toMatchObject({ part: 1, deity: "Daya", confidence: "confirmed" });
});
