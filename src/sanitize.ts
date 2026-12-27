import { throwInvalidSanitizedValue } from "./erreur.ts";
import { escapeMetaKey } from "./meta.ts";
import type { ITypedMap } from "./typedMap.ts";
import { createTypedMap } from "./typedMap.ts";
import type {
  ICheckContext,
  ISanitizeContext,
  IZenjsonResult,
  TCustomTypes,
  TZenjsonJsonValue,
  TZenjsonMetaNode,
} from "./types.ts";
import { defaultTypes, validateTypes } from "./types.ts";
import { isPlainObject, setOwn } from "./utils.ts";

interface ITraverseResult {
  readonly json: unknown;
  readonly type?: string;
  readonly children?: Record<string, TZenjsonMetaNode>;
}

export function createSanitize(customTypes: TCustomTypes): typeof sanitize {
  validateTypes(customTypes);
  return function sanitize(data: unknown, state?: ITypedMap): IZenjsonResult {
    return sanitizeInternal(data, customTypes, state);
  };
}

export function sanitize(data: unknown, state?: ITypedMap): IZenjsonResult {
  return sanitizeInternal(data, defaultTypes, state);
}

function sanitizeInternal(
  data: unknown,
  customTypes: TCustomTypes,
  state: ITypedMap = createTypedMap(),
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

  function traverse(item: unknown): ITraverseResult {
    const type = customTypes.find((t) => t.check(item, checkCtx));
    if (type) {
      const payload = traverseCustomPayload(type.sanitize(item, sanitizeCtx), type.name);
      return {
        json: payload.json,
        type: type.name,
        children: payload.children,
      };
    }
    if (Array.isArray(item)) {
      return traverseArray(item);
    }
    if (isPlainObject(item)) {
      return traverseObject(item);
    }
    return { json: item };
  }

  function traverseArray(items: unknown[]): ITraverseResult {
    const children: Record<string, TZenjsonMetaNode> = {};
    let hasChildren = false;
    const json = items.map((item, index) => {
      const result = traverse(item);
      if (addAnnotations(children, String(index), result)) {
        hasChildren = true;
      }
      return result.json;
    });
    return hasChildren ? { json, children } : { json };
  }

  function traverseObject(item: Record<string, unknown>): ITraverseResult {
    const children: Record<string, TZenjsonMetaNode> = {};
    let hasChildren = false;
    const json: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(item)) {
      const result = traverse(value);
      if (addAnnotations(children, key, result)) {
        hasChildren = true;
      }
      setOwn(json, key, result.json);
    }
    return hasChildren ? { json, children } : { json };
  }

  function traverseCustomPayload(payload: unknown, typeName: string): ITraverseResult {
    if (Array.isArray(payload)) {
      return traverseArray(payload);
    }
    if (isPlainObject(payload)) {
      return traverseObject(payload);
    }
    if (isJsonSafeRootPrimitive(payload)) {
      return { json: payload };
    }
    return throwInvalidSanitizedValue(typeName, payload);
  }

  const result = traverse(data);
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

function isJsonSafeRootPrimitive(value: unknown): boolean {
  if (value === null) {
    return true;
  }
  switch (typeof value) {
    case "string":
    case "boolean":
      return true;
    case "number":
      return Number.isFinite(value) && !Object.is(value, -0);
    default:
      return false;
  }
}
