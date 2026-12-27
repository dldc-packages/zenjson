export function isPlainObject(o: unknown): o is Record<string, unknown> {
  if (o === null || typeof o !== "object") {
    return false;
  }
  if (Object.prototype.toString.call(o) !== "[object Object]") {
    return false;
  }

  // Check the prototype chain instead of reading `o.constructor`, which can be
  // an own property on otherwise ordinary objects.
  const prot = Object.getPrototypeOf(o);
  return prot === null || Object.getPrototypeOf(prot) === null;
}

export function hasOwn(obj: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export function isJsonSafePrimitive(value: unknown): boolean {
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

const IDENTIFIER_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function formatPropertyPath(parent: string, key: string): string {
  return IDENTIFIER_KEY.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

export function formatIndexPath(parent: string, index: number): string {
  return `${parent}[${index}]`;
}

export function setOwn<T extends object>(target: T, key: PropertyKey, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

export function mapObject(
  obj: Record<string, unknown>,
  mapper: (v: unknown, key: string) => unknown,
): Record<string, unknown> {
  const res: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    setOwn(res, key, mapper(val, key));
  }
  return res;
}
