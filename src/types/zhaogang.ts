import type { IterationIssueView, TeamIterationIssuePriority, TeamIterationRequirementChildType, TeamIterationRole } from './zhaogangIteration'
import type { ZhaogangCodeStatsRangeOption } from './zhaogangCodeStats'
import type { StatisticsRangeKind } from './zhaogangStatistics'

export type ZhaogangCodingRole = TeamIterationRole

export interface ZhaogangRolePreference {
  codingRole: ZhaogangCodingRole | null
  roleConfigured: boolean
}

export interface ZhaogangSessionStatus {
  connected: boolean
  userId: number
  userName: string
  avatar: string
  team: string
  tokenHint: string
  tokenRotationRequired: boolean
  warnings: string[]
  rolePreference: ZhaogangRolePreference
}

export interface ZhaogangTokenValue {
  token: string
}

export interface ZhaogangAgentTokenStatus {
  configured: boolean
  tokenHint: string
  createdAt: string | null
  lastUsedAt: string | null
}

export interface ZhaogangAgentTokenCreated {
  token: string
  status: ZhaogangAgentTokenStatus
}

export type ZhaogangPlanTableColumnKey = 'service' | 'status' | 'branch' | 'builder' | 'duration' | 'startedAt'
export type ZhaogangPlanPageSize = 10 | 15 | 20 | 50
export type ZhaogangWorklogDateRange = 'week' | 'lastWeek' | 'month' | 'lastMonth'
export type ZhaogangCodeDateRange = Extract<ZhaogangCodeStatsRangeOption, 'week' | 'month'>
export type ZhaogangStatisticsDateRange = Exclude<StatisticsRangeKind, 'THIS_QUARTER' | 'CUSTOM'>

export interface ZhaogangPreferences {
  defaultTab: 'release' | 'iteration' | 'worklog' | 'code' | 'statistics'
  defaultWorklogScope: ZhaogangWorklogScope
  defaultCodeScope: ZhaogangWorklogScope
  defaultWorklogDateRange: ZhaogangWorklogDateRange | 'byScope'
  defaultCodeDateRange: ZhaogangCodeDateRange
  defaultStatisticsDateRange: ZhaogangStatisticsDateRange
  lastWorklogTeamId: number | null
  lastCodeTeamId: number | null
  releaseTab: 'all' | 'favorites'
  planView: 'table' | 'card'
  planPageSize: ZhaogangPlanPageSize
  planTableColumnWidths: Partial<Record<ZhaogangPlanTableColumnKey, number>>
  codingRole: ZhaogangCodingRole | null
  autoSyncCreatedChildIssue: boolean
  defaultRequirementChildType: TeamIterationRequirementChildType
  defaultSubTaskPriority: TeamIterationIssuePriority
  defaultIterationIssueView: IterationIssueView
  defaultIterationIssueExpansion: 'collapsed' | 'expanded'
}

export interface ZhaogangProject {
  id: number
  name: string
  displayName: string
}

export interface ZhaogangPlanCatalog {
  projects: ZhaogangProject[]
  plans: ZhaogangBuildPlan[]
  failedProjectIds: number[]
  lastSyncedAt: string
  refreshing: boolean
}

export interface ZhaogangPlanRef {
  projectId: number
  jobId: number
}

export interface ZhaogangPlanPageSync {
  plans: ZhaogangBuildPlan[]
  failedProjectIds: number[]
  lastSyncedAt: string
}

export interface ZhaogangPlanPageSyncDto {
  plans: ZhaogangPlanRef[]
  force: boolean
}

export interface ZhaogangBuildPlan {
  id: number
  projectId: number
  projectName: string
  projectDisplayName: string
  name: string
  defaultBranch: string
  environments: string[]
  quickBuildSupported: boolean
  latestBuild?: ZhaogangBuild
}

export interface ZhaogangBuild {
  id: number
  number: string
  status: string
  statusDetail: string
  branch: string
  commit: string
  triggerUser: string
  duration: string
  startedAt: string
  environment: string
}

export interface ZhaogangPlanDetail {
  plan: ZhaogangBuildPlan
  builds: ZhaogangBuild[]
  depotId: number | null
}

export interface ZhaogangBranch {
  name: string
}

export type ZhaogangWorklogScope = 'SELF' | 'WORKBENCH_TEAM'
export type ZhaogangWorklogRankingMetric = 'UTILIZATION_RATE' | 'TOTAL_HOURS' | 'OVERTIME_HOURS' | 'OVERTIME_DAYS'

export interface ZhaogangCodingPermissionError {
  type: 'CODING_PERMISSION_DENIED'
  message: string
  missingPermissions: string[]
  action: string
  codingErrorCode: string
}
export type ZhaogangCalendarDayType = 'WORKDAY' | 'REST_DAY'

export interface ZhaogangCalendarDay {
  date: string
  dayType: ZhaogangCalendarDayType
  overridden: boolean
  leave: boolean
}

export interface ZhaogangCalendarMonth {
  month: string
  versionNo: number
  canManage: boolean
  canManageLeave: boolean
  days: ZhaogangCalendarDay[]
}

export interface ZhaogangWorklogTeamOption {
  id: number
  name: string
  memberCount: number
  members: ZhaogangWorklogUser[]
}

export interface ZhaogangWorklogOptions {
  teams: ZhaogangWorklogTeamOption[]
}

export interface ZhaogangWorklogSyncStatus {
  running: boolean
  syncedAt: string
  dataVersion: string
  partial: boolean
  members: Array<{
    user: ZhaogangWorklogUser
    source: 'PERSONAL' | 'TEAM_MANAGED' | 'NONE'
    state: 'QUEUED' | 'RUNNING' | 'READY' | 'FAILED' | 'MISSING'
    syncedAt: string
    message: string
  }>
}

export interface ZhaogangWorklogCoverage {
  scope: ZhaogangWorklogScope
  workbenchTeamId: number | null
  memberCount: number
  visibleProjectCount: number
  partial: boolean
  failedMemberCount: number
  warning: string
  permissionError?: ZhaogangCodingPermissionError | null
  memberIssues?: ZhaogangWorklogMemberIssue[]
}

export interface ZhaogangWorklogMemberIssue {
  user: ZhaogangWorklogUser
  reasonCode: string
  reason: string
}

export interface ZhaogangWorklogDailyTotal {
  date: string
  hours: number
  dayType: ZhaogangCalendarDayType
}

export interface ZhaogangWorklogSummary {
  overtimeDays: number
  overtimeHours: number
  averageHours: number
  workdayCount: number
  utilizationRate: number | null
}

export interface ZhaogangWorklogUser {
  id: number
  name: string
  avatar: string
}

export interface ZhaogangWorklogMemberDailyTotal {
  user: ZhaogangWorklogUser
  dailyTotals: ZhaogangWorklogDailyTotal[]
  summary: ZhaogangWorklogSummary
}

export interface ZhaogangWorklogProject {
  name: string
  displayName: string
}

export interface ZhaogangWorklogIssue {
  code: number
  type: string
  typeName: string
  title: string
}

export interface ZhaogangWorklogItem {
  workLogId: number
  user: ZhaogangWorklogUser
  startAt: string
  createdAt: string
  updatedAt: string
  hours: number
  workingDesc: string
  project: ZhaogangWorklogProject
  issue: ZhaogangWorklogIssue
  issueUrl: string
}

export interface ZhaogangWorklogIssueCheck {
  deletionRevision: number
  checkId: string | null
  incomplete?: boolean
}

export interface ZhaogangWorklogIssueUpdate {
  rowIndex: number
  issue: ZhaogangWorklogIssue
  project: ZhaogangWorklogProject
  issueUrl: string
}

export interface ZhaogangWorklogIssueCheckStatus {
  deletionRevision: number
  pending: boolean
  updates?: ZhaogangWorklogIssueUpdate[]
  incomplete?: boolean
}

export interface ZhaogangWorklogStatistics {
  coverage: ZhaogangWorklogCoverage
  month: string
  calendarVersion: number
  syncedAt: string
  summary: ZhaogangWorklogSummary
  dailyTotals: ZhaogangWorklogDailyTotal[]
  memberDailyTotals: ZhaogangWorklogMemberDailyTotal[]
  issueCheck?: ZhaogangWorklogIssueCheck | null
}

export interface ZhaogangWorklogRangeReport {
  from: string
  toExclusive: string
  rankingToExclusive: string
  statistics: ZhaogangWorklogStatistics
  ranking: ZhaogangWorklogStatistics
  absences: ZhaogangWorklogAbsence
}

export interface ZhaogangWorklogEntries {
  coverage: ZhaogangWorklogCoverage
  from: string
  toExclusive: string
  syncedAt: string
  totalHours: number
  items: ZhaogangWorklogItem[]
  issueCheck?: ZhaogangWorklogIssueCheck | null
}

export interface ZhaogangWorklogEntriesPage {
  entries: ZhaogangWorklogEntries
  nextCursor?: string | null
}

export interface ZhaogangWorklogAbsenceDay {
  date: string
  hours: number
}

export interface ZhaogangWorklogMemberAbsence {
  user: ZhaogangWorklogUser
  absenceDays: number
  days: ZhaogangWorklogAbsenceDay[]
}

export interface ZhaogangWorklogAbsence {
  coverage: ZhaogangWorklogCoverage
  month: string
  from: string
  toExclusive: string
  syncedAt: string
  members: ZhaogangWorklogMemberAbsence[]
  issueCheck?: ZhaogangWorklogIssueCheck | null
}

export interface ZhaogangTriggerBuildDto {
  branch: string
  environment: string
}
