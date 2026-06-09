import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { tool } from "@langchain/core/tools";
import { createAgent } from "langchain";
import { z } from "zod";

import { retrieveFrontendContext } from "./knowledge.js";
import { createChatModel } from "./model.js";

const DEFAULT_AGENT_RECURSION_LIMIT = 10;
const WRITE_TOOL_NAME_PATTERN = /(write|edit|delete|remove|create|move|rename|patch)/i;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultWorkspaceRoot = path.resolve(__dirname, "../../../..");
const workspaceRoot = path.resolve(process.env.AGENT_WORKSPACE_ROOT || defaultWorkspaceRoot);
const projectAlias = {
  "llm-server": "apps/server",
  server: "apps/server",
  "llm-web": "apps/web",
  web: "apps/web",
};

let agentPromise;
let toolsPromise;
let mcpClient;

const frontendKnowledgeTool = tool(
  async ({ question }) => {
    const context = await retrieveFrontendContext(question);

    return context || "没有从本地前端知识库中检索到相关内容。";
  },
  {
    name: "frontend_knowledge_search",
    description:
      "检索本地前端知识库，适合回答 JavaScript、TypeScript、HTML、CSS、浏览器、网络、性能优化、Vue、React、工程化、安全和可访问性问题。",
    schema: z.object({
      question: z.string().describe("用户的前端问题"),
    }),
  },
);

const packageDependencyTool = tool(
  async ({ projectName }) => {
    const normalizedProjectName = projectAlias[projectName] || projectName;
    const projectRoot = path.resolve(workspaceRoot, normalizedProjectName);
    const packageJsonPath = path.resolve(projectRoot, "package.json");

    if (!packageJsonPath.startsWith(workspaceRoot + path.sep)) {
      return "项目路径不在允许的工作区目录内，无法读取。";
    }

    const raw = await fs.readFile(packageJsonPath, "utf8");
    const pkg = JSON.parse(raw);
    const dependencies = pkg.dependencies || {};
    const devDependencies = pkg.devDependencies || {};

    return JSON.stringify(
      {
        project: projectName,
        resolvedProject: normalizedProjectName,
        packageJsonPath,
        dependencies,
        devDependencies,
      },
      null,
      2,
    );
  },
  {
    name: "package_dependency_reader",
    description:
      "读取指定本地项目 package.json 中的 dependencies 和 devDependencies。适合回答“server 有哪些依赖”“web 有哪些依赖”“查看 apps/server/package.json 依赖”等问题。",
    schema: z.object({
      projectName: z.string().describe("项目文件夹名称或路径，例如 server、web、apps/server、apps/web"),
    }),
  },
);

export async function invokeFrontendAgent(message) {
  const agent = await getFrontendAgent();
  const result = await agent.invoke(
    {
      messages: [
        {
          role: "user",
          content: message,
        },
      ],
    },
    {
      recursionLimit: Number(process.env.AGENT_RECURSION_LIMIT || DEFAULT_AGENT_RECURSION_LIMIT),
    },
  );

  return result.messages.at(-1)?.content || "";
}

export async function streamFrontendAgentFinalAnswer(message, onChunk) {
  const agent = await getFrontendAgent();
  const run = await agent.streamEvents(
    {
      messages: [
        {
          role: "user",
          content: message,
        },
      ],
    },
    {
      version: "v3",
      recursionLimit: Number(process.env.AGENT_RECURSION_LIMIT || DEFAULT_AGENT_RECURSION_LIMIT),
    },
  );
  const outputErrorPromise = run.output.then(
    () => undefined,
    (error) => error,
  );

  for await (const agentMessage of run.messages) {
    for await (const token of agentMessage.text) {
      if (token) {
        await onChunk(token);
      }
    }
  }

  const outputError = await outputErrorPromise;

  if (outputError) {
    throw outputError;
  }
}

export async function listAgentTools() {
  const tools = await getAgentTools();

  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
  }));
}

export async function closeAgentResources() {
  if (mcpClient) {
    await mcpClient.close();
    mcpClient = undefined;
    agentPromise = undefined;
    toolsPromise = undefined;
  }
}

async function getFrontendAgent() {
  if (!agentPromise) {
    agentPromise = buildFrontendAgent();
  }

  return agentPromise;
}

async function buildFrontendAgent() {
  const tools = await getAgentTools();

  return createAgent({
    model: createChatModel(),
    tools,
    systemPrompt: `
你是一个前端知识库 Agent。

你可以使用两类工具：
1. frontend_knowledge_search：检索本地前端知识库。
2. package_dependency_reader：读取本地项目 package.json 依赖。
3. filesystem MCP 工具：读取允许目录下的项目文件，用于分析项目结构、配置和源码。

行为要求：
1. 如果问题是前端概念、面试题、工程经验，优先调用 frontend_knowledge_search。
2. 如果问题是查看某个项目有哪些依赖，优先调用 package_dependency_reader，并在拿到结果后直接总结，不要继续调用其他工具。
3. 如果问题涉及当前项目文件、目录、源码实现，再调用 filesystem 工具读取文件。
3. 不要尝试创建、修改或删除文件。
4. 拿到足够信息后立即停止调用工具，并用中文给出简洁、可执行的回答。
5. 如果工具没有足够信息，要说明缺少什么，而不是编造。
`,
  });
}

async function getAgentTools() {
  if (!toolsPromise) {
    toolsPromise = buildAgentTools();
  }

  return toolsPromise;
}

async function buildAgentTools() {
  const mcpTools = await getReadOnlyFilesystemTools();

  return [frontendKnowledgeTool, packageDependencyTool, ...mcpTools];
}

async function getReadOnlyFilesystemTools() {
  try {
    const root = process.env.MCP_FILESYSTEM_ROOT || process.cwd();
    mcpClient = new MultiServerMCPClient({
      filesystem: {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-filesystem", root],
      },
    });
    const tools = await mcpClient.getTools();

    return tools.filter((tool) => !WRITE_TOOL_NAME_PATTERN.test(tool.name));
  } catch (error) {
    console.warn("Failed to load filesystem MCP tools:", getErrorMessage(error));
    return [];
  }
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
