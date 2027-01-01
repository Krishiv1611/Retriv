import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { getUserLLM } from "@/modules/llm";
import { MIND_MAP_PROMPT } from "@/modules/rag-engine/reports/prompts";

interface MindMapNode {
  topic: string;
  children?: MindMapNode[];
}

const MindMapSchema: z.ZodType<MindMapNode> = z.lazy(() =>
  z.object({
    topic: z.string().min(1),
    children: z.array(MindMapSchema).optional(),
  })
);

function parseMindMap(text: string): string | null {
  // models sometimes add text or ```json around the JSON
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try {
    const mindMap = MindMapSchema.parse(JSON.parse(json));
    return mindMap.children?.length ? JSON.stringify(mindMap) : null;
  } catch {
    return null;
  }
}

export async function mindMapPipeline(props: {
  summary: string;
  userId: string;
}): Promise<string> {
  const { summary, userId } = props;
  const model = await getUserLLM(userId);

  // a second try is enough when the model returned broken JSON
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await model.invoke([
      new SystemMessage(MIND_MAP_PROMPT),
      new HumanMessage(summary),
    ]);
    const mindMap = parseMindMap(response.text);
    if (mindMap) return mindMap;
  }

  throw new Error("The model did not return a valid mind map.");
}
