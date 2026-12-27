# Changelog

All notable changes to this project are documented in this file.

## [5.0.1] - 2026-12-27

### Breaking changes

- `sanitize` now returns a `{ json, meta? }` result instead of replacing custom
  values with inline `["type", value]` tuples. `restore` now expects this result
  shape.
- Removed `arrayType`. Arrays that look like type annotations are now ordinary
  data and are no longer rewritten.
- Removed `ctx.sanitize` and `ctx.restore` from custom type hooks. Children of a
  custom type's sanitized payload are now traversed automatically, and children
  are restored before the parent type's `restore` function is called.
- Payloads produced by the previous tuple-based format are not decoded
  automatically. Use the previous major version to restore them, then sanitize
  with v5.
- Sanitizing cyclic objects or arrays now throws a `CycleDetected` error instead
  of overflowing the stack. Shared non-cyclic references remain duplicated.

### Added

- SuperJSON-compatible metadata stored under `meta.values` with `meta.v: 1`,
  including escaped dotted paths, root annotation nodes, and relative child
  annotations for nested custom values.
- Default types for `BigInt`, `URL`, `RegExp`, and `Temporal` objects.
- `invalidValue: "throw"` option on `createSanitize` and `createRestore` to
  reject values that are neither JSON-compatible nor handled by a configured
  type.
- Exported metadata, option, and result types, including `IZenjsonResult`,
  `IZenjsonMeta`, `IZenjsonOptions`, `TZenjsonJsonValue`, and
  `TZenjsonMetaNode`.
- Tests covering nested types, path escaping, missing paths, malformed metadata,
  strict validation, cycle detection, and prototype-pollution safety.

### Fixed

- Plain-object detection no longer reads `o.constructor`, so objects with an own
  `constructor` property are traversed and restored correctly.
- Object properties and metadata paths are handled safely without prototype
  pollution.

### Changed

- Updated dependencies, including `@dldc/erreur`, `@types/node`, `vite-plus`,
  `@vitest/coverage-v8`, and TypeScript.
- Updated the README and examples for the new result format, custom type
  contract, strict validation, and default types.
