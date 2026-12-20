import { describe, expect, it } from "vitest";
import { formatBps, formatMoney, nairaToKobo, parseMoneyInput } from "@/lib/format";

describe("formatMoney", () => {
  it("formats whole naira from kobo", () => {
    expect(formatMoney(nairaToKobo(3_500_000))).toBe("₦3,500,000");
    expect(formatMoney(nairaToKobo(100_000))).toBe("₦100,000");
    expect(formatMoney(0)).toBe("₦0");
  });

  it("shows kobo only when present, unless asked", () => {
    expect(formatMoney(457_500)).toBe("₦4,575");
    expect(formatMoney(457_550)).toBe("₦4,575.50");
    expect(formatMoney(5)).toBe("₦0.05");
    expect(formatMoney(nairaToKobo(10), { decimals: "always" })).toBe("₦10.00");
    expect(formatMoney(457_550, { decimals: "never" })).toBe("₦4,575");
  });

  it("signs and other currencies", () => {
    expect(formatMoney(-150, { decimals: "always" })).toBe("−₦1.50");
    expect(formatMoney(100, { signed: true })).toBe("+₦1");
    expect(formatMoney(123_456, { currency: "GHS" })).toBe("GH₵1,234.56");
    expect(formatMoney(100_000, { currency: "USD" })).toBe("$1,000");
  });

  it("refuses non-integer input instead of rounding it", () => {
    expect(() => formatMoney(10.5)).toThrow(TypeError);
  });
});

describe("parseMoneyInput", () => {
  it("parses typed amounts to kobo without floating point", () => {
    expect(parseMoneyInput("12,500")).toBe(1_250_000);
    expect(parseMoneyInput("₦12,500.5")).toBe(1_250_050);
    expect(parseMoneyInput("0.29")).toBe(29);
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseMoneyInput("1.234")).toBeNull();
  });
});

describe("formatBps", () => {
  it("renders basis points", () => {
    expect(formatBps(150)).toBe("1.50%");
    expect(formatBps(0)).toBe("0.00%");
    expect(formatBps(8500)).toBe("85.00%");
  });
});
