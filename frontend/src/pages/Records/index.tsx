import { Alert, Card, Empty, Modal, Segmented, Tag } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeading } from '@/components/common/page-heading'
import { isDemo } from '@/constants/environment'
import { QuestionList } from '@/features/questions/components/question-list'
import { interviewsKey, normalizeQuestionSet, questionSetsKey, sampleSet, type InterviewRecord, type QuestionSet, type StoredQuestionSet } from '@/features/questions/question-bank'
import { useStoredState } from '@/hooks/use-stored-state'

export function RecordsPage() {
  const { value: sets } = useStoredState<StoredQuestionSet[]>(questionSetsKey, [sampleSet])
  const { value: records } = useStoredState<InterviewRecord[]>(interviewsKey, [])
  const [tab, setTab] = useState<'sets' | 'records'>('sets')
  const [preview, setPreview] = useState<QuestionSet | null>(null)

  return <div className="generic-page">
    <PageHeading section="模拟面试" title="题单与记录"
      actions={isDemo && <Segmented value={tab} options={[{ label: '题单', value: 'sets' }, { label: '面试记录', value: 'records' }]}
        onChange={setTab} />} />
    {!isDemo ? <Alert showIcon title="面试记录服务待接入" /> : tab === 'sets' ? (
      <div className="card-grid">
        {sets.map(set => <Card key={set.id} title={set.title} extra={<Tag color="cyan">{set.difficulty}</Tag>}>
          <p>{set.source} · {set.questions.length} 道主问题</p>
          <div className="card-actions">
            <button className="action-link" type="button" onClick={() => setPreview(normalizeQuestionSet(set))}>查看题目</button>
            <Link className="action-link" to={`/workspace/interview/${set.id}`}>开始面试</Link>
          </div>
        </Card>)}
      </div>
    ) : records.length ? (
      <div className="card-grid">
        {records.map(record => <Card key={record.id} title={record.title}
          extra={<Tag color={record.answered === record.total ? 'success' : 'warning'}>{record.answered === record.total ? '已完成' : '提前结束'}</Tag>}>
          <p>已答 {record.answered} / {record.total} 题</p>
          <p>{new Date(record.completedAt).toLocaleString('zh-CN')}</p>
        </Card>)}
      </div>
    ) : <Empty description="暂无面试记录" />}
    <Modal open={!!preview} title={preview?.title} footer={null} onCancel={() => setPreview(null)}>
      {preview && <QuestionList questions={preview.questions} />}
    </Modal>
  </div>
}
