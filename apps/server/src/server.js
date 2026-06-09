import { once } from "node:events";

import cors from "cors";
import dotenv from "dotenv";
import express from "express";

import {
  closeAgentResources,
  invokeFrontendAgent,
  listAgentTools,
  streamFrontendAgentFinalAnswer,
} from "./utils/agent.js";
import { createChatChain } from "./utils/model.js";
import { listKnowledgeSources, listSuggestedPrompts, retrieveFrontendContext } from "./utils/knowledge.js";

dotenv.config({ override: true });

const app = express();
const port = Number(process.env.SERVER_PORT || 3001);
const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";

app.use(
  cors({
    origin: corsOrigin,
  }),
);
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "llm-server",
  });
});

app.get("/api/knowledge/sources", (req, res) => {
  res.json({
    sources: listKnowledgeSources(),
  });
});

app.get("/api/knowledge/prompts", (req, res) => {
  res.json({
    prompts: listSuggestedPrompts(),
  });
});

app.get("/api/agent/tools", async (req, res) => {
  try {
    res.json({
      tools: await listAgentTools(),
    });
  } catch (error) {
    console.error("Agent tools request failed:", error);
    res.status(500).json({
      error: "Agent tools request failed",
      detail: getErrorMessage(error),
    });
  }
});

app.post("/api/chat", async (req, res) => {
  const message = getValidMessage(req, res);

  if (!message) {
    return;
  }

  try {
    const chain = createChatChain();
    const context = await retrieveFrontendContext(message);
    const reply = await chain.invoke({
      question: message,
      context,
    });

    res.json({
      reply,
      hasContext: Boolean(context),
    });
  } catch (error) {
    console.error("LLM request failed:", error);
    res.status(500).json({
      error: "LLM request failed",
      detail: getErrorMessage(error),
    });
  }
});

app.post("/api/chat/stream", async (req, res) => {
  const message = getValidMessage(req, res);

  if (!message) {
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.socket?.setNoDelay(true);
  res.flushHeaders?.();
  await writeSse(res, {
    type: "start",
  });

  try {
    const chain = createChatChain();
    const context = await retrieveFrontendContext(message);
    const stream = await chain.stream({
      question: message,
      context,
    });

    for await (const chunk of stream) {
      if (chunk) {
        await writeSse(res, {
          type: "chunk",
          content: String(chunk),
        });
      }
    }

    await writeSse(res, {
      type: "done",
    });
    res.end();
  } catch (error) {
    console.error("LLM stream request failed:", error);
    await writeSse(res, {
      type: "error",
      error: "LLM request failed",
      detail: getErrorMessage(error),
    });
    res.end();
  }
});

app.post("/api/agent", async (req, res) => {
  const message = getValidMessage(req, res);

  if (!message) {
    return;
  }

  try {
    const reply = await invokeFrontendAgent(message);

    res.json({
      reply,
    });
  } catch (error) {
    console.error("Agent request failed:", error);
    res.status(500).json({
      error: "Agent request failed",
      detail: getErrorMessage(error),
    });
  }
});

app.post("/api/agent/stream", async (req, res) => {
  const message = getValidMessage(req, res);

  if (!message) {
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.socket?.setNoDelay(true);
  res.flushHeaders?.();
  await writeSse(res, {
    type: "start",
  });

  try {
    await streamFrontendAgentFinalAnswer(message, async (chunk) => {
      await writeSse(res, {
        type: "chunk",
        content: String(chunk),
      });
    });

    await writeSse(res, {
      type: "done",
    });
    res.end();
  } catch (error) {
    console.error("Agent stream request failed:", error);
    await writeSse(res, {
      type: "error",
      error: "Agent request failed",
      detail: getErrorMessage(error),
    });
    res.end();
  }
});

app.listen(port, () => {
  console.log(`llm-server listening on http://localhost:${port}`);
});

process.once("SIGINT", closeAgentResources);
process.once("SIGTERM", closeAgentResources);

function getValidMessage(req, res) {
  const { message } = req.body;

  if (typeof message !== "string" || message.trim().length === 0) {
    res.status(400).json({
      error: "message is required",
    });
    return "";
  }

  if (!process.env.OPENAI_API_KEY) {
    res.status(500).json({
      error: "OPENAI_API_KEY is not configured",
    });
    return "";
  }

  return message.trim();
}

async function writeSse(res, payload) {
  const canContinue = res.write(`data: ${JSON.stringify(payload)}\n\n`);

  if (!canContinue) {
    await once(res, "drain");
  }
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
