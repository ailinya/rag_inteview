import { HistoryOutlined, PlusOutlined, SendOutlined } from '@ant-design/icons'
import { Alert, App, Button, Card, Drawer, Empty, Input, Select, Space } from 'antd'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeading } from '@/components/common/page-heading'
import { isDemo } from '@/constants/environment'
import type { KnowledgeData } from '@/features/knowledge/types/knowledge'
import { useWorkspaceData } from '@/features/knowledge/use-workspace-data'
import { useStoredState } from '@/hooks/use-stored-state'

type Turn = { id: string; question: string; source?: string; excerpt?: string }
type Conversation = { id: string; libraryId: string; turns: [Turn, ...Turn[]] }

function ConversationList({ conversations, activeId, onSelect }: {
  conversations: Conversation[]
  activeId?: string
  onSelect: (id: string) => void
}) {
  if (!conversations.length) {
    return <Empty description="暂无历史会话" image={Empty.PRESENTED_IMAGE_SIMPLE} />
  }

  return (
    <ul className="chat-sessions">
      {conversations.map(({ id, turns }) => (
        <li key={id}>
          <button type="button" title={turns[0].question} aria-current={id === activeId ? 'true' : undefined}
            onClick={() => onSelect(id)}>
            {turns[0].question}
          </button>
        </li>
      ))}
    </ul>
  )
}

function ConversationPanel({ conversation, data, onAsk }: {
  conversation?: Conversation
  data: KnowledgeData
  onAsk: (libraryId: string, turn: Turn) => boolean
}) {
  const [libraryId, setLibraryId] = useState(conversation?.libraryId)
  const [question, setQuestion] = useState('')
  const turns = conversation?.turns ?? []
  const scope = data.libraries.find(library => library.id === libraryId)?.id ?? data.libraries[0]?.id

  function handleAsk() {
    const text = question.trim()
    if (!text || !scope) return
    const sources = data.entries.filter(entry => entry.libraryId === scope && entry.sampleText)
    const source = sources.find(entry => text.includes(entry.name.replace('.md', ''))
      || (/RAG|检索/i.test(text) && entry.id === 'practice'))
    if (onAsk(scope, {
      id: crypto.randomUUID(),
      question: text,
      source: source?.name,
      excerpt: source?.sampleText?.split('\n\n')[1],
    })) setQuestion('')
  }

  return (
    <Card className="chat-panel" title="对话" extra={
      <Select className="chat-scope" aria-label="资料范围" value={scope} onChange={setLibraryId}
        options={data.libraries.map(item => ({ value: item.id, label: item.name }))} />
    }>
      <Alert showIcon title="本地体验按关键词匹配示例资料。" />
      <div className="chat-history">
        {turns.length ? turns.map(turn => (
          <div className="chat-turn" key={turn.id}>
            <div className="chat-question">{turn.question}</div>
            <div className="chat-answer">
              <p>{turn.excerpt ?? '没有找到匹配的示例资料。试试问「混合检索如何工作？」。'}</p>
              {turn.source && <small>引用 · {turn.source}</small>}
            </div>
          </div>
        )) : <Empty description="输入问题开始对话" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
      </div>
      <Space.Compact block>
        <Input aria-label="问题" placeholder="例如：混合检索如何工作？" value={question} maxLength={500}
          onChange={event => setQuestion(event.target.value)} onPressEnter={handleAsk} />
        <Button type="primary" icon={<SendOutlined aria-hidden />} disabled={!question.trim() || !scope} onClick={handleAsk}>发送</Button>
      </Space.Compact>
    </Card>
  )
}

function QaWorkspace() {
  const { data } = useWorkspaceData()
  const { message } = App.useApp()
  const { value: conversations, storeValue } = useStoredState<Conversation[]>('zhiyu-demo-qa-conversations', [])
  const [params, setParams] = useSearchParams()
  const [historyOpen, setHistoryOpen] = useState(false)
  const [draftVersion, setDraftVersion] = useState(0)
  const selectedId = params.get('conversation') ?? conversations[0]?.id
  const active = conversations.find(conversation => conversation.id === selectedId)

  function handleSelect(id: string) {
    setParams({ conversation: id })
    setHistoryOpen(false)
  }

  function handleNew() {
    setDraftVersion(version => version + 1)
    handleSelect('new')
  }

  function handleAsk(libraryId: string, turn: Turn) {
    const id = active?.id ?? crypto.randomUUID()
    try {
      storeValue(current => {
        const previous = current.find(conversation => conversation.id === id)
        const turns: Conversation['turns'] = previous ? [...previous.turns, turn] : [turn]
        return [{ id, libraryId, turns }, ...current.filter(conversation => conversation.id !== id)]
      })
      if (!active) setParams({ conversation: id }, { replace: true })
      return true
    } catch {
      message.error('会话保存失败，请检查浏览器存储空间后重试。')
      return false
    }
  }

  const newButton = <Button icon={<PlusOutlined aria-hidden />} onClick={handleNew}>新对话</Button>
  const history = <ConversationList conversations={conversations} activeId={active?.id} onSelect={handleSelect} />

  return (
    <>
      <PageHeading section="资料库" title="智能问答" description="选择资料范围，查看问题与关联资料。"
        actions={<Space className="chat-mobile-actions">
          <Button icon={<HistoryOutlined aria-hidden />} onClick={() => setHistoryOpen(true)}>历史会话</Button>
          {newButton}
        </Space>} />
      <div className="chat-layout">
        <aside className="chat-sidebar" aria-label="历史会话">
          <Card title="历史会话" extra={newButton}>{history}</Card>
        </aside>
        <ConversationPanel key={active?.id ?? draftVersion} conversation={active} data={data} onAsk={handleAsk} />
      </div>
      <Drawer title="历史会话" placement="left" size={280} open={historyOpen} onClose={() => setHistoryOpen(false)}>
        {history}
      </Drawer>
    </>
  )
}

export function QaPage() {
  return (
    <div className="generic-page">
      {isDemo ? <QaWorkspace /> : (
        <>
          <PageHeading section="资料库" title="智能问答" description="选择资料范围，查看问题与关联资料。" />
          <Alert showIcon title="智能问答服务待接入" />
        </>
      )}
    </div>
  )
}
