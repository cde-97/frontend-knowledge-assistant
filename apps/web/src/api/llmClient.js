const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

export async function sendChatMessage(message) {
  const response = await fetch(`${apiBaseUrl}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || data.error || "Failed to call LLM service");
  }

  return data.reply || "";
}

export async function sendAgentMessage(message) {
  const response = await fetch(`${apiBaseUrl}/api/agent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || data.error || "Failed to call Agent service");
  }

  return data.reply || "";
}

export async function fetchKnowledgeSources() {
  const response = await fetch(`${apiBaseUrl}/api/knowledge/sources`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to load knowledge sources");
  }

  return data.sources || [];
}

export async function fetchSuggestedPrompts() {
  const response = await fetch(`${apiBaseUrl}/api/knowledge/prompts`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to load suggested prompts");
  }

  return data.prompts || [];
}

export async function streamChatMessage(message, onChunk) {
  const response = await fetch(`${apiBaseUrl}/api/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
  });

  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.detail || data.error || "Failed to stream LLM response");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    buffer = await handleSseBuffer(buffer, onChunk);
  }

  buffer += decoder.decode();

  if (buffer.trim()) {
    await handleSseEvent(buffer, onChunk);
  }
}

export async function streamAgentMessage(message, onChunk) {
  const response = await fetch(`${apiBaseUrl}/api/agent/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
  });

  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.detail || data.error || "Failed to stream Agent response");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    buffer = await handleSseBuffer(buffer, onChunk);
  }

  buffer += decoder.decode();

  if (buffer.trim()) {
    await handleSseEvent(buffer, onChunk);
  }
}

async function handleSseBuffer(buffer, onChunk) {
  const events = buffer.split(/\r?\n\r?\n/);
  const nextBuffer = events.pop() || "";

  for (const event of events) {
    await handleSseEvent(event, onChunk);
  }

  return nextBuffer;
}

async function handleSseEvent(event, onChunk) {
  const data = event
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");

  if (!data) {
    return;
  }

  const payload = JSON.parse(data);

  if (payload.type === "chunk") {
    await onChunk(payload.content || "");
    return;
  }

  if (payload.type === "error") {
    throw new Error(payload.detail || payload.error || "LLM stream failed");
  }
}
