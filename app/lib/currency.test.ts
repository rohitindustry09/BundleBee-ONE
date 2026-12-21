import { describe, expect, test } from "vitest";
import { approxLocal, currencyOf, currencySymbol, formatMoney, localCents, usdCents, validCurrency } from "./currency";

describe("currencyOf", () => {
  test("is the order's currency in capitals, and dollars when the order names none", () => {
    expect(currencyOf({ currency: "inr" })).toBe("INR");
    expect(currencyOf({ currency: " eur " })).toBe("EUR");
    expect(currencyOf({})).toBe("USD");
    expect(currencyOf({ currency: "" })).toBe("USD");
  });
});

describe("usdCents", () => {
  test("turns hundredths of the store's currency into US cents at the rate", () => {
    // 1,000 rupees at 0.0108 dollars a rupee is $10.80.
    expect(usdCents(100_000, 0.0108)).toBe(1_080);
  });

  test("leaves a dollar amount as it is", () => {
    expect(usdCents(12_345, 1)).toBe(12_345);
  });

  test("works for a currency with no minor unit, since amounts are whole units times 100", () => {
    // 15,000 yen at 0.0064 is $96.
    expect(usdCents(1_500_000, 0.0064)).toBe(9_600);
  });

  test("never returns a fraction of a cent, and ignores a rate that cannot be used", () => {
    expect(Number.isInteger(usdCents(333, 0.0108))).toBe(true);
    expect(usdCents(5_000, 0)).toBe(0);
    expect(usdCents(5_000, Number.NaN)).toBe(0);
    expect(usdCents(5_000, -1)).toBe(0);
  });
});

describe("localCents", () => {
  test("is the other way round: US cents to hundredths of the store's currency", () => {
    expect(localCents(4_900, 0.0108)).toBe(453_704);
  });

  test("is nothing when the rate is missing", () => {
    expect(localCents(4_900, 0)).toBe(0);
  });
});

describe("formatMoney", () => {
  test("writes an amount with the store's own symbol and grouping", () => {
    // 4,53,704 rupees: Indian grouping puts the first comma after three digits and the rest after two.
    expect(formatMoney(45_370_400, "INR")).toContain("4,53,704");
    expect(formatMoney(45_370_400, "INR")).toContain("₹");
    expect(formatMoney(45_370_400, "EUR")).toContain("453,704");
    expect(formatMoney(4_900, "USD")).toBe("$49.00");
  });

  test("shows no decimals for a currency that has none", () => {
    expect(formatMoney(1_500_000, "JPY")).toBe("¥15,000");
  });

  test("falls back to the code when the currency is not one the browser knows", () => {
    expect(formatMoney(12_345, "ZZZ")).toContain("ZZZ");
    expect(formatMoney(12_345, "ZZZ")).toContain("123.45");
  });
});

describe("approxLocal", () => {
  test("gives the store's amount for a dollar figure, with its paise", () => {
    const text = approxLocal(4_900, "INR", 0.0108);
    expect(text).toMatch(/^about /);
    expect(text).toContain("₹4,537.04");
    expect(approxLocal(500, "INR", 0.0108)).toBe("about ₹462.96");
  });

  test("keeps only the decimals the currency has: none for yen", () => {
    expect(approxLocal(4_900, "JPY", 0.0061919)).toBe("about ¥7,914");
  });

  test("says nothing for a dollar store, or when no rate is known, so nothing is guessed", () => {
    expect(approxLocal(4_900, "USD", 1)).toBe("");
    expect(approxLocal(4_900, "INR", null)).toBe("");
  });

  test("keeps the cents on a very small amount too", () => {
    expect(approxLocal(5, "EUR", 1.1)).toContain("0.05");
  });
});

describe("currencySymbol", () => {
  test("is the short sign the store's country uses", () => {
    expect(currencySymbol("USD")).toBe("$");
    expect(currencySymbol("INR")).toBe("₹");
    expect(currencySymbol("EUR")).toBe("€");
    expect(currencySymbol("JPY")).toBe("¥");
  });

  test("is the code itself when the browser knows no sign for it", () => {
    expect(currencySymbol("ZZZ")).toBe("ZZZ");
  });
});

describe("validCurrency", () => {
  test("keeps a three-letter code, in capitals", () => {
    expect(validCurrency("INR")).toBe("INR");
    expect(validCurrency(" eur ")).toBe("EUR");
  });

  test("is dollars when Shopify gave nothing or something that is not a code", () => {
    expect(validCurrency(null)).toBe("USD");
    expect(validCurrency("")).toBe("USD");
    expect(validCurrency("RUPEES")).toBe("USD");
    expect(validCurrency("U$D")).toBe("USD");
  });
});
