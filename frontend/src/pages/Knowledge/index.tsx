import {
  AppstoreOutlined, ArrowRightOutlined, DownloadOutlined, FileOutlined,
  FolderOutlined, PlusOutlined, SearchOutlined, UploadOutlined,
} from '@ant-design/icons'
import { Alert, App, Breadcrumb, Button, Card, Empty, Form, Input, Modal, Space, Table, Tree, Upload } from 'antd'
import type { TreeDataNode } from 'antd'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeading } from '@/components/common/page-heading'
import { isDemo } from '@/constants/environment'
import { entriesInLocation } from '@/features/knowledge/knowledge-location'
import type { KnowledgeEntry } from '@/features/knowledge/types/knowledge'
import { useWorkspaceData } from '@/features/knowledge/use-workspace-data'
import { download } from '@/utils/download'

function folderNodes(entries: KnowledgeEntry[], libraryId: string, parentId: string | null): TreeDataNode[] {
  return entriesInLocation(entries, libraryId, parentId)
    .filter(entry => entry.kind === 'folder')
    .map(entry => ({
      key: entry.id,
      title: entry.name,
      icon: <FolderOutlined />,
      children: folderNodes(entries, libraryId, entry.id),
    }))
}

export function KnowledgePage() {
  const { data, error, loading, reload, addLibrary, updateDemo } = useWorkspaceData()
  const { message } = App.useApp()
  const [location, setLocation] = useSearchParams()
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState<'library' | 'folder' | null>(null)
  const [busy, setBusy] = useState(false)
  const [form] = Form.useForm<{ name: string }>()
  const activeFolder = data.entries.find(entry => entry.kind === 'folder' && entry.id === location.get('folder'))
  const library = data.libraries.find(item => item.id === (activeFolder?.libraryId ?? location.get('library')))
    ?? data.libraries[0]
  const parentId = activeFolder?.id ?? null
  const filtered = library ? entriesInLocation(data.entries, library.id, parentId)
    .filter(entry => entry.name.toLowerCase().includes(query.trim().toLowerCase())) : []

  const parents: KnowledgeEntry[] = []
  for (let folder = activeFolder; folder; folder = data.entries.find(entry => entry.id === folder?.parentId)) {
    parents.unshift(folder)
  }

  function navigateTo(libraryId: string, folderId?: string) {
    setQuery('')
    setLocation(folderId ? { library: libraryId, folder: folderId } : { library: libraryId })
  }

  async function handleCreate({ name }: { name: string }) {
    setBusy(true)
    try {
      if (dialog === 'library') {
        navigateTo(await addLibrary(name.trim()))
      } else if (library) {
        const folder = {
          id: crypto.randomUUID(), libraryId: library.id, parentId, name: name.trim(),
          kind: 'folder' as const, updatedAt: new Date().toISOString(),
        }
        await updateDemo(current => ({ ...current, entries: [...current.entries, folder] }))
      }
      message.success('创建成功')
      setDialog(null)
      form.resetFields()
    } catch {
      message.error('创建失败，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }

  async function handleUpload(file: File) {
    if (!library) return
    const entry: KnowledgeEntry = {
      id: crypto.randomUUID(), libraryId: library.id, parentId, name: file.name,
      kind: 'file', updatedAt: new Date().toISOString(), file,
    }
    try {
      await updateDemo(current => ({ ...current, entries: [...current.entries, entry] }))
      message.success(`已保存「${file.name}」`)
    } catch {
      message.error(`无法保存「${file.name}」，请检查浏览器存储空间。`)
    }
  }

  return (
    <div className="knowledge-layout">
      <Card className="knowledge-tree" title="知识库" extra={
        <Button aria-label="新建知识库" icon={<PlusOutlined />} onClick={() => setDialog('library')} />
      }>
        {data.libraries.length ? (
          <Tree showIcon blockNode selectedKeys={activeFolder ? [activeFolder.id] : library ? [library.id] : []}
            treeData={data.libraries.map(item => ({
              key: item.id, icon: <AppstoreOutlined />, title: item.name,
              children: folderNodes(data.entries, item.id, null),
            }))}
            onSelect={([key]) => {
              if (key === undefined) return
              const folder = data.entries.find(entry => entry.id === key)
              navigateTo(folder?.libraryId ?? String(key), folder?.id)
            }} />
        ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={loading ? '正在加载' : '暂无知识库'} />}
      </Card>
      <section className="knowledge-content">
        {error && <Alert type="error" showIcon title={error} action={<Button onClick={reload}>重试</Button>} />}
        {library && (
          <Breadcrumb items={[
            { title: <Link to={`?library=${encodeURIComponent(library.id)}`}>{library.name}</Link> },
            ...parents.map(folder => ({ title: <Link key={folder.id}
              to={`?library=${encodeURIComponent(library.id)}&folder=${encodeURIComponent(folder.id)}`}>{folder.name}</Link> })),
          ]} />
        )}
        <PageHeading section="资料库" title={activeFolder?.name ?? library?.name ?? '知识库'}
          description={library?.description || '在同一位置管理文档、视频和学习资料。'}
          actions={library && isDemo ? <Space wrap>
            <Button icon={<FolderOutlined />} onClick={() => setDialog('folder')}>新建文件夹</Button>
            <Upload multiple showUploadList={false} beforeUpload={file => { void handleUpload(file); return Upload.LIST_IGNORE }}>
              <Button type="primary" icon={<UploadOutlined />}>上传文件</Button>
            </Upload>
          </Space> : undefined} />
        {library && <Alert showIcon type="info"
          title={isDemo ? '在本地体验中，文件和文件夹保存在当前浏览器。' : '知识库已连接 Payload，文件管理服务待接入。'}
          action={<Link to="/workspace/qa">智能问答 <ArrowRightOutlined /></Link>} />}
        <Card className="file-card">
          <Input allowClear prefix={<SearchOutlined />} placeholder="搜索当前目录" aria-label="搜索当前目录"
            value={query} onChange={event => setQuery(event.target.value)} className="filter-input" />
          <Table<KnowledgeEntry> key={library?.id + '/' + (parentId ?? '')} rowKey="id" loading={loading} dataSource={filtered} pagination={{ pageSize: 10, hideOnSinglePage: true }}
            scroll={{ x: 530 }} locale={{ emptyText: query ? '没有匹配的资料' : '当前目录暂无资料' }}
            columns={[
              { title: '名称', dataIndex: 'name', render: (name, entry) => (
                <Space>
                  {entry.kind === 'folder' ? <FolderOutlined className="folder-icon" /> : <FileOutlined className="file-icon" />}
                  {entry.kind === 'folder'
                    ? <Link to={`?library=${encodeURIComponent(entry.libraryId)}&folder=${encodeURIComponent(entry.id)}`}>{name}</Link>
                    : name}
                </Space>
              ) },
              { title: '类型', dataIndex: 'kind', render: kind => kind === 'folder' ? '文件夹' : '文件' },
              { title: '更新时间', dataIndex: 'updatedAt', sorter: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
                defaultSortOrder: 'descend', render: date => new Date(date).toLocaleDateString('zh-CN') },
              { title: '操作', render: (_, entry) => entry.kind === 'file' && (
                <Button type="link" icon={<DownloadOutlined />} onClick={() => download(
                  entry.file ?? new Blob([entry.sampleText ?? ''], { type: 'text/markdown;charset=utf-8' }), entry.name,
                )}>下载</Button>
              ) },
            ]} />
        </Card>
      </section>
      <Modal open={dialog !== null} title={dialog === 'library' ? '新建知识库' : '新建文件夹'}
        okText="创建" confirmLoading={busy} onOk={() => form.submit()}
        onCancel={() => { if (!busy) { setDialog(null); form.resetFields() } }}>
        <Form form={form} layout="vertical" onFinish={handleCreate} disabled={busy}>
          <Form.Item name="name" label="名称" rules={[{ required: true, whitespace: true, message: '请输入名称。' }]}>
            <Input maxLength={80} placeholder="例如：机器学习笔记" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
