import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Document } from "@langchain/core/documents";
import { MemoryVectorStore } from "@langchain/classic/vectorstores/memory";
import { OllamaEmbeddings } from "@langchain/ollama";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const knowledgeDir = path.resolve(__dirname, "../../../..", "knowledge");
const DEFAULT_RETRIEVAL_K = 4;
const DEFAULT_PROMPT_LIMIT = 8;

let vectorStorePromise;

export async function retrieveFrontendContext(question) {
  const vectorStore = await getVectorStore();
  const k = Number(process.env.RETRIEVAL_K || DEFAULT_RETRIEVAL_K);
  const docs = await vectorStore.similaritySearch(question, k);

  return formatDocuments(docs);
}

export function listKnowledgeSources() {
  return getMarkdownFiles().flatMap((file) => {
    const filePath = path.join(knowledgeDir, file);
    const markdown = fs.readFileSync(filePath, "utf8");
    const headings = [...markdown.matchAll(/^###\s+(.+)$/gm)].map((match) => match[1].trim());

    if (headings.length === 0) {
      return [
        {
          title: file,
          source: file,
        },
      ];
    }

    return headings.map((title) => ({
      title,
      source: file,
    }));
  });
}

export function listSuggestedPrompts() {
  const limit = Number(process.env.SUGGESTED_PROMPT_LIMIT || DEFAULT_PROMPT_LIMIT);

  return listKnowledgeSources()
    .map((source) => normalizePromptTitle(source.title))
    .filter(Boolean)
    .slice(0, limit);
}

function getVectorStore() {
  if (!vectorStorePromise) {
    vectorStorePromise = buildVectorStore();
  }

  return vectorStorePromise;
}

async function buildVectorStore() {
  const documents = loadKnowledgeDocuments();
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: Number(process.env.CHUNK_SIZE || 700),
    chunkOverlap: Number(process.env.CHUNK_OVERLAP || 120),
  });
  const splitDocs = await splitter.splitDocuments(documents);
  const embeddings = new OllamaEmbeddings({
    model: process.env.EMBEDDING_MODEL || "embeddinggemma",
    configuration: process.env.EMBEDDING_BASE_URL
      ? {
          baseURL: process.env.EMBEDDING_BASE_URL,
        }
      : undefined,
  });

  return MemoryVectorStore.fromDocuments(splitDocs, embeddings);
}

function loadKnowledgeDocuments() {
  return getMarkdownFiles().map((file) => {
    const filePath = path.join(knowledgeDir, file);
    const pageContent = fs.readFileSync(filePath, "utf8");

    return new Document({
      pageContent,
      metadata: {
        source: file,
      },
    });
  });
}

function getMarkdownFiles() {
  if (!fs.existsSync(knowledgeDir)) {
    return [];
  }

  return fs
    .readdirSync(knowledgeDir)
    .filter((file) => file.endsWith(".md"))
    .sort();
}

function formatDocuments(docs) {
  return docs
    .map((doc, index) => {
      const source = doc.metadata?.source || "unknown";

      return `片段 ${index + 1}，来源：${source}\n${doc.pageContent.trim()}`;
    })
    .join("\n\n---\n\n");
}

function normalizePromptTitle(title) {
  return title.replace(/^\d+[.、]\s*/, "").trim();
}
