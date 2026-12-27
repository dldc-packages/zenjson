# Changelog

All notable changes to this project are documented in this file.

## [5.0.0] - 2026-12-27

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

### Added

- SuperJSON-compatible metadata stored under `meta.values` with `meta.v: 1`,
  including escaped dotted paths, root annotation nodes, and relative child
  annotations for nested custom values.
- Exported metadata and result types: `IZenjsonResult`, `IZenjsonMeta`,
  `TZenjsonJsonValue`, and `TZenjsonMetaNode`.
- Validation errors for malformed results, invalid metadata paths, and custom
  type payloads that are not JSON-safe at their root.
- Tests covering nested types, path escaping, missing paths, malformed metadata,
  and prototype-pollution safety.

### Changed

- Updated dependencies, including `@dldc/erreur`, `@types/node`, `vite-plus`,
  `@vitest/coverage-v8`, and TypeScript.
- Updated the README and examples for the new result format and custom type
  contract.
