// deno-lint-ignore-file no-explicit-any

import { expect, test } from "vite-plus/test";
import { createRestore, defaultTypes, type ICustomType, restore } from "../mod.ts";

test("restore primitive", () => {
  expect(restore({ json: "foo" })).toBe("foo");
  expect(restore({ json: 42 })).toBe(42);
  expect(restore({ json: null })).toBe(null);
});

test("restore object and array", () => {
  expect(restore({ json: [1, 2, 3] })).toEqual([1, 2, 3]);
  expect(restore({ json: { a: true, b: false } })).toEqual({ a: true, b: false });
});

test("restore returns a new object", () => {
  const obj = { a: true, b: false };
  const restored = restore({ json: obj });
  expect(restored).toEqual({ a: true, b: false });
  expect(restored).not.toBe(obj);
});

test("restore undefined", () => {
  expect(restore({ json: null, meta: { values: ["undefined"], v: 1 } })).toBe(undefined);
});

test("restore undefined in array", () => {
  expect(
    restore({
      json: [null],
      meta: { values: { "0": ["undefined"] }, v: 1 },
    }),
  ).toEqual([undefined]);
});

test("restore array that looks like a type annotation", () => {
  expect(restore({ json: ["date", "2021-07-20T00:00:00.000Z"] })).toEqual([
    "date",
    "2021-07-20T00:00:00.000Z",
  ]);
});

test("restore special numbers", () => {
  expect(restore({ json: "NaN", meta: { values: ["number"], v: 1 } })).toBe(NaN);
  expect(restore({ json: "Infinity", meta: { values: ["number"], v: 1 } })).toBe(Infinity);
  expect(restore({ json: "-Infinity", meta: { values: ["number"], v: 1 } })).toBe(-Infinity);
});

test("restore Date", () => {
  expect(
    restore({
      json: "2021-07-20T00:00:00.000Z",
      meta: { values: ["date"], v: 1 },
    }),
  ).toEqual(new Date(Date.UTC(2021, 6, 20)));
});

test("restore object containing json and meta properties", () => {
  const data = {
    json: { at: new Date(Date.UTC(2021, 6, 20)) },
    meta: { values: ["date"], v: 1 },
  };
  const serialized = {
    json: {
      json: { at: "2021-07-20T00:00:00.000Z" },
      meta: { values: ["date"], v: 1 },
    },
    meta: {
      values: { "json.at": ["date"] },
      v: 1,
    },
  };
  expect(restore(JSON.parse(JSON.stringify(serialized)))).toEqual(data);
});

test("restore rejects the old tuple payloads", () => {
  expect(() => restore(["date", "2021-07-20T00:00:00.000Z"])).toThrow();
  expect(() => restore({ json: ["date", "2021-07-20T00:00:00.000Z"] })).not.toThrow();
});

test("restore rejects malformed results", () => {
  expect(() => restore(42)).toThrow();
  expect(() => restore({})).toThrow();
  expect(() => restore({ json: 42, meta: "nope" })).toThrow();
  expect(() => restore({ json: 42, meta: { v: 2 } })).toThrow();
  expect(() =>
    restore({
      json: "unknown",
      meta: { values: ["unknown"], v: 1 },
    }),
  ).toThrow();
});

test("fail if multiple types have the same name", () => {
  expect(() => createRestore([...defaultTypes, ...defaultTypes])).toThrow();
});

const mapType: ICustomType<Map<any, any>, Array<[any, any]>> = {
  name: "map",
  check: (val) => val instanceof Map,
  sanitize: (val) => Array.from(val.entries()),
  restore: (entries) => new Map(entries),
};

const customRestore = createRestore([...defaultTypes, mapType]);

test("custom type is used", () => {
  expect(customRestore({ json: [], meta: { values: ["map"], v: 1 } })).toEqual(new Map());
  expect(
    customRestore({
      json: [["foo", 42]],
      meta: { values: ["map"], v: 1 },
    }),
  ).toEqual(new Map([["foo", 42]]));
});
