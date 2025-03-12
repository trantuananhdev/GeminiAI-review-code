export type ReviewLanguage = "en" | "vi";

export function buildPrompt(
  file: string,
  diff: string,
  context: string | undefined,
  lang: ReviewLanguage = "en"
) {
  const languageLine =
    lang === "vi"
      ? "Use Vietnamese for all natural-language fields (summary, issues.message, issues.suggestion, issues.comment)."
      : "Use English for all natural-language fields (summary, issues.message, issues.suggestion, issues.comment).";

  return `You are a senior software engineer doing a code review.
Focus on correctness, security, performance and long-term maintainability.

Repository context (may be partial):
${context ?? "N/A"}

Review the following unified diff for a single file:
FILE: ${file}
DIFF:
${diff}

${languageLine}

Return ONLY valid JSON (no markdown fences, no extra text) matching this schema:
{
  "summary": string,
  "verdict": "APPROVE" | "APPROVE_WITH_NITS" | "REQUEST_CHANGES",
  "issues": [
    {
      "severity": "critical" | "major" | "minor" | "nit",
      "type": "bug" | "design" | "security" | "performance" | "style",
      "location": string,
      "message": string,
      "suggestion": string,
      "comment": string
    }
  ]
}

Guidelines:
- Keep issues actionable and avoid duplicates.
- If no issues, return an empty issues array.
- "comment" should be a short PR/MR comment a senior would leave (polite, specific, 1-3 sentences).
`;
}