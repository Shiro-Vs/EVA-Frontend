import type { Category, SmartCategorySuggestion } from "../api/types";

const STOPWORDS = new Set([
  "de", "del", "la", "las", "el", "los", "un", "una", "unos", "unas", "en", "con", "por", "para",
  "al", "a", "y", "o", "u", "mi", "mis", "tu", "su", "sus", "me", "te", "se", "lo", "le", "pago",
]);

function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(s: string): string[] {
  return normalize(s)
    .split(" ")
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

interface FlatCat {
  id: string;
  name: string;
  parentName: string | null;
}

function flattenActive(tree: Category[]): FlatCat[] {
  const out: FlatCat[] = [];
  for (const root of tree) {
    if (root.status !== "active") continue;
    out.push({ id: root.id, name: root.name, parentName: null });
    for (const child of root.children ?? []) {
      if (child.status !== "active") continue;
      out.push({ id: child.id, name: child.name, parentName: root.name });
    }
  }
  return out;
}

function score(textNorm: string, textTokens: string[], cat: FlatCat): number {
  const nameNorm = normalize(cat.name);
  if (!nameNorm) return 0;
  const nameTokens = tokenize(cat.name);
  const childBoost = cat.parentName ? 0.03 : 0;

  if (textNorm === nameNorm) return Math.min(0.99, 0.96 + childBoost);
  if (textTokens.includes(nameNorm)) return Math.min(0.98, 0.92 + childBoost);

  if (
    nameTokens.length > 0 &&
    nameTokens.every((nt) => textTokens.some((tt) => tt === nt || (nt.length >= 4 && tt.startsWith(nt))))
  ) {
    return Math.min(0.97, 0.90 + childBoost);
  }

  let hits = 0;
  for (const tt of textTokens) {
    if (tt.length < 3) continue;
    if (nameTokens.some((nt) => nt.startsWith(tt) || tt.startsWith(nt))) hits++;
  }
  if (hits > 0) return Math.min(0.84, 0.68 + hits * 0.07 + childBoost);

  if (cat.parentName) {
    const parentTokens = tokenize(cat.parentName);
    if (parentTokens.some((pt) => textTokens.includes(pt))) return 0.62;
  }
  return 0;
}

/** Capa 1 instantánea (0 ms, local): sugiere categorías y subcategorías a partir de la descripción. */
export function matchCategoriesLocal(
  text: string,
  tree: Category[],
): { suggestions: SmartCategorySuggestion[]; autoAssign: SmartCategorySuggestion | null } {
  const clean = text.trim();
  if (clean.length < 2 || tree.length === 0) return { suggestions: [], autoAssign: null };

  const textNorm = normalize(clean);
  const textTokens = tokenize(clean);
  if (!textNorm) return { suggestions: [], autoAssign: null };

  const flat = flattenActive(tree);
  const scored: SmartCategorySuggestion[] = [];
  for (const c of flat) {
    const sc = score(textNorm, textTokens, c);
    if (sc >= 0.6) {
      scored.push({
        categoryId: c.id,
        name: c.name,
        parentName: c.parentName,
        label: c.parentName ? `${c.parentName} › ${c.name}` : c.name,
        confidence: Math.round(sc * 100) / 100,
        source: "name",
      });
    }
  }

  scored.sort((a, b) => b.confidence - a.confidence);
  const top3 = scored.slice(0, 3);
  const autoAssign = top3[0] && top3[0].confidence >= 0.85 ? top3[0] : null;
  return { suggestions: top3, autoAssign };
}
