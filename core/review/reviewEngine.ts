import { geminiReview } from "../ai/geminiClient.js";
import { buildPrompt, type ReviewLanguage } from "../ai/promptBuilder.js";
import { loadContext } from "../ai/contextLoader.js";

export interface FileDiff {
  name: string;
  diff: string;
}

export interface FileReviewResult {
  file: string;
  summary: string;
  verdict: "APPROVE" | "APPROVE_WITH_NITS" | "REQUEST_CHANGES";
  issues: ReviewIssue[];
  raw?: string;
}

export interface ReviewIssue {
  severity: "critical" | "major" | "minor" | "nit";
  type: "bug" | "design" | "security" | "performance" | "style";
  location: string;
  message: string;
  suggestion: string;
  comment: string;
}

function extractJsonObject(text: string): any {
  // Handle ```json ... ``` or accidental pre/post text.
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : text;

  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Gemini returned non-JSON response");
  }
  const slice = candidate.slice(start, end + 1);
  return JSON.parse(slice);
}

export async function reviewFiles(
  files: FileDiff[],
  apiKey: string,
  lang: ReviewLanguage = "en"
): Promise<FileReviewResult[]> {
  const context = await loadContext(files.map((f) => f.name));
  const results: FileReviewResult[] = [];

  for (const file of files) {
    const prompt = buildPrompt(file.name, file.diff, context, lang);
    const raw = await geminiReview(prompt, apiKey);

    try {
      const parsed = extractJsonObject(raw) as Partial<FileReviewResult>;
      const issues = Array.isArray((parsed as any).issues) ? (parsed as any).issues : [];
      results.push({
        file: file.name,
        summary: (parsed as any).summary || "",
        verdict: (parsed as any).verdict || "APPROVE_WITH_NITS",
        issues,
        raw
      });
    } catch {
      results.push({
        file: file.name,
        summary: "",
        verdict: "APPROVE_WITH_NITS",
        issues: [],
        raw
      });
    }
  }

  return results;
}