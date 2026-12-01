import type { ZhaogangCodingRole } from '@/types/zhaogang'
import type { TeamIterationSelectionOption } from '@/types/zhaogangIteration'

const roleTaskLabels: Record<ZhaogangCodingRole, string> = {
  PRODUCT: '需求任务',
  BACKEND: '开发任务',
  FRONTEND: '开发任务',
  QA: '测试任务'
}

const normalizeLabel = (value: string) => value.trim().replace(/\s+/g, '').toLowerCase()

export const preferredIterationTaskType = (
  options: TeamIterationSelectionOption[], role?: ZhaogangCodingRole | null
) => {
  if (!role) return ''
  const target = normalizeLabel(roleTaskLabels[role])
  return options.find(option =>
    normalizeLabel(option.label) === target || normalizeLabel(option.value) === target
  )?.value ?? ''
}
