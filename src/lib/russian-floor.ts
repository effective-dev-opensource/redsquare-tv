import { createHash } from "node:crypto";

// Preserve the weighted order within each language pool. A seeded swap in each pair
// avoids a fixed language-first pattern while keeping every full 32-card block balanced.
export function balanceRussianFeed<T>(ordered: readonly T[], isRussian: (item: T) => boolean, seed: string): T[] {
  const russian: T[] = [];
  const other: T[] = [];
  for (const item of ordered) (isRussian(item) ? russian : other).push(item);
  const out: T[] = [];
  let russianIndex = 0;
  let otherIndex = 0;
  for (let block = 0; out.length < ordered.length; block++) {
    const hash = createHash("sha256").update(`${seed}:language-balance:${block}`).digest();
    for (let pair = 0; pair < 16 && out.length < ordered.length; pair++) {
      const russianFirst = (hash[pair] & 1) === 0;
      for (const preferRussian of [russianFirst, !russianFirst]) {
        if (russianIndex < russian.length && (preferRussian || otherIndex === other.length)) out.push(russian[russianIndex++]);
        else if (otherIndex < other.length) out.push(other[otherIndex++]);
      }
    }
  }
  return out;
}
