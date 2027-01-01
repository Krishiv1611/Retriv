# Retriv

Ask questions about your own documents and get answers with sources.

Upload PDFs, text files, Markdown or web links to a project. Retriv finds the right passages with vector search, a knowledge graph and a reranker, and an AI agent writes the answer. It can also turn a long document into a summary, a study guide or a mind map.

> **Status:** in active development. See [what's not finished yet](#whats-not-finished-yet).

## Features

- **Chat with your documents.** Answers stream in live, show their sources, and follow-up questions work.
- **Hybrid search.** Vector search (PGVector) and a knowledge graph (Neo4j) work together.
- **Query decomposition.** The agent splits each question into three searches, saves the results to temporary files, then reads them to write one answer.
- **Reranking with backups.** Cohere ranks the results. If it fails or hits its limit, a local MiniLM model takes over, and after that the original order is kept.
- **Bring your own key.** Users can add a key for Gemini, OpenAI, Anthropic, Groq or OpenRouter. Keys are encrypted with AES-256-GCM and never sent back to the browser.
- **Model routing.** Users choose one model for simple tasks and one for complex tasks. Retriv picks between them once per question.
- **Reports for long documents.** A LangGraph map-reduce pipeline writes summaries and study guides. Mind maps are made from the summary.
- **More than plain text.** Tables and images inside PDFs and web pages are searchable too.

## How it works

```mermaid
flowchart TD
  subgraph Upload
    A[PDF, text or web link] --> B[Agenda background job]
    B --> C[Chunks, tables and image descriptions]
    B --> D[Entities and relationships]
    C --> E[(PGVector)]
    C --> F[(MongoDB)]
    D --> G[(Neo4j)]
  end

  subgraph Question
    H[Question and recent messages] --> I{Simple or complex?}
    I --> J[RAG agent]
    J --> K[3 semantic searches]
    J --> L[Graph search]
    K --> M[Rerank: Cohere, then MiniLM]
    M --> P[Load the larger parent chunks]
    P --> N[Temporary files]
    L --> N
    N --> J
    J --> O[Streamed answer with sources]
  end

  E --> K
  F --> P
  G --> L
```

**Small to big:** search runs on small chunks (1,000 characters) because they match questions better. The agent then reads the larger parent chunk (4,000 characters) around each match, so it has enough context.

## Tech stack

| Part | Built with |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Context API, React Router |
| Backend | Node.js, Express 5, TypeScript |
| AI | LangChain, LangGraph, Gemini embeddings, Cohere Rerank, MiniLM (ONNX) |
| Data | MongoDB, PostgreSQL with PGVector, Neo4j, Redis |
| Background jobs | Agenda |
| Login | Google OAuth with Passport |

## Getting started

### You need

- Node.js 22
- A MongoDB database, for example [MongoDB Atlas](https://www.mongodb.com/atlas)
- A PostgreSQL database with PGVector, for example [Neon](https://neon.tech)
- A Neo4j database, for example [Neo4j Aura](https://neo4j.com/product/auradb/)
- A [Google OAuth client](https://console.cloud.google.com/apis/credentials) with this redirect URL: `http://localhost:3000/auth/google/callback`
- A [Gemini API key](https://aistudio.google.com/apikey)

Redis and Cohere are optional.

### 1. Install

```bash
git clone https://github.com/Krishiv1611/Retriv.git
cd Retriv
npm install --legacy-peer-deps
cd client
npm install
```

### 2. Add your settings

Copy `env.example` to `.env` in the main folder and fill it in. The [settings table](#settings) explains each one.

The frontend uses `http://localhost:3000` for the backend by default. To change it, copy `client/.env.example` to `client/.env`.

### 3. Start it

Backend, from the main folder:

```bash
npm run dev
```

Frontend, in a second terminal:

```bash
cd client
npm run dev
```

Open http://localhost:5173.

## Settings

| Name | Needed | What it's for |
|---|---|---|
| `MONGODB_URL` | Yes | Users, projects, chats, documents and background jobs |
| `NEON_DATABASE_URL` | Yes | PostgreSQL with PGVector |
| `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD` | Yes | Knowledge graph |
| `NEO4J_DATABASE` | No | Defaults to `neo4j` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Yes | Google login |
| `GOOGLE_API_KEY` | Yes | Embeddings, and chat during development |
| `COOKIE_KEY` | Yes | Signs login sessions. Use a long random text |
| `LLM_KEY_SECRET` | For user keys | Encrypts users' API keys. At least 32 characters. If it changes, users must enter their keys again |
| `COHERE_API_KEY` | No | Cohere reranking. Without it, MiniLM is used |
| `COHERE_RERANK_MODEL` | No | Defaults to `rerank-v5.0-pro` |
| `GEMINI_MODEL` | No | The server's own chat model. Defaults to `gemini-3.5-flash-lite` |
| `REDIS_URL` | No | User cache. The app works without Redis |
| `PORT` | No | Defaults to `3000` |
| `FRONTEND_URL` | No | Defaults to `http://localhost:5173` |
| `NODE_ENV` | In production | Set it to `production`, so users must add their own AI key and can't use the server's |

To create a random value for `COOKIE_KEY` or `LLM_KEY_SECRET`:

```bash
node -p "require('crypto').randomBytes(32).toString('hex')"
```

## Project structure

```
client/src
  api/            requests to the backend
  components/     UI components
  context/        auth, project, document and chat state
  pages/          login, projects and chat

src
  agent-collaboration/   LangGraph workflow
  middlewares/           login check and tool monitoring
  models/                MongoDB schemas
  modules/
    agents/              the RAG agent
    background-jobs/     document processing
    chat/                streaming, retries and chat memory
    controllers/         request handlers
    embeddings/          chunks, tables and images
    ingestion/           PGVector and Neo4j
    llm/                 AI providers and model routing
    rag-engine/          search, reranking and reports
    routes/              API routes
    tools/               tools the agent can use
```

## API

All routes need a login, except the two Google ones and `/auth/logout`.

| Method | Route | What it does |
|---|---|---|
| GET | `/auth/google`, `/auth/google/callback` | Log in with Google |
| GET, PATCH | `/auth/me` | Get or update the user |
| GET | `/auth/logout` | Log out |
| GET, POST | `/projects` | List or create projects |
| GET, PATCH, DELETE | `/projects/:projectId` | Get, rename or delete a project |
| POST | `/docs/pdf`, `/docs/txt-or-markdown`, `/docs/web-link` | Add a document |
| GET | `/docs/project/:projectId` | List a project's documents |
| GET, PATCH, DELETE | `/docs/:docId` | Get, rename or delete a document |
| POST | `/docs/:docId/summary`, `/study-guide`, `/visual-graph` | Create a report |
| POST | `/chat` | Ask a question. The answer is streamed |
| GET, DELETE | `/chat/project/:projectId` | Get or clear the chat history |
| DELETE | `/chat/:chatId` | Delete one message |
| GET, POST, DELETE | `/settings/llm` | Get, save or remove the user's AI key and models |
| POST | `/settings/llm/models` | List the models a key can use |

## Design choices

- **A monolith instead of microservices.** One app is easier to run, debug and deploy at this size. Each feature still has its own module.
- **One model per question.** Choosing again at every step can switch models in the middle of an answer and break it.
- **Embeddings always use one Gemini model.** Mixing embedding models would make saved documents impossible to find. Only the key changes.
- **A failed tool doesn't stop the answer.** The agent is told what went wrong and can use its other tools.

## What's not finished yet

- There are no automated tests or measured accuracy results yet.
- Deleting a project doesn't delete its documents, chats and files.
- Deleting a document doesn't remove its entities from the knowledge graph.
- Web links aren't blocked from reaching private server addresses, and there are no request limits. Fix both before running this in public.
- The Google login redirect only works on `localhost`.
- The Dockerfile covers only the backend.

## Credits

Retriv started from [Wizard Engineer's RAG agent tutorial](https://www.youtube.com/watch?v=kAd_1gJlat8), which uses microservices. I rebuilt it as a monolith and added bring-your-own-key support, model routing, backup reranking and chat memory.
