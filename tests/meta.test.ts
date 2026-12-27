// deno-lint-ignore-file no-explicit-any

import { expect, test } from "vite-plus/test";
import { createRestore, createSanitize, defaultTypes, type ICustomType, restore } from "../mod.ts";

const mapType: ICustomType<Map<any, any>, Array<[any, any]>> = {
  name: "map",
  check: (val) => val instanceof Map,
  sanitize: (val) => Array.from(val.entries()),
  restore: (entries) => new Map(entries),
};

const setType: ICustomType<Set<any>, Array<any>> = {
  name: "set",
  check: (val) => val instanceof Set,
  sanitize: (val) => Array.from(val.values()),
  restore: (values) => new Set(values),
};

const customTypes = [...defaultTypes, mapType, setType];
const sanitizeAll = createSanitize(customTypes);
const restoreAll = createRestore(customTypes);

test("uses superjson-style paths for nested arrays, Sets and Maps", () => {
  const at = new Date(Date.UTC(2020, 1, 1));
  const data = {
    a: [1, undefined, 2],
    set: new Set([1, undefined, 2]),
    maps: new Map<any, any>([
      [1, "a"],
      [NaN, "b"],
    ]),
    nested: new Map([["when", at]]),
  };

  const sanitized = sanitizeAll(data);
  expect(sanitized).toEqual({
    json: {
      a: [1, null, 2],
      set: [1, null, 2],
      maps: [
        [1, "a"],
        ["NaN", "b"],
      ],
      nested: [["when", "2020-02-01T00:00:00.000Z"]],
    },
    meta: {
      values: {
        "a.1": ["undefined"],
        set: ["set", { "1": ["undefined"] }],
        maps: ["map", { "1.0": ["number"] }],
        nested: ["map", { "0.1": ["date"] }],
      },
      v: 1,
    },
  });

  const restored = restoreAll(JSON.parse(JSON.stringify(sanitized))) as typeof data;
  expect(restored).toEqual(data);
  expect(restored.set).toBeInstanceOf(Set);
  expect(restored.maps).toBeInstanceOf(Map);
  expect(restored.maps.get(NaN)).toBe("b");
  expect(restored.nested).toBeInstanceOf(Map);
  expect(restored.nested.get("when")).toBeInstanceOf(Date);
  expect(restored.nested.get("when")?.getTime()).toBe(at.getTime());
});

test("uses a root annotation node for a top-level custom value", () => {
  expect(sanitizeAll(new Set([1, undefined, 2]))).toEqual({
    json: [1, null, 2],
    meta: {
      values: ["set", { "1": ["undefined"] }],
      v: 1,
    },
  });
});

test("escapes dots and backslashes in metadata paths", () => {
  const dottedKey = "a.1";
  const slashKey = String.raw`a\.1`;
  const data = {
    [dottedKey]: { b: new Set([1, 2]) },
    [slashKey]: { b: new Set([1, 2]) },
  };

  const sanitized = sanitizeAll(data);
  expect(sanitized).toEqual({
    json: {
      [dottedKey]: { b: [1, 2] },
      [slashKey]: { b: [1, 2] },
    },
    meta: {
      values: {
        [String.raw`a\.1.b`]: ["set"],
        [String.raw`a\\\.1.b`]: ["set"],
      },
      v: 1,
    },
  });
  expect(restoreAll(JSON.parse(JSON.stringify(sanitized)))).toEqual(data);
});

test("supports empty object keys in metadata paths", () => {
  const data = {
    "": new Date(Date.UTC(2020, 1, 1)),
    nested: { "": new Set([NaN]) },
  };
  const sanitized = sanitizeAll(data);
  expect(sanitized).toEqual({
    json: {
      "": "2020-02-01T00:00:00.000Z",
      nested: { "": ["NaN"] },
    },
    meta: {
      values: {
        "": ["date"],
        "nested.": ["set", { "0": ["number"] }],
      },
      v: 1,
    },
  });
  expect(restoreAll(JSON.parse(JSON.stringify(sanitized)))).toEqual(data);
});

test("leaves ordinary arrays that look like annotations untouched", () => {
  const data = {
    keys: ["date", "time"],
    nested: ["map", { "0": ["date"] }],
  };
  expect(sanitizeAll(data)).toEqual({ json: data });
  expect(restoreAll(JSON.parse(JSON.stringify(sanitizeAll(data))))).toEqual(data);
});

test("ignores annotations whose paths do not exist", () => {
  expect(
    restore({
      json: { c: 5 },
      meta: { values: { zz: ["date"] }, v: 1 },
    }),
  ).toEqual({ c: 5 });
});

test("does not apply annotations through primitives", () => {
  expect(
    restore({
      json: { c: 5 },
      meta: { values: { "c.length": ["date"] }, v: 1 },
    }),
  ).toEqual({ c: 5 });
});

test("rejects malformed metadata", () => {
  expect(() =>
    restore({
      json: { a: 1 },
      meta: { values: { [String.raw`a\x`]: ["date"] }, v: 1 },
    }),
  ).toThrow(/Invalid metadata path/);
  expect(() =>
    restore({
      json: { a: 1 },
      meta: { values: { a: ["date", "nope"] }, v: 1 },
    }),
  ).toThrow(/Invalid zenjson result/);
  expect(() =>
    restore({
      json: { a: 1 },
      meta: { values: { a: [42] }, v: 1 },
    }),
  ).toThrow(/Invalid zenjson result/);
  expect(() =>
    restore({
      json: { a: 1 },
      meta: { values: { a: ["date"] } },
    }),
  ).toThrow(/Invalid zenjson result/);
  expect(() =>
    restore({
      json: { a: 1 },
      meta: { values: { a: ["missing"] }, v: 1 },
    }),
  ).toThrow(/custom type "missing" not found/);
});

test("does not pollute prototypes through json keys or metadata paths", () => {
  const payload = JSON.parse(
    '{"json":{"a":{"__proto__":{"polluted":null}}},"meta":{"values":{"a.__proto__.polluted":["undefined"]},"v":1}}',
  );
  const result = restore(payload) as any;
  expect(({} as any).polluted).toBeUndefined();
  expect(Object.prototype).not.toHaveProperty("polluted");
  expect(Object.prototype.hasOwnProperty.call(result.a, "__proto__")).toBe(true);
  expect(result.a.__proto__.polluted).toBe(undefined);

  const ignored = restore({
    json: { a: {} },
    meta: { values: { "a.__proto__.polluted": ["undefined"] }, v: 1 },
  }) as any;
  expect(ignored.a.polluted).toBeUndefined();
  expect(Object.prototype).not.toHaveProperty("polluted");
});

test("traverses objects with an own constructor property", () => {
  const at = new Date(Date.UTC(2020, 1, 1));
  const input = { constructor: "not a constructor", at };
  const sanitized = sanitizeAll(input);

  expect(sanitized).toEqual({
    json: {
      constructor: "not a constructor",
      at: "2020-02-01T00:00:00.000Z",
    },
    meta: {
      values: { at: ["date"] },
      v: 1,
    },
  });

  const restored = restoreAll(JSON.parse(JSON.stringify(sanitized))) as typeof input;
  expect(restored.constructor).toBe("not a constructor");
  expect(restored.at).toBeInstanceOf(Date);
  expect(restored.at.getTime()).toBe(at.getTime());
});

test("restores metadata nested under an own constructor property", () => {
  const sanitized = sanitizeAll({
    constructor: { at: new Date(Date.UTC(2020, 1, 1)) },
  });
  expect(sanitized).toEqual({
    json: { constructor: { at: "2020-02-01T00:00:00.000Z" } },
    meta: {
      values: { "constructor.at": ["date"] },
      v: 1,
    },
  });

  const restored = restore({
    json: { constructor: { at: "2020-02-01T00:00:00.000Z" } },
    meta: {
      values: { "constructor.at": ["date"] },
      v: 1,
    },
  }) as any;
  expect(restored.constructor.at).toBeInstanceOf(Date);
  expect(restored.constructor.at.getTime()).toBe(Date.UTC(2020, 1, 1));
});

test("rejects cyclic objects and arrays with a clear error", () => {
  const object: any = { name: "a" };
  object.self = object;
  expect(() => sanitizeAll(object)).toThrowError("Cannot sanitize cyclic data: cycle detected");

  const array: any[] = [];
  array.push(array);
  expect(() => sanitizeAll(array)).toThrowError("Cannot sanitize cyclic data: cycle detected");

  const set = new Set<any>();
  set.add(set);
  expect(() => sanitizeAll(set)).toThrowError("Cannot sanitize cyclic data: cycle detected");
});

test("allows shared references that are not cyclic", () => {
  const at = new Date(Date.UTC(2020, 1, 1));
  const shared = { at };
  const data = { a: shared, b: shared };

  const sanitized = sanitizeAll(data);
  expect(sanitized).toEqual({
    json: {
      a: { at: "2020-02-01T00:00:00.000Z" },
      b: { at: "2020-02-01T00:00:00.000Z" },
    },
    meta: {
      values: {
        "a.at": ["date"],
        "b.at": ["date"],
      },
      v: 1,
    },
  });

  const restored = restoreAll(JSON.parse(JSON.stringify(sanitized))) as any;
  expect(restored.a.at).toBeInstanceOf(Date);
  expect(restored.b.at).toBeInstanceOf(Date);
  expect(restored.a).not.toBe(restored.b);
});

test("rejects custom types whose payload root is not JSON-safe", () => {
  const invalidType: ICustomType<string, unknown> = {
    name: "invalid",
    check: (val) => val === "invalid",
    sanitize: () => new Date(),
    restore: () => "invalid",
  };
  const sanitizeInvalid = createSanitize([...defaultTypes, invalidType]);
  expect(() => sanitizeInvalid("invalid")).toThrow(/must return a JSON-safe value/);
});
