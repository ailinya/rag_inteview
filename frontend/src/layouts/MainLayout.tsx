import { CloudUploadOutlined, LogoutOutlined, MenuOutlined } from '@ant-design/icons'
import { App, Avatar, Badge, Button, Drawer, Empty, Grid, Layout, Menu, Tag, Tooltip } from 'antd'
import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '@/components/layout/brand'
import { isDemo } from '@/constants/environment'
import { sections, homePath } from '@/router/workspace-navigation'
import { useSession } from '@/stores/session-provider'
import { useWorkspaceData } from '@/features/knowledge/use-workspace-data'

export function MainLayout() {
  const { user, signOut } = useSession()
  const { message } = App.useApp()
  const { pathname } = useLocation()
  const screens = Grid.useBreakpoint()
  const [navOpen, setNavOpen] = useState(false)
  const [tasksOpen, setTasksOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const { data } = useWorkspaceData(isDemo)
  const tasks = isDemo ? data.entries.filter(entry => entry.kind === 'file' && entry.file).slice().reverse() : []
  const section = sections.find(item => item.pages.some(page => page.path === pathname))
    ?? (pathname.startsWith('/workspace/interview/') ? sections[2] : sections[0])
  const navigation = (
    <Menu mode="inline" selectedKeys={[pathname]} onClick={() => setNavOpen(false)}
      items={section.pages.map(page => ({
        key: page.path, icon: <page.icon />, label: <Link to={page.path}>{page.label}</Link>,
      }))} />
  )

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
    } catch {
      message.error('退出失败，请重试。')
      setSigningOut(false)
    }
  }

  return (
    <Layout className="workspace-layout">
      <a className="skip-link" href="#workspace-content">跳到主要内容</a>
      <header className="topbar">
        <Link className="brand-link" to={homePath}><Brand /></Link>
        <nav aria-label="业务模块" className="module-nav">
          {sections.map(item => (
            <Link key={item.key} to={item.pages[0].path}
              className={section.key === item.key ? 'active' : undefined}
              aria-current={section.key === item.key ? 'true' : undefined}>{item.label}</Link>
          ))}
        </nav>
        <div className="top-actions">
          {isDemo && <Tag color="cyan" className="demo-tag">本地体验</Tag>}
          <Badge count={tasks.length} size="small">
            <Button icon={<CloudUploadOutlined />} aria-label="上传任务" onClick={() => setTasksOpen(true)}>
              <span className="desktop-label">上传任务</span>
            </Button>
          </Badge>
          <Tooltip title={user?.name}><Avatar className="profile-avatar">{user?.name.charAt(0)}</Avatar></Tooltip>
          <Button type="text" aria-label="退出登录" icon={<LogoutOutlined />} loading={signingOut} onClick={handleSignOut} />
        </div>
      </header>
      <Layout hasSider={!!screens.lg} className="workspace-body">
        {screens.lg ? (
          <Layout.Sider width={180} theme="light" className="workspace-sidebar">
            <div className="sidebar-label">{section.label}</div>{navigation}
          </Layout.Sider>
        ) : (
          <div className="mobile-toolbar">
            <Button type="text" icon={<MenuOutlined />} onClick={() => setNavOpen(true)}>{section.label}菜单</Button>
          </div>
        )}
        <Layout.Content id="workspace-content" className="workspace-content" tabIndex={-1}>
          <Outlet />
        </Layout.Content>
      </Layout>
      <Drawer title={section.label} placement="left" open={navOpen} onClose={() => setNavOpen(false)} size={260}>
        {navigation}
      </Drawer>
      <Drawer title="上传任务" open={tasksOpen} onClose={() => setTasksOpen(false)}>
        {tasks.length ? (
          <ul className="upload-tasks">
            {tasks.map(item => <li key={item.id}><span>{item.name}</span><Tag color="success">已保存</Tag></li>)}
          </ul>
        ) : <Empty description={isDemo ? '暂无上传任务' : '上传任务服务待接入'} />}
      </Drawer>
    </Layout>
  )
}
