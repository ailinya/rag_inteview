import { SearchOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Empty, Input, Modal } from 'antd'
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link } from 'react-router-dom'
import { PageHeading } from '@/components/common/page-heading'
import { isDemo } from '@/constants/environment'
import { sampleArticles, type Article } from '@/features/learning/sample-articles'

export function CollectorPage() {
  const [search, setSearch] = useState('')
  const [keyword, setKeyword] = useState('')
  const [preview, setPreview] = useState<Article | null>(null)
  const results = sampleArticles.filter(article => `${article.title} ${article.body}`.toLowerCase().includes(keyword))
  return <div className="generic-page">
    <PageHeading section="资料采集" title="采集" description="查找相关素材，再将选中的文章用于整理。" />
    {!isDemo ? <Alert showIcon title="网页采集服务待接入" /> : <>
      <Alert showIcon title="本地体验可搜索和预览示例文章。" />
      <Input.Search className="collector-search" size="large" enterButton="开始搜索" prefix={<SearchOutlined />}
        placeholder="例如：RAG 或 LangGraph" aria-label="搜索采集素材" value={search}
        onChange={event => setSearch(event.target.value)} onSearch={value => setKeyword(value.trim().toLowerCase())} />
      <h2 className="section-heading">已采集文章</h2>
      {results.length ? <div className="card-grid">
        {results.map(article => <Card key={article.id} title={article.title} extra={article.source}>
          <p>{article.body.split('\n\n')[1]}</p>
          <div className="card-actions">
            <Button onClick={() => setPreview(article)}>预览</Button>
            <Link className="action-link" to={`/workspace/articles?source=${article.id}`}>整理</Link>
          </div>
        </Card>)}
      </div> : <Empty description="没有匹配的素材" />}
    </>}
    <Modal open={preview !== null} title={preview?.title} footer={null} onCancel={() => setPreview(null)}>
      {preview && <ReactMarkdown>{preview.body}</ReactMarkdown>}
    </Modal>
  </div>
}
