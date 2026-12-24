import { describe, expect, it } from "bun:test";
import { isPaid, owedForMember } from "../src/lib/owed";
import type { Member, ProcessedPeriod } from "../src/hooks/useSpotifyData";

const prices = [12, 13, 13, 13, 13, 15, 15, 15];
const periods = prices.map((price, index) => ({ price, index }) as ProcessedPeriod);

function member(data: Array<number | string>): Member {
  return { name: "test", data };
}

describe("spotifypay owed amount", () => {
  it("treats both number 1 and text '1' as paid", () => {
    expect(isPaid(1)).toBe(true);
    expect(isPaid("1")).toBe(true);
    expect(isPaid(0)).toBe(false);
    expect(isPaid("0")).toBe(false);
  });

  it("charges an older skipped semester even when a later one is paid", () => {
    const m = member([1, 1, 1, 1, 1, 1, 0, 1]);
    expect(owedForMember(m, periods, 7)).toBe(15); // email asks 15, not 0
    expect(owedForMember(m, periods, 6)).toBe(15);
  });

  it("counts every unpaid semester up to the target, including current only when asked", () => {
    const m = member([1, 0, 1, 1, 1, 1, 1, 0]);
    expect(owedForMember(m, periods, 7)).toBe(13 + 15);
    expect(owedForMember(m, periods, 6)).toBe(13);
  });

  it("excludes future periods beyond the target", () => {
    const m = member(["0", "0", "0", "0", "0", "0", "0", "0"]);
    expect(owedForMember(m, periods, 2)).toBe(12 + 13 + 13);
  });

  it("matches the email rule on every payment pattern", () => {
    for (let mask = 0; mask < 256; mask++) {
      const data = periods.map((_, i) => (mask >> i) & 1);
      let expected = 0;
      for (let i = 0; i < periods.length; i++) if (!data[i]) expected += periods[i].price;
      expect(owedForMember(member(data), periods, 7)).toBe(expected);
    }
  });
});
