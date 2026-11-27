export const questionTypeLabels = { 'short-answer': '简答题', 'single-choice': '单选题' } as const
export type QuestionType = keyof typeof questionTypeLabels

export type Question =
  | { type: 'short-answer'; prompt: string }
  | { type: 'single-choice'; prompt: string; options: readonly string[] }

export type QuestionSet = {
  id: string
  title: string
  source: string
  difficulty: '基础' | '进阶' | '挑战'
  questions: Question[]
}

export type StoredQuestionSet = Omit<QuestionSet, 'questions'> & { questions: (Question | string)[] }

export type InterviewRecord = { id: string; title: string; answered: number; total: number; completedAt: string }

export const questionSetsKey = 'zhiyu-demo-question-sets'
export const interviewsKey = 'zhiyu-demo-interviews'

const shortAnswerPrompts = [
  '请说明混合检索的工作原理，以及它相比单一向量检索的优势。',
  '设计文档切分策略时，需要权衡哪些因素？',
  '如果检索结果相关，但最终回答仍不准确，你会如何排查？',
  '请说明重排序在检索链路中的作用，以及如何评估它的效果。',
  '如何为一个企业级 RAG 应用建立持续评估机制？',
  '在同一套系统中，如何兼顾召回率、响应时间和推理成本？',
  '设计一个测试用例，验证系统能正确处理资料不足的问题。',
  '如果数据源发生变化，该如何更新索引并验证服务质量？',
]

const singleChoiceQuestions: Question[] = [
  {
    type: 'single-choice',
    prompt: '混合检索通常组合哪两种检索方式？',
    options: ['缓存查询与全文下载', '关键词检索与向量检索', '文件解压与索引重建', '问题分类与答案翻译'],
  },
  {
    type: 'single-choice',
    prompt: '对结构清晰的长文档进行切分时，哪种方法更有利于保留语义？',
    options: ['每句话都独立切分', '按章节与段落边界切分', '随机划分段落', '仅切分文档标题'],
  },
  {
    type: 'single-choice',
    prompt: '重排序通常发生在检索链路的哪个阶段？',
    options: ['文档采集前', '生成答案后', '取得候选结果后、生成答案前', '建立原始文件目录时'],
  },
  {
    type: 'single-choice',
    prompt: '衡量相关文档是否被前 K 条检索结果覆盖，优先使用哪个指标？',
    options: ['页面加载时间', '词汇表大小', '响应长度', 'Recall@K'],
  },
  {
    type: 'single-choice',
    prompt: '当检索资料不足以回答问题时，系统应优先怎么做？',
    options: ['提示证据不足，并说明缺少什么信息', '给出最常见的答案', '隐藏所有引用', '使用任意文档补齐答案'],
  },
  {
    type: 'single-choice',
    prompt: '希望验证生成答案是否忠实于引用资料，哪种评估最直接？',
    options: ['统计回答的字符数', '检查答案中的陈述能否由引用原文支持', '比较索引文件的大小', '统计使用的模型数量'],
  },
  {
    type: 'single-choice',
    prompt: '源文档更新后，要让检索结果及时反映变化，优先处理什么？',
    options: ['增加回答字数上限', '调整页面排序', '更新受影响的分块与索引', '清空全部历史会话'],
  },
  {
    type: 'single-choice',
    prompt: '检索效果稳定但延迟过高，哪项操作能优先帮助定位瓶颈？',
    options: ['分别测量召回、重排序和生成的耗时', '将全部文档合并为一条记录', '扩大生成模型的输出限制', '关闭应用日志'],
  },
]

function shortAnswer(prompt: string): Question {
  return { type: 'short-answer', prompt }
}

const questionBanks: Record<QuestionType, Question[]> = {
  'short-answer': shortAnswerPrompts.map(shortAnswer),
  'single-choice': singleChoiceQuestions,
}

export const sampleSet: QuestionSet = {
  id: 'rag', title: 'RAG 系统设计专项面试', source: 'AI 学习资料', difficulty: '进阶',
  questions: questionBanks['short-answer'].slice(0, 5),
}

export function normalizeQuestionSet(set: StoredQuestionSet): QuestionSet {
  return { ...set, questions: set.questions.map(question => typeof question === 'string' ? shortAnswer(question) : question) }
}

export function selectSampleQuestions(count: number, difficulty: QuestionSet['difficulty'], types: readonly QuestionType[]) {
  const offset = { 基础: 0, 进阶: 2, 挑战: 4 }[difficulty]
  const selectedTypes = (Object.keys(questionTypeLabels) as QuestionType[]).filter(type => types.includes(type))
  if (!selectedTypes.length) return []

  return Array.from({ length: count }, (_, index) => {
    const bank = questionBanks[selectedTypes[index % selectedTypes.length]]
    const position = offset + Math.floor(index / selectedTypes.length)
    return bank[position % bank.length]
  })
}
