import {
  AIMessage,
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

// How many saved messages the agent remembers
export const MAX_HISTORY_MESSAGES = 10;
// Long answers are cut, because the history is sent again with every question
const MAX_MESSAGE_LENGTH = 1500;

function shorten(text: string): string {
  return text.length > MAX_MESSAGE_LENGTH
    ? `${text.slice(0, MAX_MESSAGE_LENGTH)}...`
    : text;
}

// Turns saved chats (oldest first) into messages for the model.
export function toHistoryMessages(chats: HistoryMessage[]): BaseMessage[] {
  const turns: HistoryMessage[] = [];

  for (const { role, content } of chats) {
    const last = turns.at(-1);
    // some providers refuse a conversation that starts with an answer
    if (!last && role === "assistant") continue;

    // or that has two messages in a row from the same side,
    // which happens when the user deletes a message
    if (last?.role === role) {
      last.content += `\n\n${shorten(content)}`;
    } else {
      turns.push({ role, content: shorten(content) });
    }
  }

  // the new question comes next, so the history has to end with an answer
  if (turns.at(-1)?.role === "user") turns.pop();

  return turns.map(({ role, content }) =>
    role === "user" ? new HumanMessage(content) : new AIMessage(content)
  );
}
