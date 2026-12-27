// deno-lint-ignore-file no-explicit-any

import { Temporal } from "@js-temporal/polyfill";
import { expect, test } from "vite-plus/test";
import { createSanitize, defaultTypes, restore, sanitize } from "../mod.ts";

test("BigInt values use the bigint default type", () => {
  const value = -123456789123456789123456789n;
  const sanitized = sanitize(value);
  expect(sanitized).toEqual({
    json: "-123456789123456789123456789",
    meta: { values: ["bigint"], v: 1 },
  });

  const restored = restore(JSON.parse(JSON.stringify(sanitized)));
  expect(restored).toBe(value);
});

test("URL values use the url default type", () => {
  const url = new URL("https://example.com/path?query=1#hash");
  const sanitized = sanitize(url);
  expect(sanitized).toEqual({
    json: "https://example.com/path?query=1#hash",
    meta: { values: ["url"], v: 1 },
  });

  const restored = restore(JSON.parse(JSON.stringify(sanitized))) as URL;
  expect(restored).toBeInstanceOf(URL);
  expect(restored.href).toBe(url.href);
});

test("RegExp values use the regexp default type", () => {
  const regexp = /a\/b\s+c/gi;
  const sanitized = sanitize(regexp);
  expect(sanitized).toEqual({
    json: "/a\\/b\\s+c/gi",
    meta: { values: ["regexp"], v: 1 },
  });

  const restored = restore(JSON.parse(JSON.stringify(sanitized))) as RegExp;
  expect(restored).toBeInstanceOf(RegExp);
  expect(restored.source).toBe(regexp.source);
  expect(restored.flags).toBe(regexp.flags);
});

test("invalid serialized RegExp values are rejected", () => {
  expect(() =>
    restore({
      json: "not a regexp",
      meta: { values: ["regexp"], v: 1 },
    }),
  ).toThrowError("Invalid serialized RegExp: not a regexp");
});

test("Temporal values round-trip through the temporal default type", () => {
  const values = [
    ["Instant", Temporal.Instant.from("2020-01-01T00:00:00Z")],
    ["ZonedDateTime", Temporal.ZonedDateTime.from("2020-01-01T00:00:00+00:00[UTC]")],
    ["PlainDateTime", Temporal.PlainDateTime.from("2020-01-01T12:34:56.789")],
    ["PlainDate", Temporal.PlainDate.from("2020-01-01")],
    ["PlainTime", Temporal.PlainTime.from("12:34:56.789")],
    ["PlainYearMonth", Temporal.PlainYearMonth.from("2020-01")],
    ["PlainMonthDay", Temporal.PlainMonthDay.from("01-01")],
    ["Duration", Temporal.Duration.from("P1Y2M3DT4H5M6.789S")],
  ] as const;

  const originalTemporal = (globalThis as any).Temporal;
  (globalThis as any).Temporal = Temporal;
  try {
    for (const [kind, value] of values) {
      const sanitized = sanitize(value);
      expect(sanitized).toEqual({
        json: { kind, value: value.toString() },
        meta: { values: ["temporal"], v: 1 },
      });

      const restored = restore(JSON.parse(JSON.stringify(sanitized))) as any;
      expect(restored).toBeInstanceOf((Temporal as any)[kind]);
      expect(restored.toString()).toBe(value.toString());
    }
  } finally {
    if (originalTemporal === undefined) {
      delete (globalThis as any).Temporal;
    } else {
      (globalThis as any).Temporal = originalTemporal;
    }
  }
});

test("restoring Temporal values without a global Temporal throws a clear error", () => {
  const originalTemporal = (globalThis as any).Temporal;
  delete (globalThis as any).Temporal;
  try {
    const sanitized = sanitize(Temporal.Instant.from("2020-01-01T00:00:00Z"));
    expect(() => restore(sanitized)).toThrowError(
      "Cannot restore Temporal.Instant: global Temporal is not available",
    );
  } finally {
    if (originalTemporal !== undefined) {
      (globalThis as any).Temporal = originalTemporal;
    }
  }
});

test("invalid serialized Temporal values are rejected", () => {
  expect(() =>
    restore({
      json: { kind: "NotATemporalType", value: "2020-01-01" },
      meta: { values: ["temporal"], v: 1 },
    }),
  ).toThrowError("Invalid serialized Temporal value");
});

test("the new default types are accepted by strict sanitization", () => {
  const strictSanitize = createSanitize(defaultTypes, { invalidValue: "throw" });
  expect(() =>
    strictSanitize({
      url: new URL("https://example.com"),
      regexp: /abc/,
      temporal: Temporal.PlainDate.from("2020-01-01"),
    }),
  ).not.toThrow();
});
