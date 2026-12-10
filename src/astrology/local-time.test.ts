import { describe, expect, it } from "vitest";
import { describeLocalTime } from "./swisseph";

describe("describeLocalTime", () => {
  it("reports the historical Brazil summer offset", async () => {
    expect(await describeLocalTime({ year: 1991, month: 12, day: 6, hour: 9, minute: 45 }, -22.74, -47.33)).toMatchObject({
      timeZone: "America/Sao_Paulo",
      utcOffsetMinutes: -120,
      standardOffsetMinutes: -180,
      isDst: true,
      wallTime: "valid",
    });
  });

  it("identifies a skipped clock hour and an explicit UTC time", async () => {
    expect((await describeLocalTime({ year: 1991, month: 10, day: 20, hour: 0, minute: 30 }, -22.74, -47.33)).wallTime).toBe("skipped");
    expect(await describeLocalTime({ year: 1991, month: 12, day: 6, hour: 9, minute: 45 }, -22.74, -47.33, { timeZone: "UTC" })).toMatchObject({
      timeZone: "UTC", isDst: false, wallTime: "valid", utcOffsetMinutes: 0,
    });
  });

  it("uses winter standard time where summer time lasts most of the year", async () => {
    expect(await describeLocalTime({ year: 2024, month: 1, day: 15, hour: 12 }, 41.9, 12.5)).toMatchObject({
      timeZone: "Europe/Rome", utcOffsetMinutes: 60, standardOffsetMinutes: 60, isDst: false,
    });
    expect(await describeLocalTime({ year: 2024, month: 10, day: 27, hour: 2, minute: 30 }, 41.9, 12.5)).toMatchObject({
      wallTime: "repeated", nearTransition: true,
    });
  });
});
