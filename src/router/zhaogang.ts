import type { RouteRecordRaw } from 'vue-router'
import { devHubBrand } from '@/utils/devHubBrand'

const zhaogangRoute: RouteRecordRaw = {
  path: '/zhaogang',
  name: '找钢工作台',
  component: () => import('@/views/zhaogang/ZhaogangWorkbench.vue'),
  meta: {
    public: true,
    title: devHubBrand.tabTitle
  },
  children: [
    {
      path: 'teams',
      name: '找钢团队',
      component: () => import('@/views/zhaogang/team/ZhaogangTeamView.vue'),
      meta: { public: true, title: '团队', zhaogangView: 'team', workbenchContentPadding: 'none' }
    },
    {
      path: 'invitations/:inviteCode',
      name: '找钢团队邀请',
      component: () => import('@/views/zhaogang/team/ZhaogangInvitationView.vue'),
      meta: { public: true, title: '团队邀请', zhaogangView: 'team' }
    },
    {
      path: 'iterations',
      name: '找钢团队迭代',
      component: () => import('@/views/zhaogang/iteration/ZhaogangIterationListView.vue'),
      meta: { public: true, title: '团队迭代', zhaogangView: 'iteration', workbenchContentPadding: 'none' }
    },
    {
      path: 'iterations/:iterationId',
      name: '找钢团队迭代详情',
      component: () => import('@/views/zhaogang/iteration/ZhaogangIterationDetailView.vue'),
      meta: { public: true, title: '迭代详情', zhaogangView: 'iteration' }
    },
    {
      path: 'code',
      name: '找钢代码入口',
      component: () => import('@/views/zhaogang/ZhaogangEmptyRoute.vue'),
      meta: { public: true, title: '代码', zhaogangView: 'code' }
    },
    {
      path: 'code/mine',
      name: '找钢我的代码',
      component: () => import('@/views/zhaogang/code/ZhaogangCodeMineView.vue'),
      meta: { public: true, title: '我的代码', zhaogangView: 'code', workbenchContentPadding: 'none' }
    },
    {
      path: 'code/team',
      name: '找钢团队代码',
      component: () => import('@/views/zhaogang/code/ZhaogangCodeTeamView.vue'),
      meta: { public: true, title: '团队代码', zhaogangView: 'code', workbenchContentPadding: 'none' }
    },
    {
      path: 'worklogs',
      name: '找钢工时',
      component: () => import('@/views/zhaogang/ZhaogangEmptyRoute.vue'),
      meta: { public: true, title: '工时', zhaogangView: 'worklog', workbenchContentPadding: 'none' }
    },
    {
      path: 'statistics',
      name: 'Dev Hub 全员统计',
      component: () => import('@/views/zhaogang/statistics/ZhaogangStatisticsView.vue'),
      meta: { public: true, title: '全员统计', zhaogangView: 'statistics', workbenchContentPadding: 'none' }
    },
    {
      path: 'calendar',
      name: '找钢日历',
      component: () => import('@/views/zhaogang/calendar/ZhaogangCalendarView.vue'),
      meta: { public: true, title: '工作日历', zhaogangView: 'calendar', workbenchContentPadding: 'none' }
    },
    {
      path: 'services',
      name: '找钢 K8s',
      component: () => import('@/views/zhaogang/service/ZhaogangServiceView.vue'),
      meta: { public: true, title: 'K8s', zhaogangView: 'services', workbenchContentPadding: 'bottom-only' }
    },
    {
      path: 'services/install',
      name: '找钢服务使用教程',
      redirect: '/zhaogang/settings?section=agent',
      meta: { public: true, title: 'Agent 使用教程', zhaogangView: 'settings' }
    },
    {
      path: 'settings/agent-guide',
      name: '找钢 Agent 使用教程',
      component: () => import('@/views/zhaogang/settings/ZhaogangAgentGuideView.vue'),
      meta: { public: true, title: 'Agent 使用教程', zhaogangView: 'settings' }
    },
    {
      path: 'skills/:skillId?',
      name: '找钢 Skills',
      component: () => import('@/views/zhaogang/skills/ZhaogangSkillsView.vue'),
      meta: { public: true, title: 'Skills', zhaogangView: 'skills' }
    },
    {
      path: 'settings',
      name: '找钢工作台设置',
      component: () => import('@/views/zhaogang/ZhaogangEmptyRoute.vue'),
      meta: { public: true, title: '设置', zhaogangView: 'settings', workbenchContentPadding: 'bottom-only' }
    },
    {
      path: ':pathMatch(.*)*',
      redirect: '/zhaogang'
    }
  ]
}

export default zhaogangRoute
