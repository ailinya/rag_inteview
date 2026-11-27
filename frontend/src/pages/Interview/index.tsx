import { AudioOutlined, StopOutlined } from '@ant-design/icons'
import { Alert, App, Button, Card, Modal, Progress, Radio, Result, Space, Tag } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeading } from '@/components/common/page-heading'
import { isDemo } from '@/constants/environment'
import {
  interviewsKey, normalizeQuestionSet, questionSetsKey, questionTypeLabels, sampleSet,
  type InterviewRecord, type QuestionSet, type StoredQuestionSet,
} from '@/features/questions/question-bank'
import { useAudioRecorder } from '@/features/questions/use-audio-recorder'
import { useStoredState } from '@/hooks/use-stored-state'

function InterviewSession({ set }: { set: QuestionSet }) {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { storeValue } = useStoredState<InterviewRecord[]>(interviewsKey, [])
  const { state, clip, error, start, stop, reset } = useAudioRecorder()
  const [current, setCurrent] = useState(0)
  const [answers, setAnswers] = useState<Record<number, Blob | string>>({})
  const [selectedOption, setSelectedOption] = useState<string>()
  const [audioUrl, setAudioUrl] = useState('')
  const [dialog, setDialog] = useState<'finish' | 'exit' | null>(null)
  const question = set.questions[current]
  const answer = answers[current]
  const submittedOption = typeof answer === 'string' ? answer : undefined
  const choice = selectedOption ?? submittedOption
  const playback = clip ?? (answer instanceof Blob ? answer : undefined)
  const busy = state !== 'idle'
  const answered = Object.keys(answers).length

  useEffect(() => {
    if (!playback) { setAudioUrl(''); return }
    const url = URL.createObjectURL(playback)
    setAudioUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [playback])

  function handleFinish() {
    try {
      storeValue(records => [{
        id: crypto.randomUUID(), title: set.title, answered, total: set.questions.length, completedAt: new Date().toISOString(),
      }, ...records])
      navigate('/workspace/records')
    } catch {
      message.error('面试记录保存失败。')
    }
  }

  function goToQuestion(index: number) {
    reset()
    setSelectedOption(undefined)
    setCurrent(index)
  }

  function handleSubmitAnswer(value: string | Blob | undefined) {
    if (!value) return
    setAnswers(previous => ({ ...previous, [current]: value }))
    if (value instanceof Blob) reset()
  }

  const submitted = answer && <Tag color="success">已提交</Tag>

  return <div className="generic-page">
    <PageHeading section="模拟面试" title={set.title} description={`${set.source} · ${set.difficulty}`}
      actions={<Button onClick={() => setDialog('exit')}>退出面试</Button>} />
    <Progress percent={Math.round((current + 1) * 100 / set.questions.length)} format={() => `${current + 1} / ${set.questions.length}`} />
    <div className="panel-grid interview-grid">
      <Card title={`主问题 ${current + 1}`} extra={<Tag>{questionTypeLabels[question.type]}</Tag>}>
        <h2>{question.prompt}</h2>
      </Card>
      {question.type === 'single-choice' ? (
        <Card title="选择答案">
          <Space orientation="vertical" size="middle">
            <Radio.Group orientation="vertical" aria-label="选择答案" value={choice}
              onChange={event => setSelectedOption(event.target.value)}
              options={question.options.map((option, index) => ({
                value: option, label: `${String.fromCharCode(65 + index)}. ${option}`,
              }))} />
            <Space wrap>
              <Button type="primary" disabled={!choice || choice === submittedOption}
                onClick={() => handleSubmitAnswer(choice)}>提交回答</Button>
              {submitted}
            </Space>
          </Space>
        </Card>
      ) : (
        <Card title="录音作答">
          {error && <Alert type="error" showIcon title={error} />}
          <p>录音可在本次面试中回放。交卷时保存作答进度。</p>
          {!busy && audioUrl && <audio key={audioUrl} controls src={audioUrl} aria-label="回答录音" />}
          <Space wrap>
            {state === 'recording'
              ? <Button danger icon={<StopOutlined />} onClick={stop}>停止录音</Button>
              : <Button loading={busy} icon={<AudioOutlined />} onClick={() => void start()}>{playback ? '重录' : '开始录音'}</Button>}
            <Button type="primary" disabled={busy || !clip} onClick={() => handleSubmitAnswer(clip)}>提交回答</Button>
            {submitted}
          </Space>
        </Card>
      )}
    </div>
    <div className="table-actions">
      <Button disabled={current === 0 || busy} onClick={() => goToQuestion(current - 1)}>上一题</Button>
      <Button disabled={!answers[current] || busy} type="primary" onClick={() =>
        current === set.questions.length - 1 ? setDialog('finish') : goToQuestion(current + 1)}>
        {current === set.questions.length - 1 ? '完成面试' : '下一题'}
      </Button>
      <Button disabled={busy} onClick={() => setDialog('finish')}>交卷</Button>
    </div>
    <Modal open={dialog !== null} title={dialog === 'finish' ? '确认交卷' : '退出面试'}
      okText={dialog === 'finish' ? '交卷' : '退出'} onCancel={() => setDialog(null)}
      onOk={dialog === 'finish' ? handleFinish : () => navigate('/workspace/records')}>
      {dialog === 'finish' ? `已提交 ${answered} / ${set.questions.length} 题。` : '本次面试的录音与进度将被清除。'}
    </Modal>
  </div>
}

export function InterviewPage() {
  const { id } = useParams()
  const { value: sets } = useStoredState<StoredQuestionSet[]>(questionSetsKey, [sampleSet])
  const set = isDemo ? sets.find(item => item.id === id) : undefined
  if (!set) return <Result status="404" title="题单不可用" extra={<Link to="/workspace/records">返回题单与记录</Link>} />
  return <InterviewSession key={set.id} set={normalizeQuestionSet(set)} />
}
