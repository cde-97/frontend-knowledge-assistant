import { StringOutputParser } from "@langchain/core/output_parsers";
import { PromptTemplate } from "@langchain/core/prompts";
import { RunnableSequence } from "@langchain/core/runnables";
import { ChatOpenAI } from "@langchain/openai";

export function createChatModel() {
  return new ChatOpenAI({
    model: process.env.OPENAI_MODEL || "deepseek-v4-pro",
    temperature: Number(process.env.OPENAI_TEMPERATURE || 0.3),
    apiKey: process.env.OPENAI_API_KEY,
    configuration: process.env.OPENAI_BASE_URL
      ? {
          baseURL: process.env.OPENAI_BASE_URL,
        }
      : undefined,
  });
}

export function createChatChain() {
  const prompt = PromptTemplate.fromTemplate(`
你是一个前端知识库助手，帮助用户学习和解决前端开发中的问题。

回答要求：
1. 优先依据「知识库片段」回答，不要编造知识库中没有的细节。
2. 如果知识库片段不足，可以补充通用前端知识，但要明确说明是补充说明。
3. 根据问题场景调整回答方式：面试题要先给结论再讲原理；工程问题要给排查步骤；代码题要给可运行示例。
4. 覆盖 HTML、CSS、JavaScript、TypeScript、Vue、React、浏览器、性能优化、工程化、网络、安全、可访问性和项目实践。
5. 使用中文回答，结构清晰，避免过长。

知识库片段：
{context}

用户问题：
{question}
`);
  const model = createChatModel();
  const outputParser = new StringOutputParser();

  return RunnableSequence.from([prompt, model, outputParser]);
}
