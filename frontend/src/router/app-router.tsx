import { lazy, Suspense, type ReactNode } from 'react'
import { Button, Result, Spin } from 'antd'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthLayout } from '@/layouts/AuthLayout'
import { MainLayout } from '@/layouts/MainLayout'
import { LoginPage } from '@/pages/Login'
import { useSession } from '@/stores/session-provider'
import { homePath } from './workspace-navigation'

const KnowledgePage = lazy(() => import('@/pages/Knowledge').then(m => ({ default: m.KnowledgePage })))
const QaPage = lazy(() => import('@/pages/QA').then(m => ({ default: m.QaPage })))
const CollectorPage = lazy(() => import('@/pages/Collector').then(m => ({ default: m.CollectorPage })))
const ArticlesPage = lazy(() => import('@/pages/Articles').then(m => ({ default: m.ArticlesPage })))
const QuestionsPage = lazy(() => import('@/pages/Questions').then(m => ({ default: m.QuestionsPage })))
const RecordsPage = lazy(() => import('@/pages/Records').then(m => ({ default: m.RecordsPage })))
const InterviewPage = lazy(() => import('@/pages/Interview').then(m => ({ default: m.InterviewPage })))

function LoadingScreen() {
  return <div className="loading-screen" role="status"><Spin size="large" /><span>正在加载</span></div>
}

function RequireSession({ children }: { children: ReactNode }) {
  const { user, loading } = useSession()
  const location = useLocation()
  if (loading) return <LoadingScreen />
  return user ? children : <Navigate to="/login" replace state={{ from: location }} />
}

function LoginRoute() {
  const { user, loading } = useSession()
  const { state } = useLocation()
  if (loading) return <LoadingScreen />
  return user ? <Navigate to={state?.from ?? homePath} replace /> : <LoginPage />
}

export function AppRouter() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/" element={<Navigate to={homePath} replace />} />
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginRoute />} />
        </Route>
        <Route path="/workspace" element={<RequireSession><MainLayout /></RequireSession>}>
          <Route index element={<Navigate to={homePath} replace />} />
          <Route path="knowledge" element={<KnowledgePage />} />
          <Route path="qa" element={<QaPage />} />
          <Route path="collect" element={<CollectorPage />} />
          <Route path="articles" element={<ArticlesPage />} />
          <Route path="questions" element={<QuestionsPage />} />
          <Route path="records" element={<RecordsPage />} />
          <Route path="interview/:id" element={<InterviewPage />} />
        </Route>
        <Route path="*" element={<Result status="404" title="页面未找到" extra={<Link to={homePath}><Button type="primary">返回工作台</Button></Link>} />} />
      </Routes>
    </Suspense>
  )
}
