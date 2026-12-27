// deno-lint-ignore-file no-explicit-any

import { expect, test } from "vite-plus/test";
import { createRestore, createSanitize, defaultTypes, type ICustomType } from "../mod.ts";

const strictSanitize = createSanitize(defaultTypes, { invalidValue: "throw" });
const strictRestore = createRestore(defaultTypes, { invalidValue: "throw" });

test("accepts JSON values and values handled by configured types", () => {
  const at = new Date(Date.UTC(2020, 1, 1));
  expect(() =>
    strictSanitize({
      string: "value",
      number: 42,
      boolean: true,
      null: null,
      array: [1, "two", false],
      object: { nested: [] },
      at,
      missing: undefined,
      special: NaN,
      count: 10n,
    }),
  ).not.toThrow();
});

test("rejects unhandled non-JSON values with their path", () => {
  expect(() => strictSanitize({ a: [{ b: new Map() }] })).toThrowError(
    "Expected a JSON-compatible value at $.a[0].b, received Map",
  );
  expect(() => strictSanitize({ "a.b": [Symbol("tag")] })).toThrowError(
    'Expected a JSON-compatible value at $["a.b"][0], received Symbol(tag)',
  );
  expect(() => strictSanitize({ fn: () => 1 })).toThrowError(/at \$\.fn, received function/);
});

test("rejects values whose default type has been removed", () => {
  const withoutDate = defaultTypes.filter((type) => type.name !== "date");
  const withoutUndefined = defaultTypes.filter((type) => type.name !== "undefined");
  const withoutNumber = defaultTypes.filter((type) => type.name !== "number");
  const withoutBigInt = defaultTypes.filter((type) => type.name !== "bigint");

  expect(() =>
    createSanitize(withoutDate, { invalidValue: "throw" })({ at: new Date() }),
  ).toThrowError("Expected a JSON-compatible value at $.at, received Date");
  expect(() =>
    createSanitize(withoutUndefined, { invalidValue: "throw" })({ missing: undefined }),
  ).toThrowError("Expected a JSON-compatible value at $.missing, received undefined");
  expect(() =>
    createSanitize(withoutNumber, { invalidValue: "throw" })({ value: NaN }),
  ).toThrowError("Expected a JSON-compatible value at $.value, received number NaN");
  expect(() =>
    createSanitize(withoutBigInt, { invalidValue: "throw" })({ count: 10n }),
  ).toThrowError("Expected a JSON-compatible value at $.count, received bigint 10");
});

test("rejects -0, class instances and sparse arrays", () => {
  class Custom {}
  const sparse: unknown[] = [1, 2, 3];
  Reflect.deleteProperty(sparse, 1);

  expect(() => strictSanitize({ value: -0 })).toThrowError(
    "Expected a JSON-compatible value at $.value, received number -0",
  );
  expect(() => strictSanitize({ value: new Custom() })).toThrowError(
    "Expected a JSON-compatible value at $.value, received Custom",
  );
  expect(() => strictSanitize({ items: sparse })).toThrowError(
    "Expected a JSON-compatible value at $.items[1], received undefined",
  );
});

test("allows custom types to handle non-JSON values", () => {
  class Box {
    constructor(readonly value: string) {}
  }
  const boxType: ICustomType<Box, string> = {
    name: "box",
    check: (value) => value instanceof Box,
    sanitize: (value) => value.value,
    restore: (value) => new Box(value),
  };
  const sanitize = createSanitize([...defaultTypes, boxType], {
    invalidValue: "throw",
  });
  expect(sanitize({ box: new Box("value") })).toEqual({
    json: { box: "value" },
    meta: { values: { box: ["box"] }, v: 1 },
  });
});

test("validates children inside custom type payloads", () => {
  const brokenType: ICustomType<string, unknown[]> = {
    name: "broken",
    check: (value) => value === "broken",
    sanitize: () => [new Map()],
    restore: () => "broken",
  };
  const sanitize = createSanitize([...defaultTypes, brokenType], {
    invalidValue: "throw",
  });
  expect(() => sanitize({ value: "broken" })).toThrowError(
    "Expected a JSON-compatible value at $.value[0], received Map",
  );
});

test("leaves permissive sanitization unchanged by default", () => {
  const withoutDate = defaultTypes.filter((type) => type.name !== "date");
  const permissive = createSanitize(withoutDate);
  const at = new Date();
  expect(permissive({ at })).toEqual({ json: { at } });
});

test("strict restore validates the input json tree", () => {
  expect(() => strictRestore({ json: { at: new Date() } })).toThrowError(
    "Expected a JSON-compatible value at $.at, received Date",
  );
  expect(() => strictRestore({ json: { items: [1, NaN] } })).toThrowError(
    "Expected a JSON-compatible value at $.items[1], received number NaN",
  );
  expect(() => strictRestore({ json: { missing: undefined } })).toThrowError(
    "Expected a JSON-compatible value at $.missing, received undefined",
  );
  expect(() => strictRestore({ json: { value: -0 } })).toThrowError(
    "Expected a JSON-compatible value at $.value, received number -0",
  );
  expect(() => strictRestore({ json: { value: 10n } })).toThrowError(
    "Expected a JSON-compatible value at $.value, received bigint 10",
  );
  const sparse: unknown[] = [];
  sparse.length = 1;
  expect(() => strictRestore({ json: sparse })).toThrowError(
    "Expected a JSON-compatible value at $[0], received undefined",
  );
  const cyclic: any = {};
  cyclic.self = cyclic;
  expect(() => strictRestore({ json: cyclic })).toThrowError(
    "Expected a JSON-compatible value at $.self, received Object",
  );
});

test("strict restore rejects non-JSON values even when annotated", () => {
  expect(() =>
    strictRestore({
      json: { at: new Date() },
      meta: { values: { at: ["date"] }, v: 1 },
    }),
  ).toThrowError("Expected a JSON-compatible value at $.at, received Date");
});

test("strict restore allows non-JSON values produced by custom types", () => {
  const mapType: ICustomType<Map<any, any>, Array<[any, any]>> = {
    name: "map",
    check: (value) => value instanceof Map,
    sanitize: (value) => Array.from(value.entries()),
    restore: (entries) => new Map(entries),
  };
  const restore = createRestore([...defaultTypes, mapType], {
    invalidValue: "throw",
  });
  const result = restore({
    json: [["at", "2020-02-01T00:00:00.000Z"]],
    meta: { values: ["map", { "0.1": ["date"] }], v: 1 },
  }) as Map<string, unknown>;

  expect(result).toBeInstanceOf(Map);
  expect(result.get("at")).toBeInstanceOf(Date);
});

test("strict restore accepts shared references that are not cyclic", () => {
  const shared = { at: "2020-02-01T00:00:00.000Z" };
  expect(() =>
    strictRestore({
      json: { a: shared, b: shared },
      meta: { values: { "a.at": ["date"], "b.at": ["date"] }, v: 1 },
    }),
  ).not.toThrow();
});

test("valid strict sanitize output round-trips through strict restore", () => {
  const at = new Date(Date.UTC(2020, 1, 1));
  const sanitized = strictSanitize({ at, missing: undefined, items: [1, "two"] });
  const restored = strictRestore(JSON.parse(JSON.stringify(sanitized))) as any;
  expect(restored.at).toBeInstanceOf(Date);
  expect(restored.at.getTime()).toBe(at.getTime());
  expect(restored.missing).toBe(undefined);
  expect(restored.items).toEqual([1, "two"]);
});
