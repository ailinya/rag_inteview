import { ReadOutlined } from '@ant-design/icons'
import { Alert, App, Button, Card, Checkbox, Form, Input, InputNumber, Segmented, Select, Tag } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeading } from '@/components/common/page-heading'
import { isDemo } from '@/constants/environment'
import { useWorkspaceData } from '@/features/knowledge/use-workspace-data'
import { QuestionList } from '@/features/questions/components/question-list'
import {
  questionSetsKey, questionTypeLabels, sampleSet, selectSampleQuestions,
  type QuestionSet, type QuestionType, type StoredQuestionSet,
} from '@/features/questions/question-bank'
import { useStoredState } from '@/hooks/use-stored-state'

type Settings = {
  type: 'knowledge' | 'article' | 'web' | 'video'
  source: string
  questionTypes: QuestionType[]
  count: number
  difficulty: QuestionSet['difficulty']
  context?: string
}

export function QuestionsPage() {
  const { data } = useWorkspaceData(isDemo)
  const { message } = App.useApp()
  const { storeValue } = useStoredState<StoredQuestionSet[]>(questionSetsKey, [sampleSet])
  const [form] = Form.useForm<Settings>()
  const type = Form.useWatch('type', form) ?? 'knowledge'
  const [generated, setGenerated] = useState<QuestionSet>()

  function handleGenerate(settings: Settings) {
    const source = settings.type === 'knowledge'
      ? data.libraries.find(library => library.id === settings.source)?.name ?? settings.source
      : settings.source.trim()
    const set = {
      id: crypto.randomUUID(), title: settings.context?.trim() || `${source} · 面试练习`,
      source, difficulty: settings.difficulty,
      questions: selectSampleQuestions(settings.count, settings.difficulty, settings.questionTypes),
    }
    try {
      storeValue(current => [set, ...current])
      setGenerated(set)
      message.success('题单已保存')
    } catch {
      message.error('题单保存失败，请检查浏览器存储空间。')
    }
  }

  return <div className="generic-page">
    <PageHeading section="模拟面试" title="AI 出题" description="配置资料范围、题型、题目数量与难度，开始面试练习。" />
    {!isDemo ? <Alert showIcon title="AI 出题和面试记录服务待接入" /> : <>
      <Alert showIcon title="本地体验从示例题库中抽取题目。" />
      <div className="panel-grid">
        <Card title="出题设置">
          <Form form={form} layout="vertical" initialValues={{
            type: 'knowledge', questionTypes: ['short-answer'], count: 5, difficulty: '进阶',
          }}
            onFinish={handleGenerate}>
            <Form.Item label="来源类型" name="type">
              <Select onChange={() => form.resetFields(['source'])} options={[
                { value: 'knowledge', label: '知识库' }, { value: 'article', label: '单篇资料' },
                { value: 'web', label: '网页链接' }, { value: 'video', label: '视频' },
              ]} />
            </Form.Item>
            <Form.Item label="资料范围" name="source" rules={[
              { required: true, whitespace: true, message: '请选择或输入资料范围。' },
              ...(type === 'web' ? [{ type: 'url' as const, message: '请输入有效的网页链接。' }] : []),
            ]}>
              {type === 'knowledge'
                ? <Select placeholder="选择知识库" options={data.libraries.map(item => ({ label: item.name, value: item.id }))} />
                : <Input placeholder={type === 'web' ? 'https://example.com/article' : '输入资料名称'} maxLength={200} />}
            </Form.Item>
            <Form.Item label="面试背景" name="context">
              <Input placeholder="例如：AI 应用开发岗位" maxLength={80} />
            </Form.Item>
            <Form.Item label="问题类型" name="questionTypes"
              rules={[{ type: 'array', required: true, min: 1, message: '请至少选择一种题型。' }]}>
              <Checkbox.Group options={Object.entries(questionTypeLabels).map(([value, label]) => ({ value, label }))} />
            </Form.Item>
            <Form.Item label="主问题数量" name="count" dependencies={['questionTypes']} rules={[
              { required: true },
              { type: 'integer', min: 1, max: 8 },
              ({ getFieldValue }) => ({
                validator: (_, count: number | undefined) => (count === 1 && getFieldValue('questionTypes')?.length === 2)
                  ? Promise.reject(new Error('选择两种题型时，主问题数量至少为 2。'))
                  : Promise.resolve(),
              }),
            ]}>
              <InputNumber min={1} max={8} precision={0} />
            </Form.Item>
            <Form.Item label="难度" name="difficulty"><Segmented options={['基础', '进阶', '挑战']} /></Form.Item>
            <Button htmlType="submit" type="primary" icon={<ReadOutlined />}>生成题单</Button>
          </Form>
        </Card>
        <Card title="题单预览">
          {generated ? <>
            <Tag color="success">已保存</Tag>
            <h3>{generated.title}</h3>
            <p>{generated.source} · {generated.difficulty} · {generated.questions.length} 题</p>
            <QuestionList questions={generated.questions} />
            <Link className="action-link" to={`/workspace/interview/${generated.id}`}>开始面试</Link>
          </> : <p>生成后可以在这里查看题目，也可以在题单与记录中打开。</p>}
        </Card>
      </div>
    </>}
  </div>
}
