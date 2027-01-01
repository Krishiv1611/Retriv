import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import {
  Annotation,
  END,
  Send,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { getUserLLM } from "@/modules/llm";
import {
  REPORT_PROMPTS,
  type ReportKind,
} from "@/modules/rag-engine/reports/prompts";

// About 5,000 tokens. Bigger parts mean fewer calls to the AI provider.
const PART_SIZE = 20000;
// How much text the final step can read at once
const MAX_COMBINED_SIZE = 30000;
const MAX_PARALLEL_CALLS = 3;
const MAX_COLLAPSE_ROUNDS = 3;

interface PartNote {
  index: number;
  text: string;
}

const ReportState = Annotation.Root({
  parts: Annotation<string[]>,
  // filled by many nodes at the same time, so new notes are added to the list
  partNotes: Annotation<PartNote[]>({
    reducer: (current, update) => current.concat(update),
    default: () => [],
  }),
  notes: Annotation<string[]>,
  collapseRounds: Annotation<number>,
  report: Annotation<string>,
});

type ReportStateType = typeof ReportState.State;

function totalSize(texts: string[]): number {
  return texts.reduce((size, text) => size + text.length, 0);
}

// Puts neighbouring notes together until a group is full.
function groupNotes(notes: string[]): string[] {
  const groups: string[] = [];

  for (const note of notes) {
    const last = groups.at(-1);
    if (last !== undefined && last.length + note.length <= PART_SIZE) {
      groups[groups.length - 1] = `${last}\n\n${note}`;
    } else {
      groups.push(note);
    }
  }

  return groups;
}

/**
 * Map-reduce: write notes for every part of the document, shorten the notes
 * while they are too long, then turn them into one report.
 */
export async function reportPipeline(props: {
  text: string;
  kind: ReportKind;
  userId: string;
}): Promise<string> {
  const { text, kind, userId } = props;
  const prompts = REPORT_PROMPTS[kind];
  // the notes are many small calls, only the final report needs the stronger model
  const [notesModel, reportModel] = await Promise.all([
    getUserLLM(userId),
    getUserLLM(userId, { task: "complex" }),
  ]);

  async function write(
    prompt: string,
    content: string,
    model = notesModel
  ): Promise<string> {
    const response = await model.invoke([
      new SystemMessage(prompt),
      new HumanMessage(content),
    ]);
    const result = response.text.trim();
    if (!result) throw new Error("The model returned an empty report.");
    return result;
  }

  // a short document needs no map step
  function mapParts(state: ReportStateType) {
    if (state.parts.length === 1) return "writeReport";
    return state.parts.map(
      (part, index) => new Send("writeNotes", { part, index })
    );
  }

  async function writeNotes({ part, index }: { part: string; index: number }) {
    return { partNotes: [{ index, text: await write(prompts.part, part) }] };
  }

  function collectNotes(state: ReportStateType) {
    const ordered = [...state.partNotes].sort((a, b) => a.index - b.index);
    return { notes: ordered.map((note) => note.text) };
  }

  function shouldCollapse(state: ReportStateType) {
    const isTooLong = totalSize(state.notes) > MAX_COMBINED_SIZE;
    return isTooLong && state.collapseRounds < MAX_COLLAPSE_ROUNDS
      ? "collapseNotes"
      : "writeReport";
  }

  async function collapseNotes(state: ReportStateType) {
    const groups = groupNotes(state.notes);
    const notes: string[] = [];

    for (let i = 0; i < groups.length; i += MAX_PARALLEL_CALLS) {
      const batch = groups.slice(i, i + MAX_PARALLEL_CALLS);
      notes.push(
        ...(await Promise.all(batch.map((group) => write(prompts.part, group))))
      );
    }

    return { notes, collapseRounds: state.collapseRounds + 1 };
  }

  async function writeReport(state: ReportStateType) {
    const content = (state.notes ?? state.parts).join("\n\n");
    return { report: await write(prompts.final, content, reportModel) };
  }

  const reportGraph = new StateGraph(ReportState)
    .addNode("writeNotes", writeNotes)
    .addNode("collectNotes", collectNotes)
    .addNode("collapseNotes", collapseNotes)
    .addNode("writeReport", writeReport)
    .addConditionalEdges(START, mapParts, ["writeNotes", "writeReport"])
    .addEdge("writeNotes", "collectNotes")
    .addConditionalEdges("collectNotes", shouldCollapse, [
      "collapseNotes",
      "writeReport",
    ])
    .addConditionalEdges("collapseNotes", shouldCollapse, [
      "collapseNotes",
      "writeReport",
    ])
    .addEdge("writeReport", END)
    .compile();

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: PART_SIZE,
    chunkOverlap: 0,
  });
  const parts = await splitter.splitText(text);

  const result = await reportGraph.invoke(
    { parts, collapseRounds: 0 },
    { maxConcurrency: MAX_PARALLEL_CALLS }
  );
  return result.report;
}
