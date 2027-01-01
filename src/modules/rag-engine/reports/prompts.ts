export type ReportKind = "summary" | "studyGuide";

interface ReportPrompts {
  part: string;
  final: string;
}

const RULES =
  "Use only facts from the text. Write in the language of the text, in markdown, and return nothing else.";

export const REPORT_PROMPTS: Record<ReportKind, ReportPrompts> = {
  summary: {
    part: `Summarise this part of a longer document. Keep the main ideas, names, numbers and conclusions. ${RULES}`,
    final: `Write the final summary of a document. Start with a short overview paragraph, then cover the main themes under headings, and finish with the key takeaways as a list. Merge anything repeated. ${RULES}`,
  },
  studyGuide: {
    part: `Write study notes for this part of a longer document: key concepts, definitions, and examples. ${RULES}`,
    final: `Write the final study guide of a document. Use these sections: Key concepts, Definitions, Examples, and Review questions with short answers. Leave out a section when the text has nothing for it. Merge anything repeated. ${RULES}`,
  },
};

export const MIND_MAP_PROMPT = `Turn this summary into a mind map.

Return only JSON in this shape, without markdown:
{"topic": "Document title", "children": [{"topic": "Main idea", "children": [{"topic": "Detail"}]}]}

Rules:
- The first topic is the subject of the document.
- Use 3 to 7 main ideas with 2 to 5 details each, and at most 4 levels.
- Keep every topic under 8 words.
- Use only facts from the summary and write in its language.`;
