import { Neo4jGraph, type Neo4jGraphConfig } from "@langchain/neo4j";

let graphInstance: Neo4jGraph | null = null;
let initPromise: Promise<Neo4jGraph> | null = null;

export function initKnowledgeGraph(): Promise<Neo4jGraph> {
  if (initPromise) {
    return initPromise;
  }

  const url = process.env.NEO4J_URI;
  const username = process.env.NEO4J_USERNAME;
  const password = process.env.NEO4J_PASSWORD;

  if (!url || !username || !password) {
    throw new Error(
      "NEO4J_URI, NEO4J_USERNAME, and NEO4J_PASSWORD must be defined in environment variables."
    );
  }

  const config: Neo4jGraphConfig = {
    url,
    username,
    password,
    database: process.env.NEO4J_DATABASE || "neo4j",
  };

  const promise = Neo4jGraph.initialize(config)
    .then((graph) => {
      graphInstance = graph;
      return graph;
    })
    .catch((err: unknown) => {
      initPromise = null;
      graphInstance = null;
      throw err;
    });

  initPromise = promise;
  return promise;
}

export async function queryKnowledgeGraph<
  RecordShape extends Record<string, unknown> = Record<string, unknown>,
>(
  query: string,
  params: Record<string, unknown> = {},
  mode: "READ" | "WRITE" = "WRITE"
): Promise<RecordShape[]> {
  const graph = await initKnowledgeGraph();
  return graph.query<RecordShape>(query, params, mode);
}

export async function closeKnowledgeGraph(): Promise<void> {
  initPromise = null;
  if (graphInstance) {
    const activeGraph = graphInstance;
    graphInstance = null;
    await activeGraph.close();
  }
}
