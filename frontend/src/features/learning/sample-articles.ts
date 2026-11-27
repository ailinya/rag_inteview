export type Article = { id: string; title: string; source: string; body: string }

export const sampleArticles: Article[] = [
  {
    id: 'rag-practices',
    title: '构建生产级 RAG 系统的关键实践',
    source: '示例资料',
    body: '## 检索策略\n\nBM25 关键词检索与向量检索可以在候选召回阶段互补。随后可使用重排序模型提升候选相关性。',
  },
  {
    id: 'hybrid',
    title: '从向量检索到混合搜索',
    source: '示例资料',
    body: '## 混合召回\n\n设计对照实验，评估稀疏检索、稠密检索与融合排序。优先跟踪召回率和引用准确性。',
  },
  {
    id: 'langgraph',
    title: 'LangGraph 中的持久化与中断恢复',
    source: '示例资料',
    body: '## 工作流恢复\n\n为每个工作流线程保存状态检查点，在人工确认后按同一线程继续运行。',
  },
  {
    id: 'prompts',
    title: '提示词设计的系统方法',
    source: '示例资料',
    body: '## 任务描述\n\n明确输入、输出格式和验证标准。选择能够代表边界条件的示例。',
  },
]
