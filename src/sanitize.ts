import { throwCycleDetected, throwInvalidJsonValue, throwInvalidSanitizedValue } from "./erreur.ts";
import { escapeMetaKey } from "./meta.ts";
import type { ITypedMap } from "./typedMap.ts";
import { createTypedMap } from "./typedMap.ts";
import type {
  ICheckContext,
  ISanitizeContext,
  IZenjsonOptions,
  IZenjsonResult,
  TCustomTypes,
  TZenjsonJsonValue,
  TZenjsonMetaNode,
} from "./types.ts";
import { defaultTypes, validateTypes } from "./types.ts";
import {
  formatIndexPath,
  formatPropertyPath,
  isJsonSafePrimitive,
  isPlainObject,
  setOwn,
} from "./utils.ts";

interface ITraverseResult {
  readonly json: unknown;
  readonly type?: string;
  readonly children?: Record<string, TZenjsonMetaNode>;
}

export function createSanitize(
  customTypes: TCustomTypes,
  options?: IZenjsonOptions,
): typeof sanitize {
  validateTypes(customTypes);
  const strict = options?.invalidValue === "throw";
  return function sanitize(data: unknown, state?: ITypedMap): IZenjsonResult {
    return sanitizeInternal(data, customTypes, state, strict);
  };
}

export function sanitize(data: unknown, state?: ITypedMap): IZenjsonResult {
  return sanitizeInternal(data, defaultTypes, state, false);
}

function sanitizeInternal(
  data: unknown,
  customTypes: TCustomTypes,
  state: ITypedMap = createTypedMap(),
  strict: boolean,
): IZenjsonResult {
  const validTypes = customTypes.map((t) => t.name);
  const checkCtx: ICheckContext = {
    validTypes,
    state,
  };
  const sanitizeCtx: ISanitizeContext = {
    validTypes,
    state,
  };
  const active = new WeakSet<object>();

  function traverse(item: unknown, path: string): ITraverseResult {
    const trackable = isTrackable(item);
    if (trackable) {
      if (active.has(item)) {
        return throwCycleDetected();
      }
      active.add(item);
    }

    try {
      const type = customTypes.find((t) => t.check(item, checkCtx));
      if (type) {
        const payload = traverseCustomPayload(type.sanitize(item, sanitizeCtx), type.name, path);
        return {
          json: payload.json,
          type: type.name,
          children: payload.children,
        };
      }
      if (Array.isArray(item)) {
        return traverseArray(item, path);
      }
      if (isPlainObject(item)) {
        return traverseObject(item, path);
      }
      if (strict && !isJsonSafePrimitive(item)) {
        return throwInvalidJsonValue(path, item);
      }
      return { json: item };
    } finally {
      if (trackable) {
        active.delete(item);
      }
    }
  }

  function traverseArray(items: unknown[], path: string): ITraverseResult {
    if (strict) {
      for (let index = 0; index < items.length; index++) {
        if (!(index in items)) {
          return throwInvalidJsonValue(formatIndexPath(path, index), undefined);
        }
      }
    }
    const children: Record<string, TZenjsonMetaNode> = {};
    let hasChildren = false;
    const json = items.map((item, index) => {
      const result = traverse(item, formatIndexPath(path, index));
      if (addAnnotations(children, String(index), result)) {
        hasChildren = true;
      }
      return result.json;
    });
    return hasChildren ? { json, children } : { json };
  }

  function traverseObject(item: Record<string, unknown>, path: string): ITraverseResult {
    const children: Record<string, TZenjsonMetaNode> = {};
    let hasChildren = false;
    const json: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(item)) {
      const result = traverse(value, formatPropertyPath(path, key));
      if (addAnnotations(children, key, result)) {
        hasChildren = true;
      }
      setOwn(json, key, result.json);
    }
    return hasChildren ? { json, children } : { json };
  }

  function traverseCustomPayload(
    payload: unknown,
    typeName: string,
    path: string,
  ): ITraverseResult {
    if (Array.isArray(payload)) {
      return traverseArray(payload, path);
    }
    if (isPlainObject(payload)) {
      return traverseObject(payload, path);
    }
    if (isJsonSafePrimitive(payload)) {
      return { json: payload };
    }
    return throwInvalidSanitizedValue(typeName, payload);
  }

  const result = traverse(data, "$");
  const json = result.json as TZenjsonJsonValue;
  if (result.type !== undefined) {
    return {
      json,
      meta: {
        values: createMetaNode(result.type, result.children),
        v: 1,
      },
    };
  }
  if (result.children) {
    return {
      json,
      meta: {
        values: result.children,
        v: 1,
      },
    };
  }
  return { json };
}

function addAnnotations(
  children: Record<string, TZenjsonMetaNode>,
  key: string,
  result: ITraverseResult,
): boolean {
  if (result.type !== undefined) {
    setOwn(children, escapeMetaKey(key), createMetaNode(result.type, result.children));
    return true;
  }
  if (!result.children) {
    return false;
  }
  const prefix = `${escapeMetaKey(key)}.`;
  let added = false;
  for (const [path, node] of Object.entries(result.children)) {
    setOwn(children, prefix + path, node);
    added = true;
  }
  return added;
}

function createMetaNode(
  typeName: string,
  children?: Record<string, TZenjsonMetaNode>,
): TZenjsonMetaNode {
  if (children) {
    return [typeName, children];
  }
  return [typeName];
}

function isTrackable(value: unknown): value is object {
  return (typeof value === "object" && value !== null) || typeof value === "function";
}
