# Frontend Knowledge Assistant

前端知识库助手，基于 Vue 3、Node.js、LangChain.js 实现 RAG 知识库问答，并提供 Agent 工具模式和 SSE 流式输出。

## 项目结构

```text
frontend-knowledge-assistant/
├─ apps/
│  ├─ web/       # Vue 3 前端
│  └─ server/    # Node.js + LangChain.js 后端
├─ knowledge/    # Markdown 知识库
├─ package.json
└─ README.md
```

## 功能

- Markdown 文档知识库
- 文本切分
- Ollama Embedding 向量化
- MemoryVectorStore 相似度检索
- Prompt 拼接和模型回答
- SSE 流式输出
- Markdown 答案渲染
- Agent 工具模式
- MCP 文件系统工具接入

## 启动

先安装前后端依赖：

```bash
npm run install:all
```

启动后端：

```bash
npm run dev:server
```

启动前端：

```bash
npm run dev:web
```

默认地址：

```text
Web: http://localhost:5173
Server: http://localhost:3001
```

## 环境变量

后端环境变量位于：

```text
apps/server/.env
```

可参考：

```text
apps/server/.env.example
```
