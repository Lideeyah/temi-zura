import { describe, expect, it } from "vitest";
import { JURISDICTIONS, NOT_PILOTED_BADGE, validateNationalNumber } from "@/lib/regions";

describe("regions", () => {
  it("configures exactly the four jurisdictions, with only Nigeria piloted", () => {
    expect(JURISDICTIONS.map((j) => [j.code, j.dialCode, j.nationalLength, j.currency, j.status])).toEqual([
      ["NG", "+234", 10, "NGN", "pilot"],
      ["GH", "+233", 9, "GHS", "configured"],
      ["KE", "+254", 9, "KES", "configured"],
      ["GLOBAL", "+1", 10, "USD", "configured"],
    ]);
    expect(NOT_PILOTED_BADGE).toBe("configured, not yet piloted");
  });

  it.each([
    ["NG", 10],
    ["GH", 9],
    ["KE", 9],
    ["GLOBAL", 10],
  ] as const)("%s accepts exactly %i digits and nothing either side", (code, length) => {
    const digits = "7".repeat(length);
    expect(validateNationalNumber(code, digits).ok).toBe(true);
    expect(validateNationalNumber(code, digits.slice(1)).ok).toBe(false);
    expect(validateNationalNumber(code, `${digits}7`).ok).toBe(false);
  });

  it("refuses an eleventh digit on a Nigerian number, by name and number", () => {
    const result = validateNationalNumber("NG", "80312345678");
    expect(result).toMatchObject({ ok: false, error: "NationalNumberLength(11, 10)" });
  });

  it("explains the trunk zero instead of silently stripping it", () => {
    const result = validateNationalNumber("NG", "08031234567");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.hint).toBe("Drop the leading 0 after +234.");
  });

  it("formats E.164 and ignores spaces and dashes only", () => {
    expect(validateNationalNumber("NG", "803 123-4567")).toEqual({ ok: true, national: "8031234567", e164: "+2348031234567" });
    expect(validateNationalNumber("KE", "712 345 67a").ok).toBe(false);
  });
});
