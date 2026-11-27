import { ArrowRightOutlined } from '@ant-design/icons'
import { Alert, Button, Form, Input, Segmented } from 'antd'
import { useState } from 'react'
import { isDemo } from '@/constants/environment'
import type { Credentials } from '@/services/auth'
import { useSession } from '@/stores/session-provider'

export function LoginPage() {
  const { signIn, enterDemo, error: connectionError, refresh } = useSession()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const register = mode === 'signup'

  async function handleSubmit(values: Credentials) {
    setBusy(true)
    setError('')
    try {
      await signIn(values, register)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '操作失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-form">
      <h2>{register ? '创建个人工作空间' : '登录你的工作空间'}</h2>
      <p>继续管理资料、提问和练习。</p>
      {isDemo ? (
        <>
          <Alert showIcon title="本地体验" description="使用示例资料体验工作台。编辑内容保存在当前浏览器。" />
          <Button type="primary" size="large" block icon={<ArrowRightOutlined aria-hidden="true" />} onClick={enterDemo}>
            进入体验工作空间
          </Button>
        </>
      ) : (
        <>
          <Segmented<'login' | 'signup'> block disabled={busy} value={mode} options={[
            { label: '登录', value: 'login' }, { label: '注册', value: 'signup' },
          ]} onChange={(value) => { setMode(value); setError('') }} />
          {connectionError && <Alert type="error" showIcon title={connectionError}
            action={<Button size="small" onClick={refresh}>重试</Button>} />}
          <Form<Credentials> layout="vertical" size="large" onFinish={handleSubmit} disabled={busy}>
            {register && <Form.Item label="姓名" name="name" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={40} autoComplete="name" />
            </Form.Item>}
            <Form.Item label="用户名" name="username" rules={[
              { required: true, whitespace: true },
              ...(register ? [{ pattern: /^[a-zA-Z0-9_-]{3,40}$/, message: '请输入 3–40 位字母、数字、下划线或连字符。' }] : []),
            ]}>
              <Input prefix="@" maxLength={40} autoComplete="username" />
            </Form.Item>
            <Form.Item label="密码" name="password" rules={[
              { required: true }, ...(register ? [{ min: 8, message: '请输入至少 8 位密码。' }] : []),
            ]}>
              <Input.Password maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} />
            </Form.Item>
            {error && <Alert type="error" showIcon title={error} />}
            <Button block type="primary" htmlType="submit" loading={busy} icon={<ArrowRightOutlined aria-hidden="true" />}>
              {register ? '创建并登录' : '登录工作空间'}
            </Button>
          </Form>
        </>
      )}
    </div>
  )
}
