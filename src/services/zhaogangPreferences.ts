import type { InjectionKey } from 'vue'
import type {
  ZhaogangCodeDateRange, ZhaogangCodingRole, ZhaogangPlanPageSize, ZhaogangPlanTableColumnKey,
  ZhaogangPreferences, ZhaogangStatisticsDateRange, ZhaogangWorklogDateRange, ZhaogangWorklogScope
} from '@/types/zhaogang'
import type { IterationIssueView } from '@/types/zhaogangIteration'

export const codingRoleLabels: Record<ZhaogangCodingRole, string> = {
  PRODUCT: '产品',
  BACKEND: '后端开发',
  FRONTEND: '前端开发',
  QA: '测试'
}

export const defaultTabOptions: { value: ZhaogangPreferences['defaultTab']; label: string }[] = [
  { value: 'release', label: '发布' },
  { value: 'iteration', label: '迭代' },
  { value: 'worklog', label: '工时' },
  { value: 'code', label: '代码' },
  { value: 'statistics', label: '统计' }
]

export const worklogDateRangeOptions: { value: ZhaogangWorklogDateRange; label: string }[] = [
  { value: 'week', label: '本周' },
  { value: 'lastWeek', label: '上周' },
  { value: 'month', label: '本月' },
  { value: 'lastMonth', label: '上月' }
]
export const worklogDefaultDateRangeOptions: { value: ZhaogangPreferences['defaultWorklogDateRange']; label: string }[] = [
  { value: 'byScope', label: '我的本月 / 团队本周' },
  ...worklogDateRangeOptions
]
export const codeDateRangeOptions: { value: ZhaogangCodeDateRange; label: string }[] = [
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' }
]
export const statisticsDateRangeOptions: { value: ZhaogangStatisticsDateRange; label: string }[] = [
  { value: 'THIS_WEEK', label: '本周' },
  { value: 'LAST_WEEK', label: '上周' },
  { value: 'THIS_MONTH', label: '本月' },
  { value: 'LAST_MONTH', label: '上月' }
]

export const rememberZhaogangTeamKey: InjectionKey<(page: 'worklog' | 'code', teamId: number) => void> = Symbol()

export const preferredZhaogangTeamId = (teams: { id: number }[], preferredId?: number | null) =>
  teams.find(team => team.id === preferredId)?.id ?? teams[0]?.id ?? null

export const defaultWorklogDateRangeForScope = (
  scope: ZhaogangWorklogScope,
  preference?: ZhaogangPreferences['defaultWorklogDateRange']
): ZhaogangWorklogDateRange => preference && preference !== 'byScope'
  ? preference
  : scope === 'WORKBENCH_TEAM' ? 'week' : 'month'

export const defaultIterationIssueView: IterationIssueView = 'all'
export const iterationIssueViewOptions: { value: IterationIssueView; label: string }[] = [
  { value: 'incomplete', label: '未完成项' },
  { value: 'completed', label: '已完成项' },
  { value: 'all', label: '全部' },
  { value: 'custom', label: '自定义' }
]

const storageKey = (userId: number) => `zhaogang:preferences:${userId}`
const iterationDefaultsVersion = 1
const planTableColumnKeys: ZhaogangPlanTableColumnKey[] = ['service', 'status', 'branch', 'builder', 'duration', 'startedAt']
const planPageSizes: ZhaogangPlanPageSize[] = [10, 15, 20, 50]
const storedTeamId = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null

const normalizePlanTableColumnWidths = (value: unknown): ZhaogangPreferences['planTableColumnWidths'] => {
  const widths: ZhaogangPreferences['planTableColumnWidths'] = { service: 320 }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return widths
  const storedWidths = value as Record<string, unknown>
  planTableColumnKeys.forEach((key) => {
    const width = storedWidths[key]
    if (typeof width === 'number' && Number.isFinite(width) && width >= 80 && width <= 1600) widths[key] = Math.round(width)
  })
  return widths
}

export const defaultZhaogangPreferences = (): ZhaogangPreferences => ({
  defaultTab: 'release',
  defaultWorklogScope: 'SELF',
  defaultCodeScope: 'SELF',
  defaultWorklogDateRange: 'byScope',
  defaultCodeDateRange: 'week',
  defaultStatisticsDateRange: 'THIS_MONTH',
  lastWorklogTeamId: null,
  lastCodeTeamId: null,
  releaseTab: 'all',
  planView: 'table',
  planPageSize: 15,
  planTableColumnWidths: { service: 320 },
  codingRole: null,
  autoSyncCreatedChildIssue: true,
  defaultRequirementChildType: 'SUB_TASK',
  defaultSubTaskPriority: '1',
  defaultIterationIssueView,
  defaultIterationIssueExpansion: 'collapsed'
})

export const loadZhaogangPreferences = (userId: number): ZhaogangPreferences => {
  const defaults = defaultZhaogangPreferences()
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    const value = raw ? JSON.parse(raw) as Partial<ZhaogangPreferences> & { iterationDefaultsVersion?: number } : {}
    if (raw && value.iterationDefaultsVersion !== iterationDefaultsVersion) {
      value.autoSyncCreatedChildIssue = defaults.autoSyncCreatedChildIssue
      value.iterationDefaultsVersion = iterationDefaultsVersion
      try {
        window.localStorage.setItem(storageKey(userId), JSON.stringify(value))
      } catch {
        // Continue with the migrated value when browser storage is unavailable.
      }
    }
    return {
      defaultTab: defaultTabOptions.find(option => option.value === value.defaultTab)?.value ?? defaults.defaultTab,
      defaultWorklogScope: value.defaultWorklogScope === 'WORKBENCH_TEAM' ? 'WORKBENCH_TEAM' : defaults.defaultWorklogScope,
      defaultCodeScope: value.defaultCodeScope === 'WORKBENCH_TEAM' ? 'WORKBENCH_TEAM' : defaults.defaultCodeScope,
      defaultWorklogDateRange: worklogDefaultDateRangeOptions.find(option => option.value === value.defaultWorklogDateRange)?.value
        ?? defaults.defaultWorklogDateRange,
      defaultCodeDateRange: codeDateRangeOptions.find(option => option.value === value.defaultCodeDateRange)?.value
        ?? defaults.defaultCodeDateRange,
      defaultStatisticsDateRange: statisticsDateRangeOptions.find(option => option.value === value.defaultStatisticsDateRange)?.value
        ?? defaults.defaultStatisticsDateRange,
      lastWorklogTeamId: storedTeamId(value.lastWorklogTeamId),
      lastCodeTeamId: storedTeamId(value.lastCodeTeamId),
      releaseTab: value.releaseTab === 'favorites' ? 'favorites' : defaults.releaseTab,
      planView: value.planView === 'card' ? 'card' : defaults.planView,
      planPageSize: planPageSizes.includes(value.planPageSize as ZhaogangPlanPageSize)
        ? value.planPageSize as ZhaogangPlanPageSize
        : defaults.planPageSize,
      planTableColumnWidths: normalizePlanTableColumnWidths(value.planTableColumnWidths),
      codingRole: value.codingRole === 'PRODUCT' || value.codingRole === 'BACKEND' || value.codingRole === 'FRONTEND' || value.codingRole === 'QA'
        ? value.codingRole
        : defaults.codingRole,
      autoSyncCreatedChildIssue: typeof value.autoSyncCreatedChildIssue === 'boolean'
        ? value.autoSyncCreatedChildIssue
        : defaults.autoSyncCreatedChildIssue,
      defaultRequirementChildType: value.defaultRequirementChildType === 'USER_STORY'
        ? value.defaultRequirementChildType
        : defaults.defaultRequirementChildType,
      defaultSubTaskPriority: value.defaultSubTaskPriority === '0' || value.defaultSubTaskPriority === '2' || value.defaultSubTaskPriority === '3'
        ? value.defaultSubTaskPriority
        : defaults.defaultSubTaskPriority,
      defaultIterationIssueView: iterationIssueViewOptions.find(option => option.value === value.defaultIterationIssueView)?.value
        ?? defaults.defaultIterationIssueView,
      defaultIterationIssueExpansion: value.defaultIterationIssueExpansion === 'expanded'
        ? 'expanded'
        : defaults.defaultIterationIssueExpansion
    }
  } catch {
    return defaults
  }
}

export const saveZhaogangPreferences = (
  userId: number, { codingRole: _serverRole, ...preferences }: ZhaogangPreferences, discardLegacyRole = false
) => {
  const legacyRole = discardLegacyRole ? null : loadZhaogangPreferences(userId).codingRole
  const stored = legacyRole ? { ...preferences, codingRole: legacyRole } : preferences
  window.localStorage.setItem(storageKey(userId), JSON.stringify({ ...stored, iterationDefaultsVersion }))
}

export const discardLegacyCodingRole = (userId: number) => {
  try {
    saveZhaogangPreferences(userId, loadZhaogangPreferences(userId), true)
  } catch {
    // A stale local value cannot override a role already configured on the server.
  }
}
