import { throwCustomTypeNotFound, throwInvalidJsonValue, throwInvalidResult } from "./erreur.ts";
import { parseMetaPath } from "./meta.ts";
import type { ITypedMap } from "./typedMap.ts";
import { createTypedMap } from "./typedMap.ts";
import type { IRestoreContext, IZenjsonOptions, TCustomTypes, TZenjsonMetaNode } from "./types.ts";
import { defaultTypes, validateTypes } from "./types.ts";
import {
  formatIndexPath,
  formatPropertyPath,
  hasOwn,
  isJsonSafePrimitive,
  isPlainObject,
  setOwn,
} from "./utils.ts";

interface IMetaTrieNode {
  annotation?: TZenjsonMetaNode;
  children?: Map<string, IMetaTrieNode>;
}

interface IReadResult {
  readonly json: unknown;
  readonly values?: TZenjsonMetaNode | Record<string, TZenjsonMetaNode>;
}

export function createRestore(
  customTypes: TCustomTypes,
  options?: IZenjsonOptions,
): typeof restore {
  validateTypes(customTypes);
  const strict = options?.invalidValue === "throw";
  return function restore(data: unknown, state?: ITypedMap): unknown {
    return restoreInternal(data, customTypes, state, strict);
  };
}

export function restore(data: unknown, state?: ITypedMap): unknown {
  return restoreInternal(data, defaultTypes, state, false);
}

function restoreInternal(
  data: unknown,
  customTypes: TCustomTypes,
  state: ITypedMap = createTypedMap(),
  strict: boolean,
): unknown {
  const validTypes = customTypes.map((t) => t.name);
  const restoreCtx: IRestoreContext = {
    validTypes,
    state,
  };
  const { json, values } = readResult(data);
  if (strict) {
    assertJsonValue(json);
  }

  if (values === undefined) {
    return copyJson(json);
  }
  if (Array.isArray(values)) {
    return restoreNode(json, values);
  }
  return restoreWithTrie(json, buildTrie(values));

  function restoreWithTrie(value: unknown, trie: IMetaTrieNode): unknown {
    if (trie.annotation) {
      return restoreNode(value, trie.annotation);
    }
    if (!trie.children) {
      return copyJson(value);
    }
    if (Array.isArray(value)) {
      return value.map((item, index) => {
        const child = trie.children?.get(String(index));
        return child ? restoreWithTrie(item, child) : copyJson(item);
      });
    }
    if (isPlainObject(value)) {
      const result: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value)) {
        const child = trie.children.get(key);
        setOwn(result, key, child ? restoreWithTrie(item, child) : copyJson(item));
      }
      return result;
    }
    return copyJson(value);
  }

  function restoreNode(value: unknown, node: TZenjsonMetaNode): unknown {
    const [typeName, children] = node;
    const type = customTypes.find((t) => t.name === typeName);
    if (!type) {
      return throwCustomTypeNotFound(typeName);
    }
    const payload = children ? restoreWithTrie(value, buildTrie(children)) : copyJson(value);
    return type.restore(payload, restoreCtx);
  }
}

function readResult(data: unknown): IReadResult {
  if (!isPlainObject(data) || !hasOwn(data, "json")) {
    return throwInvalidResult("expected an object with a json property");
  }
  const json = data.json;
  const meta = data.meta;
  if (meta === undefined) {
    return { json };
  }
  if (!isPlainObject(meta)) {
    return throwInvalidResult("meta must be an object");
  }
  if (meta.v !== undefined && meta.v !== 1) {
    return throwInvalidResult(`unsupported metadata version: ${JSON.stringify(meta.v)}`);
  }
  const values = meta.values;
  if (values === undefined) {
    return { json };
  }
  if (meta.v !== 1) {
    return throwInvalidResult("meta.v must be 1 when meta.values is present");
  }
  validateMetaValues(values);
  return { json, values };
}

function validateMetaValues(
  values: unknown,
): asserts values is TZenjsonMetaNode | Record<string, TZenjsonMetaNode> {
  if (Array.isArray(values)) {
    validateMetaNode(values);
    return;
  }
  if (!isPlainObject(values)) {
    return throwInvalidResult("meta.values must be an object or a metadata node");
  }
  for (const [path, node] of Object.entries(values)) {
    parseMetaPath(path);
    validateMetaNode(node);
  }
}

function validateMetaNode(value: unknown): asserts value is TZenjsonMetaNode {
  if (!Array.isArray(value) || (value.length !== 1 && value.length !== 2)) {
    return throwInvalidResult("metadata nodes must be [typeName] or [typeName, children]");
  }
  if (typeof value[0] !== "string") {
    return throwInvalidResult("metadata node type names must be strings");
  }
  if (value.length === 2) {
    const children = value[1];
    if (!isPlainObject(children)) {
      return throwInvalidResult("metadata node children must be an object");
    }
    validateMetaChildren(children);
  }
}

function validateMetaChildren(
  children: Record<string, unknown>,
): asserts children is Record<string, TZenjsonMetaNode> {
  for (const [path, node] of Object.entries(children)) {
    parseMetaPath(path);
    validateMetaNode(node);
  }
}

function buildTrie(annotations: Record<string, TZenjsonMetaNode>): IMetaTrieNode {
  const root: IMetaTrieNode = {};
  for (const [path, node] of Object.entries(annotations)) {
    let current = root;
    for (const segment of parseMetaPath(path)) {
      if (!current.children) {
        current.children = new Map();
      }
      let next = current.children.get(segment);
      if (!next) {
        next = {};
        current.children.set(segment, next);
      }
      current = next;
    }
    current.annotation = node;
  }
  return root;
}

function copyJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => copyJson(item));
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      setOwn(result, key, copyJson(item));
    }
    return result;
  }
  return value;
}

function assertJsonValue(json: unknown): void {
  const active = new WeakSet<object>();

  function visit(value: unknown, path: string): void {
    if (isJsonSafePrimitive(value)) {
      return;
    }
    if (!Array.isArray(value) && !isPlainObject(value)) {
      return throwInvalidJsonValue(path, value);
    }
    if (active.has(value)) {
      return throwInvalidJsonValue(path, value);
    }
    active.add(value);
    try {
      if (Array.isArray(value)) {
        for (let index = 0; index < value.length; index++) {
          const itemPath = formatIndexPath(path, index);
          if (!(index in value)) {
            return throwInvalidJsonValue(itemPath, undefined);
          }
          visit(value[index], itemPath);
        }
        return;
      }
      for (const [key, item] of Object.entries(value)) {
        visit(item, formatPropertyPath(path, key));
      }
    } finally {
      active.delete(value);
    }
  }

  visit(json, "$");
}
