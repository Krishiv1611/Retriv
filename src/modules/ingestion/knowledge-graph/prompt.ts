/**
 * Builds the extraction prompt passed to `structuredModel.invoke(...)`
 * for converting a document chunk into Neo4j-ready nodes and relationships.
 */
export function knGraphPrompt(text: string): string {
  return `You are a knowledge graph extractor. Turn the following text into a set of structured nodes and relationships.

Rules:
1. Extract only facts explicitly stated in the text. Do not invent entities or relationships.
2. Output clean, consistent, normalized values:
   - Nodes: provide a concise, canonical \`id\` (trimmed name, e.g., "Atlas Robotics", "Nairobi, Kenya") and a singular PascalCase \`type\` (e.g., "Company", "Person", "Product", "Location", "Role", "Concept").
   - Relationships: provide \`source\`, \`target\`, and an UPPER_SNAKE_CASE \`type\` (e.g., "HEADQUARTERED_IN", "DEVELOPED_BY", "WORKS_AT", "PARTNERED_WITH").
3. Ensure every \`source\` and \`target\` value matches an exact \`id\` present in the \`nodes\` array.
4. Reuse the same \`id\` for the same entity across the chunk so downstream Neo4j MERGE operations deduplicate cleanly.
5. Keep node IDs short and free of leading/trailing whitespace or punctuation noise.
6. If the text contains no meaningful entities or relationships, return empty \`nodes\` and \`relationships\` arrays.

Text to analyze:
"""
${text}
"""`;
}