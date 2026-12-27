// deno-lint-ignore-file no-explicit-any

import {
  throwDuplicatedCustomTypeName,
  throwInvalidSerializedRegExp,
  throwInvalidSerializedSpecialValue,
  throwInvalidSerializedTemporal,
  throwTemporalUnavailable,
  throwUnexpectedSpecialValue,
} from "./erreur.ts";
import type { ITypedMap } from "./typedMap.ts";
import { isPlainObject } from "./utils.ts";

export type TZenjsonJsonValue =
  | string
  | number
  | boolean
  | null
  | TZenjsonJsonValue[]
  | { [key: string]: TZenjsonJsonValue };

export type TZenjsonMetaNode =
  | [typeName: string]
  | [typeName: string, children: Record<string, TZenjsonMetaNode>];

export interface IZenjsonMeta {
  values?: TZenjsonMetaNode | Record<string, TZenjsonMetaNode>;
  v: 1;
}

export interface IZenjsonResult {
  json: TZenjsonJsonValue;
  meta?: IZenjsonMeta;
}

export type TInvalidValueBehavior = "ignore" | "throw";

export interface IZenjsonOptions {
  readonly invalidValue?: TInvalidValueBehavior;
}

export interface ICheckContext {
  readonly validTypes: readonly string[];
  readonly state: ITypedMap;
}

export interface ISanitizeContext {
  readonly validTypes: readonly string[];
  readonly state: ITypedMap;
}

export interface IRestoreContext {
  readonly validTypes: readonly string[];
  readonly state: ITypedMap;
}

export interface ICustomType<T, Sanitized = unknown> {
  readonly name: string;
  readonly check: (val: unknown, ctx: ICheckContext) => boolean;
  readonly sanitize: (val: T, ctx: ISanitizeContext) => Sanitized;
  readonly restore: (sanitized: Sanitized, ctx: IRestoreContext) => T;
}

export type TCustomTypes = readonly ICustomType<any, any>[];

export const dateType: ICustomType<Date, string> = {
  name: "date",
  check: (val) => val instanceof Date,
  sanitize: (val) => val.toISOString(),
  restore: (str) => {
    const b = str.split(/\D+/).map((v) => parseInt(v, 10));
    return new Date(Date.UTC(b[0], --b[1], b[2], b[3], b[4], b[5], b[6]));
  },
};

export const urlType: ICustomType<URL, string> = {
  name: "url",
  check: (val) => typeof URL !== "undefined" && val instanceof URL,
  sanitize: (val) => val.toString(),
  restore: (str) => new URL(str),
};

export const regExpType: ICustomType<RegExp, string> = {
  name: "regexp",
  check: (val) => val instanceof RegExp,
  sanitize: (val) => val.toString(),
  restore: (str) => {
    if (str.length < 2 || !str.startsWith("/")) {
      return throwInvalidSerializedRegExp(str);
    }
    const lastSlash = str.lastIndexOf("/");
    if (lastSlash <= 0) {
      return throwInvalidSerializedRegExp(str);
    }
    const source = str.slice(1, lastSlash);
    const flags = str.slice(lastSlash + 1);
    try {
      return new RegExp(source, flags);
    } catch {
      return throwInvalidSerializedRegExp(str);
    }
  },
};

const TEMPORAL_KINDS = [
  "Instant",
  "ZonedDateTime",
  "PlainDateTime",
  "PlainDate",
  "PlainTime",
  "PlainYearMonth",
  "PlainMonthDay",
  "Duration",
] as const;

export type TTemporalKind = (typeof TEMPORAL_KINDS)[number];

export interface ITemporalLike {
  toString(): string;
}

export interface ITemporalSerialized {
  readonly kind: TTemporalKind;
  readonly value: string;
}

const TEMPORAL_TAG_PREFIX = "[object Temporal.";

export const temporalType: ICustomType<ITemporalLike, ITemporalSerialized> = {
  name: "temporal",
  check: (val) => getTemporalKind(val) !== undefined,
  sanitize: (val) => {
    const kind = getTemporalKind(val);
    if (!kind) {
      return throwInvalidSerializedTemporal(val);
    }
    return { kind, value: val.toString() };
  },
  restore: (payload) => {
    const parsed = parseTemporalPayload(payload);
    const ctor = getTemporalConstructor(parsed.kind);
    if (!ctor) {
      return throwTemporalUnavailable(parsed.kind);
    }
    return ctor.from(parsed.value);
  },
};

function getTemporalKind(value: unknown): TTemporalKind | undefined {
  const tag = Object.prototype.toString.call(value);
  if (!tag.startsWith(TEMPORAL_TAG_PREFIX) || !tag.endsWith("]")) {
    return undefined;
  }
  const kind = tag.slice(TEMPORAL_TAG_PREFIX.length, -1);
  return (TEMPORAL_KINDS as readonly string[]).includes(kind) ? (kind as TTemporalKind) : undefined;
}

function parseTemporalPayload(value: unknown): ITemporalSerialized {
  if (
    !isPlainObject(value) ||
    typeof value.kind !== "string" ||
    !(TEMPORAL_KINDS as readonly string[]).includes(value.kind) ||
    typeof value.value !== "string"
  ) {
    return throwInvalidSerializedTemporal(value);
  }
  return { kind: value.kind as TTemporalKind, value: value.value };
}

interface ITemporalConstructor {
  from(value: string): ITemporalLike;
}

interface ITemporalGlobal {
  Temporal?: Partial<Record<TTemporalKind, { from?: unknown }>>;
}

function getTemporalConstructor(kind: TTemporalKind): ITemporalConstructor | undefined {
  const temporal = (globalThis as unknown as ITemporalGlobal).Temporal;
  const ctor = temporal?.[kind];
  if (!ctor || typeof ctor.from !== "function") {
    return undefined;
  }
  return ctor as ITemporalConstructor;
}

export const undefinedType: ICustomType<undefined, null> = {
  name: "undefined",
  check: (val) => val === undefined,
  sanitize: () => null,
  restore: () => undefined,
};

export const bigintType: ICustomType<bigint, string> = {
  name: "bigint",
  check: (val) => typeof val === "bigint",
  sanitize: (val) => val.toString(),
  restore: (str) => BigInt(str),
};

export const specialNumberType: ICustomType<number, "Infinity" | "-Infinity" | "NaN"> = {
  name: "number",
  check: (val) => typeof val === "number" && (val === Infinity || val === -Infinity || isNaN(val)),
  sanitize: (val) => {
    if (isNaN(val)) {
      return "NaN";
    }
    if (val === Infinity) {
      return "Infinity";
    }
    if (val === -Infinity) {
      return "-Infinity";
    }
    return throwUnexpectedSpecialValue(val);
  },
  restore: (str) => {
    if (str === "NaN") {
      return NaN;
    }
    if (str === "-Infinity") {
      return -Infinity;
    }
    if (str === "Infinity") {
      return Infinity;
    }
    return throwInvalidSerializedSpecialValue(str);
  },
};

export const defaultTypes: TCustomTypes = [
  dateType,
  undefinedType,
  specialNumberType,
  bigintType,
  urlType,
  regExpType,
  temporalType,
];

export function validateTypes(types: TCustomTypes): void {
  const names = new Set();
  types.forEach((type) => {
    if (names.has(type.name)) {
      return throwDuplicatedCustomTypeName(type.name);
    }
    names.add(type.name);
  });
}
