import { describe, expect, it } from "vitest";
import {
  getBodyNodeData,
  WESTERN_ELEMENTS,
  BODY_CORRESPONDENCES,
  BODY_CORRESPONDENCES_METHOD,
  BodyTypes,
  createTree,
  getCanonicalTree,
  getPlanetBodyCorrespondences,
  getSignBodyCorrespondences,
  id,
  listBodyCorrespondenceNodes,
  listBodyCorrespondenceRows,
  parseId,
  TreeOfLife,
  WesternAstrologyTypes,
} from "./index";
import type { BodyNodeType, BodyTargetType, NodeId, NodeType } from "./index";

const BODY_TYPES = Object.values(BodyTypes) as BodyNodeType[];
const PLANETS = Object.keys(BODY_CORRESPONDENCES.planets);
const SIGNS = Object.keys(BODY_CORRESPONDENCES.signs);

function expectText(text: { en: string; pt: string }) {
  expect(text.en.trim()).toBeTruthy();
  expect(text.pt.trim()).toBeTruthy();
}

describe("body correspondence tables", () => {
  it("gives every node a Sanskrit word and en and pt names", () => {
    for (const type of BODY_TYPES) {
      const nodes = listBodyCorrespondenceNodes(type, "pt-BR");
      expect(nodes.length).toBeGreaterThan(0);
      for (const node of nodes) {
        expect(node.id).toBe(id(type, node.key));
        expect(parseId(node.id)).toBe(node.key);
        expect(node.sanskrit).toMatch(/^[a-z]+$/);
        expectText(node.name);
        expect(node.label).toBe(node.name.pt);
      }
    }
  });

  it("states that the data is symbolic, with en and pt method text", () => {
    expectText(BODY_CORRESPONDENCES_METHOD.description);
    for (const note of BODY_CORRESPONDENCES_METHOD.notes) {
      expect(note.id).toBeTruthy();
      expectText(note);
    }
  });

  it("points every row at a node that exists, with a reference", () => {
    const rows = listBodyCorrespondenceRows();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const [type, key] = row.target.split(":") as [BodyTargetType, string];
      expect(getBodyNodeData(type, key), row.target).toBeDefined();
      expect(row.reference.trim()).toBeTruthy();
    }
  });

  it("gives every tattva a Sanskrit word and en and pt names, keyed by a tree element", () => {
    const elements = Object.values(WESTERN_ELEMENTS) as string[];
    for (const [key, data] of Object.entries(BODY_CORRESPONDENCES.tattvas)) {
      expect(elements).toContain(key);
      expect(data.sanskrit).toMatch(/^[a-z]+$/);
      expectText(data.name);
    }
  });

  it("is frozen", () => {
    expect(Object.isFrozen(BODY_CORRESPONDENCES.nodes.dhatu)).toBe(true);
    expect(Object.isFrozen(BODY_CORRESPONDENCES.planets)).toBe(true);
  });
});

describe("getPlanetBodyCorrespondences / getSignBodyCorrespondences", () => {
  it("returns a row for every planet in the table, by name or tree id", () => {
    for (const planet of PLANETS) {
      const byName = getPlanetBodyCorrespondences(planet);
      expect(byName?.planet).toBe(planet);
      expect(getPlanetBodyCorrespondences(planet.toLowerCase())).toEqual(byName);
      expect(getPlanetBodyCorrespondences(id(WesternAstrologyTypes.PLANET, planet))).toEqual(byName);
      expect(byName!.doshas.length).toBeGreaterThan(0);
      expect(byName!.grains.length).toBeGreaterThan(0);
    }
  });

  it("gives the seven grahas a dhatu and a taste, and the lunar nodes neither", () => {
    for (const planet of ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]) {
      const row = getPlanetBodyCorrespondences(planet)!;
      expect(row.dhatus).toHaveLength(1);
      expect(row.tastes).toHaveLength(1);
      expect(row.grains).toHaveLength(1);
      expect(row.tattvas).toHaveLength(1);
      expect(row.tattvas[0].id).toBe(id(WesternAstrologyTypes.WESTERN_ELEMENT, row.tattvas[0].key));
    }
    for (const node of ["Rahu", "Ketu"]) {
      const row = getPlanetBodyCorrespondences(node)!;
      expect(row.dhatus).toHaveLength(0);
      expect(row.tastes).toHaveLength(0);
      expect(row.tattvas).toHaveLength(0);
    }
  });

  it("gives each lookup item the reference of its graph row", () => {
    const rows = listBodyCorrespondenceRows();
    for (const planet of PLANETS) {
      const lookup = getPlanetBodyCorrespondences(planet)!;
      for (const item of [...lookup.dhatus, ...lookup.doshas, ...lookup.tastes, ...lookup.grains, ...lookup.tattvas]) {
        const row = rows.find((r) => r.from.name === planet && r.target === item.id);
        expect(row?.reference, `${planet} -> ${item.id}`).toBe(item.reference);
      }
    }
  });

  it("returns a limb and doshas for every sign, by name or tree id", () => {
    expect(SIGNS).toHaveLength(12);
    for (const sign of SIGNS) {
      const row = getSignBodyCorrespondences(sign)!;
      expect(row.sign).toBe(sign);
      expect(row.bodyParts).toHaveLength(1);
      expect(row.doshas.length).toBeGreaterThan(0);
      expect(getSignBodyCorrespondences(id(WesternAstrologyTypes.WESTERN_ZODIAC_SIGN, sign))).toEqual(row);
    }
    const limbs = SIGNS.map((sign) => getSignBodyCorrespondences(sign)!.bodyParts[0].key);
    expect(new Set(limbs).size).toBe(12);
  });

  it("labels items in the requested language and keeps ids stable", () => {
    const en = getPlanetBodyCorrespondences("Sun")!;
    const pt = getPlanetBodyCorrespondences("Sun", "pt-BR")!;
    expect(pt.dhatus.map((item) => item.id)).toEqual(en.dhatus.map((item) => item.id));
    expect(en.dhatus[0].label).toBe(en.dhatus[0].name.en);
    expect(pt.dhatus[0].label).toBe(pt.dhatus[0].name.pt);
    expect(en.dhatus[0].reference).toBe(BODY_CORRESPONDENCES_METHOD.references.planet.dhatu);
  });

  it("returns undefined for planets and signs outside the tables", () => {
    expect(getPlanetBodyCorrespondences("Uranus")).toBeUndefined();
    expect(getPlanetBodyCorrespondences("Earth")).toBeUndefined();
    expect(getSignBodyCorrespondences("Ophiuchus")).toBeUndefined();
  });
});

describe("body part of the tree", () => {
  it("loads every body node and unloads them", () => {
    const tree = new TreeOfLife();
    tree.loadSystem("kaabalah");
    tree.loadPart("body");
    const count = BODY_TYPES.reduce(
      (sum, type) => sum + Object.keys(BODY_CORRESPONDENCES.nodes[type]).length,
      0
    );
    const bodyNodes = tree.getNodes().filter((node) => (BODY_TYPES as string[]).includes(node.type));
    expect(bodyNodes).toHaveLength(count);
    for (const node of bodyNodes) {
      expect(node.data).toBeDefined();
    }
    expect(tree.availableBridges.map((bridge) => bridge.id)).toContain("kaabalah-body-westernAstrology");

    tree.unloadSystem();
    expect(tree.getNodes().filter((node) => (BODY_TYPES as string[]).includes(node.type))).toHaveLength(0);
  });

  it("links planets and signs to body nodes only when both parts are loaded, in either order", () => {
    const orders = [
      ["body", "westernAstrology"],
      ["westernAstrology", "body"],
    ] as const;
    for (const parts of orders) {
      const tree = createTree({ system: "kaabalah", parts: [...parts] });
      expect(tree.bridgedParts).toContain("kaabalah-body-westernAstrology");
      for (const row of listBodyCorrespondenceRows()) {
        const from: NodeId<NodeType> =
          row.from.kind === "planet"
            ? id(WesternAstrologyTypes.PLANET, row.from.name)
            : id(WesternAstrologyTypes.WESTERN_ZODIAC_SIGN, row.from.name);
        const edge = tree.getEdge(from, row.target);
        if (!tree.getNode(from)) {
          expect(edge).toBeUndefined();
          continue;
        }
        expect(edge, `${from} -> ${row.target}`).toBeDefined();
        expect(edge!.metadata?.kind).toBe(`body:${row.relation}`);
        expect(edge!.metadata?.attributes?.reference).toBe(row.reference);
        expect(edge!.sources).toContainEqual(
          expect.objectContaining({ kind: "bridge", bridgeId: "kaabalah-body-westernAstrology" })
        );
      }
    }

    const alone = createTree({ system: "kaabalah", parts: ["body"] });
    expect(alone.getEdges()).toHaveLength(
      createTree({ system: "kaabalah", parts: [] }).getEdges().length
    );
  });

  it("keeps Rahu and Ketu off the graph and links no sphere or path", () => {
    const tree = createTree({ system: "kaabalah", parts: ["westernAstrology", "body"] });
    expect(tree.getNode(id(WesternAstrologyTypes.PLANET, "Rahu"))).toBeUndefined();
    expect(tree.getNode(id(WesternAstrologyTypes.PLANET, "Ketu"))).toBeUndefined();
    for (const type of BODY_TYPES) {
      for (const key of Object.keys(BODY_CORRESPONDENCES.nodes[type])) {
        const neighbours = tree.related(id(type, key)).map((node) => node.type);
        expect(neighbours.every((t) => t === WesternAstrologyTypes.PLANET || t === WesternAstrologyTypes.WESTERN_ZODIAC_SIGN)).toBe(true);
      }
    }
  });

  it("links each graha to the tree's own element node for its tattva", () => {
    const tree = createTree({ system: "kaabalah", parts: ["westernAstrology", "body"] });
    const tattvaRows = listBodyCorrespondenceRows().filter((row) => row.relation === "tattva");
    expect(tattvaRows.length).toBeGreaterThan(0);
    for (const row of tattvaRows) {
      expect(tree.getNode(row.target), row.target).toBeDefined();
      const from = id(WesternAstrologyTypes.PLANET, row.from.name);
      const edge = tree.getEdge(from, row.target);
      expect(edge, `${from} -> ${row.target}`).toBeDefined();
      expect(edge!.metadata?.kind).toBe("body:tattva");
      expect(edge!.sources).toContainEqual(
        expect.objectContaining({ kind: "bridge", bridgeId: "kaabalah-body-westernAstrology" })
      );
    }
    for (const planet of PLANETS) {
      const lookup = getPlanetBodyCorrespondences(planet)!;
      if (!tree.getNode(id(WesternAstrologyTypes.PLANET, planet))) continue;
      const linked = tree
        .related(id(WesternAstrologyTypes.PLANET, planet), WesternAstrologyTypes.WESTERN_ELEMENT)
        .map((node) => node.id)
        .filter((nodeId) => tree.getEdge(id(WesternAstrologyTypes.PLANET, planet), nodeId)?.metadata?.kind === "body:tattva");
      expect(linked).toEqual(lookup.tattvas.map((item) => item.id));
    }

    const withoutBody = createTree({ system: "kaabalah", parts: ["westernAstrology"] });
    for (const row of tattvaRows) {
      expect(withoutBody.getEdge(id(WesternAstrologyTypes.PLANET, row.from.name), row.target)).toBeUndefined();
    }
  });

  it("answers graph queries from the canonical workspace", () => {
    const workspace = getCanonicalTree({ system: "kaabalah", parts: ["westernAstrology", "body"] });
    const sun = id(WesternAstrologyTypes.PLANET, "Sun");
    const fromGraph = workspace
      .getCorrespondences(sun, { type: BodyTypes.DHATU })
      .map((match) => match.node.id);
    expect(fromGraph).toEqual(getPlanetBodyCorrespondences("Sun")!.dhatus.map((item) => item.id));
  });
});
