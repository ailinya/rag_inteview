import {
  AppstoreOutlined, CommentOutlined, FileTextOutlined, GlobalOutlined,
  PlayCircleOutlined, ReadOutlined,
} from '@ant-design/icons'

export const sections = [
  {
    key: 'library', label: '资料库',
    pages: [
      { path: '/workspace/knowledge', label: '知识库', icon: AppstoreOutlined },
      { path: '/workspace/qa', label: '智能问答', icon: CommentOutlined },
    ],
  },
  {
    key: 'collect', label: '资料采集',
    pages: [
      { path: '/workspace/collect', label: '采集', icon: GlobalOutlined },
      { path: '/workspace/articles', label: '整理', icon: FileTextOutlined },
    ],
  },
  {
    key: 'interview', label: '模拟面试',
    pages: [
      { path: '/workspace/questions', label: 'AI 出题', icon: ReadOutlined },
      { path: '/workspace/records', label: '题单与记录', icon: PlayCircleOutlined },
    ],
  },
] as const

export const homePath = sections[0].pages[0].path
