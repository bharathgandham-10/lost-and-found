const STOPWORDS = new Set([
  "the",
  "and",
  "with",
  "near",
  "from",
  "left",
  "found",
  "lost",
  "small",
  "large",
  "item",
  "color",
  "inside",
  "after",
  "before",
]);

export function extractKeywords(
  text: string,
  options: { minLength?: number; limit?: number; allowDots?: boolean } = {}
): string[] {
  const minLength = options.minLength ?? 3;
  const limit = options.limit ?? 15;
  const regex = options.allowDots ? /[^a-z0-9.\s]/g : /[^a-z0-9\s]/g;

  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(regex, " ")
        .split(/\s+/)
        .filter((w) => w.length >= minLength && !STOPWORDS.has(w))
    )
  ).slice(0, limit);
}
