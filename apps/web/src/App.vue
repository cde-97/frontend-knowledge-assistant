<script setup>
import { computed, nextTick, onMounted, ref } from "vue";
import MarkdownIt from "markdown-it";

import { fetchKnowledgeSources, fetchSuggestedPrompts, streamAgentMessage, streamChatMessage } from "./api/llmClient";

const TYPE_DELAY_MS = 18;
const markdown = new MarkdownIt({
  breaks: true,
  html: false,
  linkify: true,
});
const fallbackPrompts = [
  "浏览器从输入 URL 到页面展示发生了什么？",
  "如何排查前端首屏加载很慢？",
  "TypeScript 在前端项目里的价值是什么？",
  "XSS 和 CSRF 分别怎么防御？",
];
const quickPrompts = ref([...fallbackPrompts]);

const draft = ref("");
const isSending = ref(false);
const errorMessage = ref("");
const messagesEl = ref(null);
const mode = ref("rag");
const modeMeta = computed(() => {
  if (mode.value === "agent") {
    return {
      intro:
        "Agent 工具模式已开启。你可以让我分析项目文件、查看 package.json、梳理目录结构，也可以继续提问前端知识。",
      subtitle:
        "Agent 会按需调用本地知识库或 MCP 工具，适合项目分析、文件查询和更开放的任务。",
      placeholder:
        "输入 Agent 任务，例如：查看 llm-server/package.json 中有哪些依赖",
      typing:
        "Agent 正在选择工具并组织答案...",
    };
  }

  return {
    intro:
      "你好，我是前端知识库助手。你可以问 JavaScript、TypeScript、Vue、React、浏览器、网络、CSS、性能优化、工程化、安全和项目实践，我会优先结合本地知识库回答。",
    subtitle:
      "基于本地前端资料语义检索，再调用 LLM 生成适合学习、面试和工程排查的答案。",
    placeholder:
      "输入前端问题，例如：如何排查首屏加载慢？",
    typing:
      "正在检索知识库并组织答案...",
  };
});
const messages = ref([
  {
    id: crypto.randomUUID(),
    role: "assistant",
    content: "",
    isModeIntro: true,
  },
]);
const sourceCount = ref(0);
const sourceStatus = ref("知识库加载中");

onMounted(async () => {
  try {
    const [sources, prompts] = await Promise.all([
      fetchKnowledgeSources(),
      fetchSuggestedPrompts(),
    ]);

    sourceCount.value = sources.length;
    sourceStatus.value = sources.length > 0 ? `已加载 ${sources.length} 个知识片段` : "暂无知识片段";

    if (prompts.length > 0) {
      quickPrompts.value = prompts;
    }
  } catch {
    sourceStatus.value = "知识库状态未知";
  }
});

async function submitMessage() {
  const content = draft.value.trim();

  if (!content || isSending.value) {
    return;
  }

  errorMessage.value = "";
  draft.value = "";
  messages.value.push({
    id: crypto.randomUUID(),
    role: "user",
    content,
  });

  const assistantId = crypto.randomUUID();
  messages.value.push({
    id: assistantId,
    role: "assistant",
    content: "",
  });
  const assistantIndex = messages.value.length - 1;

  await scrollToBottom();
  isSending.value = true;

  try {
    if (mode.value === "agent") {
      await streamAgentMessage(content, async (chunk) => {
        await typeChunk(assistantIndex, chunk);
      });
    } else {
      await streamChatMessage(content, async (chunk) => {
        await typeChunk(assistantIndex, chunk);
      });
    }

    if (!messages.value[assistantIndex]?.content.trim()) {
      messages.value[assistantIndex].content = "模型没有返回内容。";
    }
  } catch (error) {
    if (!messages.value[assistantIndex]?.content.trim()) {
      messages.value = messages.value.filter((message) => message.id !== assistantId);
    }

    errorMessage.value = error instanceof Error ? error.message : "请求失败，请稍后重试。";
  } finally {
    isSending.value = false;
    await scrollToBottom();
  }
}

function usePrompt(prompt) {
  if (isSending.value) {
    return;
  }

  draft.value = prompt;
}

function handleEnter(event) {
  if (event.shiftKey) {
    return;
  }

  event.preventDefault();
  submitMessage();
}

async function typeChunk(messageIndex, chunk) {
  for (const char of chunk) {
    const message = messages.value[messageIndex];

    if (!message) {
      return;
    }

    message.content += char;
    await scrollToBottom();
    await sleep(TYPE_DELAY_MS);
  }
}

async function scrollToBottom() {
  await nextTick();

  if (messagesEl.value) {
    messagesEl.value.scrollTop = messagesEl.value.scrollHeight;
  }
}

function sleep(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function renderAssistantContent(message) {
  const content = message.content || (message.isModeIntro ? modeMeta.value.intro : modeMeta.value.typing);

  return markdown.render(content);
}
</script>

<template>
  <main class="app-shell">
    <section class="chat-panel" aria-label="前端知识库助手">
      <header class="chat-header">
        <div>
          <p class="eyebrow">Frontend Knowledge Base</p>
          <h1>前端知识库助手</h1>
          <p class="subtitle">
            {{ modeMeta.subtitle }}
          </p>
        </div>
        <span class="status-pill">{{ sourceStatus }}</span>
      </header>

      <div class="prompt-bar" aria-label="推荐问题">
        <button
          v-for="prompt in quickPrompts"
          :key="prompt"
          type="button"
          :disabled="isSending"
          @click="usePrompt(prompt)"
        >
          {{ prompt }}
        </button>
      </div>

      <div class="mode-bar" aria-label="回答模式">
        <button
          type="button"
          :class="{ active: mode === 'rag' }"
          :disabled="isSending"
          @click="mode = 'rag'"
        >
          RAG 知识库
        </button>
        <button
          type="button"
          :class="{ active: mode === 'agent' }"
          :disabled="isSending"
          @click="mode = 'agent'"
        >
          Agent 工具模式
        </button>
      </div>

      <div ref="messagesEl" class="messages" aria-live="polite">
        <article
          v-for="message in messages"
          :key="message.id"
          class="message-row"
          :class="`message-row--${message.role}`"
        >
          <div class="avatar" aria-hidden="true">
            {{ message.role === "user" ? "你" : "KB" }}
          </div>
          <div class="bubble" :class="{ 'bubble--typing': isSending && !message.content }">
            <div v-if="message.role === 'assistant'" class="markdown-body" v-html="renderAssistantContent(message)" />
            <template v-else>
              {{ message.content }}
            </template>
          </div>
        </article>
      </div>

      <p v-if="errorMessage" class="error-message">
        {{ errorMessage }}
      </p>

      <form class="composer" @submit.prevent="submitMessage">
        <textarea
          v-model="draft"
          aria-label="输入前端问题"
          :placeholder="modeMeta.placeholder"
          rows="1"
          @keydown.enter="handleEnter"
        />
        <button type="submit" :disabled="!draft.trim() || isSending">
          {{ isSending ? "生成中" : "提问" }}
        </button>
      </form>
    </section>
  </main>
</template>
