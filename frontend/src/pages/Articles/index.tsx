import { DeleteOutlined, DownloadOutlined } from '@ant-design/icons'
import { Alert, App, Button, Card, Checkbox, Input, Modal, Segmented, Space, Table } from 'antd'
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { useSearchParams } from 'react-router-dom'
import { PageHeading } from '@/components/common/page-heading'
import { isDemo } from '@/constants/environment'
import { sampleArticles, type Article } from '@/features/learning/sample-articles'
import { useStoredState } from '@/hooks/use-stored-state'
import { download } from '@/utils/download'

export function ArticlesPage() {
  const [params] = useSearchParams()
  const { message } = App.useApp()
  const { value: articles, storeValue } = useStoredState<Article[]>('zhiyu-demo-articles', [])
  const [tab, setTab] = useState<'create' | 'saved'>('create')
  const [sources, setSources] = useState<string[]>(() => params.has('source') ? [params.get('source')!] : [])
  const [selected, setSelected] = useState<React.Key[]>([])
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<Article | null>(null)
  const [preview, setPreview] = useState(false)
  const [remove, setRemove] = useState<React.Key[]>([])

  function handleGenerate() {
    const materials = sampleArticles.filter(article => sources.includes(article.id))
    if (!materials.length) return
    setDraft({
      id: crypto.randomUUID(), title: materials.length === 1 ? materials[0].title : '学习资料整理',
      source: materials.map(article => article.title).join('、'),
      body: materials.map(article => article.body).join('\n\n---\n\n'),
    })
  }

  function handleSave() {
    if (!draft || !draft.title.trim()) return
    try {
      const saved = { ...draft, title: draft.title.trim() }
      storeValue(current => [saved, ...current.filter(article => article.id !== saved.id)])
      setDraft(null)
      setPreview(false)
      setTab('saved')
      message.success('文章已保存')
    } catch {
      message.error('文章保存失败，请检查浏览器存储空间。')
    }
  }

  function handleDelete() {
    try {
      storeValue(current => current.filter(article => !remove.includes(article.id)))
      setSelected(current => current.filter(key => !remove.includes(key)))
      setRemove([])
    } catch {
      message.error('文章删除失败，请重试。')
    }
  }

  return <div className="generic-page">
    <PageHeading section="资料采集" title="整理" description="组合资料，编辑并保存 Markdown 文章。"
      actions={isDemo && <Segmented value={tab} options={[{ label: '开始整理', value: 'create' }, { label: '所有文章', value: 'saved' }]}
        onChange={setTab} />} />
    {!isDemo ? <Alert showIcon title="文章整理服务待接入" /> : tab === 'create' ? (
      <div className="panel-grid">
        <Card title="选择素材">
          <Checkbox.Group value={sources} onChange={setSources} className="source-options"
            options={sampleArticles.map(article => ({ value: article.id, label: article.title }))} />
        </Card>
        <Card title="整理结果">
          <p>按所选素材组合 Markdown 草稿，生成后可以继续编辑与预览。</p>
          <Button type="primary" disabled={!sources.length} onClick={handleGenerate}>生成草稿</Button>
        </Card>
      </div>
    ) : <Card className="file-card">
      <div className="table-actions">
        <Input className="filter-input" aria-label="搜索文章" placeholder="搜索文章" allowClear value={query}
          onChange={event => setQuery(event.target.value)} />
        <Button danger disabled={!selected.length} onClick={() => setRemove(selected)}>删除所选</Button>
        <Button danger disabled={!articles.length} onClick={() => setRemove(articles.map(article => article.id))}>删除全部</Button>
      </div>
      <Table rowKey="id" scroll={{ x: 550 }} dataSource={articles.filter(article => article.title.toLowerCase().includes(query.toLowerCase()))}
        rowSelection={{ selectedRowKeys: selected, onChange: setSelected, preserveSelectedRowKeys: true }}
        pagination={{ hideOnSinglePage: true }} columns={[
          { title: '名称', dataIndex: 'title' },
          { title: '素材', dataIndex: 'source', ellipsis: true },
          { title: '操作', render: (_, article) => <Space>
            <Button type="link" onClick={() => setDraft(article)}>打开</Button>
            <Button type="text" danger aria-label={`删除 ${article.title}`} icon={<DeleteOutlined />}
              onClick={() => setRemove([article.id])} />
          </Space> },
        ]} />
    </Card>}
    <Modal open={!!draft} onCancel={() => { setDraft(null); setPreview(false) }} width={800} title="Markdown 编辑器"
      onOk={handleSave} okText="保存文章" okButtonProps={{ disabled: !draft?.title.trim() }}>
      {draft && <div className="editor">
        <Input aria-label="文章标题" placeholder="文章标题" maxLength={120} value={draft.title}
          onChange={event => setDraft({ ...draft, title: event.target.value })} />
        <Space>
          <Button onClick={() => setPreview(value => !value)}>{preview ? '继续编辑' : '预览'}</Button>
          <Button icon={<DownloadOutlined />} onClick={() => download(new Blob([draft.body], { type: 'text/markdown' }), `${draft.title}.md`)}>下载 Markdown</Button>
        </Space>
        {preview ? <div className="markdown-preview"><ReactMarkdown>{draft.body}</ReactMarkdown></div>
          : <Input.TextArea aria-label="Markdown 内容" rows={12} value={draft.body}
            onChange={event => setDraft({ ...draft, body: event.target.value })} />}
      </div>}
    </Modal>
    <Modal title="删除文章" open={remove.length > 0} okButtonProps={{ danger: true }}
      okText="删除" onOk={handleDelete} onCancel={() => setRemove([])}>
      确定删除所选的 {remove.length} 篇文章？
    </Modal>
  </div>
}
