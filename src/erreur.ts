import { createErreurStore, type TErreurStore } from "@dldc/erreur";

export type TZenjsonErreurData =
  | { kind: "CustomTypeNotFound"; typeName: string }
  | { kind: "KeyNotFound"; keyName: string }
  | { kind: "UnexpectedSpecialValue"; value: unknown }
  | { kind: "InvalidSerializedSpecialValue"; value: string }
  | { kind: "InvalidSerializedRegExp"; value: string }
  | { kind: "InvalidSerializedTemporal"; value: unknown }
  | { kind: "TemporalUnavailable"; temporalType: string }
  | { kind: "DuplicatedCustomTypeName"; typeName: string }
  | { kind: "InvalidResult"; reason: string }
  | { kind: "InvalidMetaPath"; path: string }
  | { kind: "InvalidSanitizedValue"; typeName: string; value: unknown }
  | { kind: "InvalidJsonValue"; path: string; value: unknown }
  | { kind: "CycleDetected" };

const ZenjsonErreurInternal: TErreurStore<TZenjsonErreurData> =
  createErreurStore<TZenjsonErreurData>();

export const ZenjsonErreur = ZenjsonErreurInternal.asReadonly;

export function throwCustomTypeNotFound(typeName: string): never {
  return ZenjsonErreurInternal.setAndThrow(`Unexpected: custom type "${typeName}" not found`, {
    kind: "CustomTypeNotFound",
    typeName,
  });
}

export function throwKeyNotFound(keyName: string): never {
  return ZenjsonErreurInternal.setAndThrow(`Key "${keyName}" not found`, {
    kind: "KeyNotFound",
    keyName,
  });
}

export function throwUnexpectedSpecialValue(value: unknown): never {
  return ZenjsonErreurInternal.setAndThrow(`Unexpected special number value ${String(value)}`, {
    kind: "UnexpectedSpecialValue",
    value,
  });
}

export function throwInvalidSerializedSpecialValue(value: string): never {
  return ZenjsonErreurInternal.setAndThrow(`Invalid serialized special number: ${value}`, {
    kind: "InvalidSerializedSpecialValue",
    value,
  });
}

export function throwInvalidSerializedRegExp(value: string): never {
  return ZenjsonErreurInternal.setAndThrow(`Invalid serialized RegExp: ${value}`, {
    kind: "InvalidSerializedRegExp",
    value,
  });
}

export function throwInvalidSerializedTemporal(value: unknown): never {
  return ZenjsonErreurInternal.setAndThrow("Invalid serialized Temporal value", {
    kind: "InvalidSerializedTemporal",
    value,
  });
}

export function throwTemporalUnavailable(temporalType: string): never {
  return ZenjsonErreurInternal.setAndThrow(
    `Cannot restore Temporal.${temporalType}: global Temporal is not available`,
    {
      kind: "TemporalUnavailable",
      temporalType,
    },
  );
}

export function throwDuplicatedCustomTypeName(typeName: string): never {
  return ZenjsonErreurInternal.setAndThrow(
    `Invalid custom type list: duplicated type name: "${typeName}"`,
    {
      kind: "DuplicatedCustomTypeName",
      typeName,
    },
  );
}

export function throwInvalidResult(reason: string): never {
  return ZenjsonErreurInternal.setAndThrow(`Invalid zenjson result: ${reason}`, {
    kind: "InvalidResult",
    reason,
  });
}

export function throwInvalidMetaPath(path: string): never {
  return ZenjsonErreurInternal.setAndThrow(`Invalid metadata path: "${path}"`, {
    kind: "InvalidMetaPath",
    path,
  });
}

export function throwInvalidSanitizedValue(typeName: string, value: unknown): never {
  return ZenjsonErreurInternal.setAndThrow(
    `Custom type "${typeName}" must return a JSON-safe value at the root of its sanitized payload`,
    {
      kind: "InvalidSanitizedValue",
      typeName,
      value,
    },
  );
}

export function throwInvalidJsonValue(path: string, value: unknown): never {
  return ZenjsonErreurInternal.setAndThrow(
    `Expected a JSON-compatible value at ${path}, received ${describeValue(value)}`,
    {
      kind: "InvalidJsonValue",
      path,
      value,
    },
  );
}

export function throwCycleDetected(): never {
  return ZenjsonErreurInternal.setAndThrow("Cannot sanitize cyclic data: cycle detected", {
    kind: "CycleDetected",
  });
}

function describeValue(value: unknown): string {
  if (value === undefined) {
    return "undefined";
  }
  if (value === null) {
    return "null";
  }
  switch (typeof value) {
    case "bigint":
      return `bigint ${value.toString()}`;
    case "number":
      return Object.is(value, -0) ? "number -0" : `number ${String(value)}`;
    case "symbol":
      return value.toString();
    case "function":
      return value.name ? `function ${value.name}` : "function";
    case "object": {
      const tag = Object.prototype.toString.call(value).slice(8, -1);
      if (tag !== "Object") {
        return tag;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto && proto !== Object.prototype && typeof proto.constructor === "function") {
        return proto.constructor.name || "Object";
      }
      return tag;
    }
    default:
      return typeof value;
  }
}
