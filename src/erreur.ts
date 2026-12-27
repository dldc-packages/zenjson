import { createErreurStore, type TErreurStore } from "@dldc/erreur";

export type TZenjsonErreurData =
  | { kind: "CustomTypeNotFound"; typeName: string }
  | { kind: "KeyNotFound"; keyName: string }
  | { kind: "UnexpectedSpecialValue"; value: unknown }
  | { kind: "InvalidSerializedSpecialValue"; value: string }
  | { kind: "DuplicatedCustomTypeName"; typeName: string }
  | { kind: "InvalidResult"; reason: string }
  | { kind: "InvalidMetaPath"; path: string }
  | { kind: "InvalidSanitizedValue"; typeName: string; value: unknown };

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
