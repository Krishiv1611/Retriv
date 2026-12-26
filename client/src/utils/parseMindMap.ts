import type { MindElixirData, NodeObj } from 'mind-elixir'

type RawNodeType = { topic?: unknown; children?: RawNodeType[] }

// keep only the fields we need, so nothing strange from the ai reaches the page
function cleanNode(node: RawNodeType, id: string): NodeObj {
  return {
    id,
    topic: String(node.topic ?? ''),
    children: (node.children ?? []).map((child, index) => cleanNode(child, `${id}-${index}`)),
  }
}

// the ai returns a JSON string, sometimes wrapped inside ```json ```
export function parseMindMap(content: string): MindElixirData | null {
  try {
    const json = JSON.parse(content.replace(/^\s*```(?:json)?|```\s*$/g, ''))
    const root = json.nodeData ?? json
    return root.topic ? { nodeData: cleanNode(root, 'root') } : null
  } catch {
    return null
  }
}
