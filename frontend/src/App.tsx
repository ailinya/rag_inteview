import { App as AntApp, ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { AppRouter } from '@/router/app-router'
import { SessionProvider } from '@/stores/session-provider'

export function App() {
  return (
    <ConfigProvider
      locale={zhCN}
      button={{ autoInsertSpace: false }}
      theme={{ token: {
        colorPrimary: '#087f78',
        colorInfo: '#087f78',
        colorText: '#172e3a',
        colorBgLayout: '#f3f6f7',
        colorBorderSecondary: '#e0e8ea',
        borderRadius: 10,
        fontFamily: "Inter, 'Microsoft YaHei', 'PingFang SC', system-ui, sans-serif",
      } }}
    >
      <AntApp>
        <SessionProvider><AppRouter /></SessionProvider>
      </AntApp>
    </ConfigProvider>
  )
}
