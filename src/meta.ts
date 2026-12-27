import { throwInvalidMetaPath } from "./erreur.ts";

export function escapeMetaKey(key: string): string {
  return key.replace(/\\/g, "\\\\").replace(/\./g, "\\.");
}

export function parseMetaPath(path: string): string[] {
  const segments: string[] = [];
  let segment = "";

  for (let i = 0; i < path.length; i++) {
    const char = path.charAt(i);

    if (char === "\\") {
      const escaped = path.charAt(i + 1);
      if (escaped === "\\" || escaped === ".") {
        segment += escaped;
        i++;
        continue;
      }
      return throwInvalidMetaPath(path);
    }

    if (char === ".") {
      segments.push(segment);
      segment = "";
      continue;
    }

    segment += char;
  }

  segments.push(segment);
  return segments;
}
