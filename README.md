# 🏯 ZenJSON

> Transform custom types into JSON-compatible data.

Have you ever tried to do something like this:

```js
JSON.stringify({ createdAt: new Date() });
```

This works but the date is converted into a string so when you `JSON.parse` the
result you don't get a `Date` back.

ZenJSON allows you to transform your data into a new one that can safely be
`stringify`ed. Of course you can also do the reverse operation to get back your
original data.

Here is a gist:

```ts
import { restore, sanitize } from "@dldc/zenjson";

const data = {
  createdAt: new Date(),
  nested: {
    array: [Infinity, undefined, NaN],
  },
};

// sanitize your data before calling JSON.stringify
const str = JSON.stringify(sanitize(data));

// restore after calling JSON.parse to get back the original data
const parsed = restore(JSON.parse(str));

assert(parsed.createdAt instanceof Date);
assert(parsed.nested.array[0] === Infinity);
```

## Installation

```bash
# npm
npm install @dldc/zenjson
# yarn
yarn add @dldc/zenjson
```

You can also use this package from a recent browser or Deno using a regular
ESM import:

```js
import { restore, sanitize } from "@dldc/zenjson";
```

## Supported data type

By default ZenJSON supports the following types:

- Any data normally supported in JSON (string, number, boolean, null, object,
  array)
- `BigInt`
- `Date`
- `URL`
- `RegExp`
- `Temporal` objects: `Instant`, `ZonedDateTime`, `PlainDateTime`, `PlainDate`,
  `PlainTime`, `PlainYearMonth`, `PlainMonthDay`, and `Duration`
- Special numbers: `Infinity`, `-Infinity` and `NaN`
- `undefined`

## How does it work

`sanitize` returns an object with two properties:

- `json`: a JSON-compatible representation of your data.
- `meta`: optional metadata describing where custom types are located in `json`.

For example:

```ts
sanitize(NaN);
// {
//   json: "NaN",
//   meta: { values: ["number"], v: 1 }
// }
```

For nested values, `meta.values` maps paths in `json` to type annotations:

```ts
sanitize({
  at: new Date("2026-01-02T12:00:00.000Z"),
  items: [undefined],
});
// {
//   json: {
//     at: "2026-01-02T12:00:00.000Z",
//     items: [null]
//   },
//   meta: {
//     values: {
//       at: ["date"],
//       "items.0": ["undefined"]
//     },
//     v: 1
//   }
// }
```

Paths use dots to traverse objects and arrays. Literal dots and backslashes in
object keys are escaped with a backslash. A metadata node is either
`["typeName"]` or `["typeName", children]`, where `children` contains paths
relative to the value of that custom type. `meta` is omitted when the value
contains only ordinary JSON data.

Type information lives outside `json`, so ordinary arrays that happen to look
like metadata are never misinterpreted:

```ts
sanitize(["date", "time"]);
// { json: ["date", "time"] }
```

**Note**: Both `sanitize` and `restore` create copies, even if no change is
made.

## Custom types

You can provide your own custom types and even replace the default ones using
the `createSanitize` and `createRestore` functions.

These functions take one argument: the list of supported types. The default
supported types are exposed as `defaultTypes`.

- The `sanitize` function corresponds to `createSanitize(defaultTypes)`
- The `restore` function corresponds to `createRestore(defaultTypes)`

If you use one of the `create` functions you probably want to add your own
custom type:

```ts
import { createSanitize, defaultTypes } from "@dldc/zenjson";

const sanitize = createSanitize([
  // copy the default types
  ...defaultTypes,
  // add your own type (keep reading to find out how to create this)
  myCustomType,
]);
```

## Defining a custom type

**Note**: If you use TypeScript you can use the `ICustomType` export to define
your types.

A custom type is an object with the following properties:

- `name`: Identifies your type. It must be unique across all configured types.
- `check`: Receives a value and returns `true` if it matches this type.
- `sanitize`: Receives the value and returns its JSON-compatible representation
  (for example `(date) => date.toISOString()`).
- `restore`: Receives the sanitized representation and returns the restored
  value (for example `(dateStr) => new Date(dateStr)`).

Here is an example of a custom type that handles
[BigInt](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt):

```ts
import { createRestore, createSanitize, defaultTypes } from "@dldc/zenjson";

const bigintType = {
  name: "bigint",
  check: (val) => typeof val === "bigint",
  sanitize: (val) => val.toString(),
  restore: (val) => BigInt(val),
};

const sanitize = createSanitize([...defaultTypes, bigintType]);
const restore = createRestore([...defaultTypes, bigintType]);

const data = { num: 123456789123456789123456n };
const sanitized = sanitize(data);
// {
//   json: { num: "123456789123456789123456" },
//   meta: { values: { num: ["bigint"] }, v: 1 }
// }
const restored = restore(sanitized); // { num: 123456789123456789123456n }
```

**Note**: The `check`, `sanitize` and `restore` functions also receive a second
parameter: `ctx`. This is an object containing useful data such as `ctx.state`.

Take a look at the
[`types.ts` file](https://github.com/etienne-dldc/zenjson/blob/main/src/types.ts)
to see how the default types are implemented.

Each default type is exported and can be used individually:

- `dateType` (name: `date`) handles `Date` objects
- `undefinedType` (name: `undefined`) handles `undefined` values
- `specialNumberType` (name: `number`) handles `NaN`, `Infinity` and `-Infinity`
- `bigintType` (name: `bigint`) handles `BigInt` values
- `urlType` (name: `url`) handles `URL` objects
- `regExpType` (name: `regexp`) handles `RegExp` objects
- `temporalType` (name: `temporal`) handles `Temporal` objects

`Temporal` values are detected through their `Temporal.*` tag and stored as a
string. Restoring them requires a global `Temporal` implementation. If you use
`@js-temporal/polyfill`, assign it to `globalThis.Temporal` before calling
`restore`.

## Rejecting non-JSON values

By default, values that are neither JSON nor handled by a configured type are
passed through unchanged. This matches `JSON.stringify` behavior, which may
silently drop or transform them.

You can make `sanitize` and `restore` reject them instead:

```ts
import { createRestore, createSanitize, defaultTypes } from "@dldc/zenjson";

const sanitize = createSanitize(defaultTypes, { invalidValue: "throw" });
const restore = createRestore(defaultTypes, { invalidValue: "throw" });

sanitize({ count: 10n });
// throws: Expected a JSON-compatible value at $.count, received bigint 10

restore({ json: { at: new Date() } });
// throws: Expected a JSON-compatible value at $.at, received Date
```

Values handled by configured types—including `Date`, `URL`, `RegExp`,
`Temporal`, `BigInt`, `undefined`, and special numbers with `defaultTypes`—remain
valid. Unregistered `Map`/`Set` instances, functions, symbols, class instances,
sparse arrays, `NaN`/`Infinity` when their type is disabled, and `-0` are
rejected.

On `restore`, only the input `json` is validated. Results returned by custom
type `restore` functions may still contain non-JSON values such as `Date` or
`Map`.

## Handling nested data

ZenJSON handles nested arrays and objects but stops traversing a value as soon
as a custom type matches. The JSON-compatible value returned by `sanitize` may
still contain nested values; ZenJSON traverses those children automatically and
records their annotations relative to the custom type. During `restore`, nested
values are restored first and then passed to the custom type's `restore`
function.

Here is an example of a custom type for
[`Set`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set):

```ts
const setType = {
  name: "set",
  check: (val) => val instanceof Set,
  sanitize: (val) => Array.from(val.values()),
  restore: (values) => new Set(values),
};
```

If a `Set` contains a `Date`, the date is still restored before the `Set` is
reconstructed.

## Using `ctx.state`

For more advanced use cases you can use `ctx.state` to store data outside of
the sanitized / restored data. This object is an `ITypedMap` (a `WeakMap` that
uses a special key to enforce type safety).

When you call `sanitize` or `restore` you can pass a second argument that will
be used as the initial state of the `ctx.state`.

```ts
const sanitize = createSanitize([
  ...defaultTypes,
  someSpecialTypeThatUsesCtxState,
]);
const state = createTypedMap();
const sanitized = sanitize(data, state);
// do something with the state
state.get(someKey);
```

Take a look at [this test file](./tests/files.test.ts) for an example.
