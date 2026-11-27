import { Outlet } from 'react-router-dom'
import { Brand } from '@/components/layout/brand'

export function AuthLayout() {
  return (
    <main className="auth-layout">
      <section className="auth-intro">
        <Brand />
        <div className="auth-copy">
          <p className="eyebrow">个人知识工作空间</p>
          <h1>让每一份资料，<br /><em>都成为你的答案。</em></h1>
          <p>集中管理文档和视频，基于个人知识库进行智能问答，并通过模拟面试巩固学习成果。</p>
        </div>
      </section>
      <section className="auth-panel"><Outlet /></section>
    </main>
  )
}
