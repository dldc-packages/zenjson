// deno-lint-ignore-file no-explicit-any

import { expect, test } from "vite-plus/test";
import { createSanitize, defaultTypes, type ICustomType, sanitize } from "../mod.ts";

test("sanitize primitive", () => {
  expect(sanitize("foo")).toEqual({ json: "foo" });
  expect(sanitize(42)).toEqual({ json: 42 });
  expect(sanitize(null)).toEqual({ json: null });
});

test("sanitize object and array", () => {
  expect(sanitize([1, 2, 3])).toEqual({ json: [1, 2, 3] });
  expect(sanitize({ a: true, b: false })).toEqual({ json: { a: true, b: false } });
});

test("sanitize return a new object", () => {
  const obj = { a: true, b: false };
  const sanitized = sanitize(obj);
  expect(sanitized).toEqual({ json: { a: true, b: false } });
  expect(sanitized.json).not.toBe(obj);
});

test("sanitize undefined", () => {
  expect(sanitize(undefined)).toEqual({
    json: null,
    meta: { values: ["undefined"], v: 1 },
  });
});

test("sanitize undefined in array", () => {
  expect(sanitize([undefined])).toEqual({
    json: [null],
    meta: { values: { "0": ["undefined"] }, v: 1 },
  });
});

test("sanitize array that looks like a type annotation", () => {
  expect(sanitize(["undefined", null])).toEqual({ json: ["undefined", null] });
});

test("sanitize special numbers", () => {
  expect(sanitize(NaN)).toEqual({ json: "NaN", meta: { values: ["number"], v: 1 } });
  expect(sanitize(Infinity)).toEqual({
    json: "Infinity",
    meta: { values: ["number"], v: 1 },
  });
  expect(sanitize(-Infinity)).toEqual({
    json: "-Infinity",
    meta: { values: ["number"], v: 1 },
  });
});

test("sanitize Date", () => {
  expect(sanitize(new Date(Date.UTC(2021, 6, 20)))).toEqual({
    json: "2021-07-20T00:00:00.000Z",
    meta: { values: ["date"], v: 1 },
  });
});

test("fail if multiple types have the same name", () => {
  expect(() => createSanitize([...defaultTypes, ...defaultTypes])).toThrow();
});

const mapType: ICustomType<Map<any, any>, Array<[any, any]>> = {
  name: "map",
  check: (val) => val instanceof Map,
  sanitize: (val) => Array.from(val.entries()),
  restore: (entries) => new Map(entries),
};

const sanitizeCustom = createSanitize([...defaultTypes, mapType]);

test("custom type is used", () => {
  expect(sanitizeCustom(new Map())).toEqual({
    json: [],
    meta: { values: ["map"], v: 1 },
  });
  expect(sanitizeCustom(new Map([["foo", 42]]))).toEqual({
    json: [["foo", 42]],
    meta: { values: ["map"], v: 1 },
  });
});

test("custom type payload children are sanitized automatically", () => {
  const at = new Date(Date.UTC(2021, 6, 20));
  expect(sanitizeCustom(new Map([["at", at]]))).toEqual({
    json: [["at", "2021-07-20T00:00:00.000Z"]],
    meta: {
      values: ["map", { "0.1": ["date"] }],
      v: 1,
    },
  });
});
