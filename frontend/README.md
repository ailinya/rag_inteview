# 知屿前端

React 19、Ant Design、TypeScript、Vite 和 React Router。工作台包含知识库、智能问答、资料采集、文章整理、出题、题单和录音练习。

## 本地启动

使用 Node.js 22.18+ 或 24+，并安装 pnpm。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

打开 http://127.0.0.1:5173 ，点击「进入体验工作空间」。开发环境默认使用本地体验。文件和目录使用 IndexedDB，文章、题单和面试记录保存在当前浏览器。录音在面试期间可回放，退出或交卷后释放。

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm preview
```

`pnpm build` 的产物位于 `dist/`。如需预览体验模式的生产构建，使用 `pnpm build --mode development`。

## 项目结构

- `public/` 存放站点图标。
- `src/assets/styles/` 管理全局样式和响应式布局。
- `src/components/` 和 `src/layouts/` 存放共享组件、登录布局和工作台布局。
- `src/pages/` 存放路由页面。
- `src/features/` 将知识库、文章和面试的业务逻辑与页面分开。
- `src/services/` 封装 API 请求和账号服务。
- `src/router/` 配置路由、工作台导航和登录保护。
- `src/stores/` 存放会话状态。

## 连接 Payload

原 Figma Make 项目归档在 `../backend/figma-make/`。生产构建默认启用 Payload 模式，需要同源 API。将 `/api/*` 反向代理到已运行的 Payload，页面路径回退到 `index.html`，静态资源按文件直接提供。

开发联调时，在 `.env.development.local` 中设置以下配置。

```dotenv
VITE_APP_MODE=payload
VITE_API_BASE_URL=/api
API_PROXY_TARGET=http://127.0.0.1:3000
```

前端使用 Payload 的 `users` 注册、`users/login` 登录、`users/me` 会话检查和 `users/logout` 退出，并通过 `knowledge-bases` 读取与创建知识库。代理需要保留 Payload 的会话 Cookie。用户身份和记录权限由 Payload 校验。文件管理、智能问答、网页采集、文章整理和 AI 出题仍需对应的后端服务。

