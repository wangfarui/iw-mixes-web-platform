<template>
  <el-dialog
    v-model="visible"
    width="min(820px, calc(100% - 28px))"
    :close-on-click-modal="false"
    :close-on-press-escape="!submitting"
    :show-close="!submitting"
    @closed="emit('closed')"
  >
    <template #header="{ titleId, titleClass }">
      <div class="batch-header">
        <span :id="titleId" :class="titleClass">批量录入子工作项</span>
        <span class="batch-today-hours" role="status">{{ todayHoursLabel }}</span>
      </div>
    </template>

    <div class="batch-parent">
      <span>父事项</span>
      <strong>{{ issueHeading(parentIssue) }}</strong>
    </div>

    <template v-if="batchSize">
      <p class="batch-progress" role="status">
        <template v-if="submitting">正在录入（{{ results.length }} / {{ batchSize }}）</template>
        <template v-else>
          已创建 {{ createdCount }} / {{ batchSize }} 条<template v-if="problemCount">，{{ problemCount }} 条需处理</template>
        </template>
      </p>
      <ul class="batch-results">
        <li v-for="(result, index) in results" :key="index">
          <strong>{{ issueHeading(result) }}</strong>
          <span :class="['batch-result', result.status]">{{ result.message }}</span>
        </li>
      </ul>
    </template>

    <template v-else>
      <div class="batch-settings">
        <el-switch
          v-model="syncToCoding"
          aria-label="同步到 CODING"
          active-text="同步到 CODING"
          :disabled="!autoSync.enabled"
        />
        <span v-if="!autoSync.enabled">{{ autoSync.reason }}</span>
        <el-switch
          :model-value="syncToCoding && autoRegister"
          aria-label="自动登记当天工时"
          active-text="自动登记当天工时"
          :disabled="!syncToCoding"
          @update:model-value="autoRegister = Boolean($event)"
        />
        <span v-if="syncToCoding && autoRegister">工时登记成功后，子工作项的 CODING 状态将设为「已完成」</span>
      </div>
      <div v-if="optionsError" class="batch-options-error">
        <el-alert :title="optionsError" type="error" :closable="false" show-icon />
        <el-button link type="primary" @click="loadTaskTypes">重新加载</el-button>
      </div>
      <el-form label-position="top" @submit.prevent="submit">
        <div class="batch-rows">
          <div v-for="(row, index) in rows" :key="row.id" class="batch-row"
            :class="{ 'without-task-type': ignoreTaskType }" role="group" :aria-label="`第 ${index + 1} 行`">
            <el-form-item label="标题" required class="batch-title">
              <el-input v-model="row.title" maxlength="256" placeholder="输入子工作项标题" />
            </el-form-item>
            <IterationHoursInput v-model="row.estimatedHours" label="预估工时（小时）" />
            <el-form-item v-if="!ignoreTaskType" label="任务类型" required>
              <el-select
                v-model="row.taskType"
                placeholder="选择任务类型"
                :disabled="optionsLoading || !taskTypes.length"
                :loading="optionsLoading"
                filterable
              >
                <el-option v-for="option in taskTypes" :key="option.value" :label="option.label" :value="option.value" />
              </el-select>
            </el-form-item>
            <el-button
              v-if="rows.length > 1"
              class="batch-remove"
              link
              :icon="Delete"
              :aria-label="`移除第 ${index + 1} 行`"
              @click="rows.splice(index, 1)"
            />
          </div>
        </div>
        <el-button link type="primary" :icon="Plus" @click="addRow">新增</el-button>
      </el-form>
    </template>

    <template #footer>
      <template v-if="batchSize">
        <el-button :disabled="submitting" @click="visible = false">关闭</el-button>
      </template>
      <template v-else>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :disabled="!canSubmit" @click="submit">提交</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Delete, Plus } from '@element-plus/icons-vue'
import { getZhaogangWorklogReport, ZhaogangRequestError } from '@/api/zhaogang'
import {
  addTeamIterationChildIssue, getTeamIterationIssueCreationOptions, getTeamIterationIssueStatusOptions,
  registerTeamIterationIssueWorklog, updateTeamIterationIssueStatus
} from '@/api/zhaogangIteration'
import type { ZhaogangCodingRole } from '@/types/zhaogang'
import type { TeamIterationIssue, TeamIterationIssuePriority, TeamIterationIssueWorklog, TeamIterationSelectionOption } from '@/types/zhaogangIteration'
import { childIssueAutoSyncAvailability, codingBacked } from '../iterationIssueHierarchy'
import { preferredIterationTaskType } from '../iterationTaskType'
import IterationHoursInput from './IterationHoursInput.vue'

const props = defineProps<{
  iterationId: number
  parentIssue: TeamIterationIssue
  codingRole?: ZhaogangCodingRole | null
  defaultSyncToCoding: boolean
  priority: TeamIterationIssuePriority
}>()
const emit = defineEmits<{
  closed: []
  submitted: [iterationId: number, parentIssueId: number]
}>()
const submitting = defineModel<boolean>('submitting', { required: true })

interface BatchRow {
  id: number
  title: string
  estimatedHours: number | undefined
  taskType: string
}

interface BatchResult {
  title: string
  issueCode?: number
  status: 'success' | 'warning' | 'error'
  message: string
}

const visible = ref(true)
const todayHoursLabel = ref('正在读取今日工时')
const worklogDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
})
const worklogHours = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })
const autoSync = computed(() => childIssueAutoSyncAvailability(props.parentIssue, 'SUB_TASK'))
const syncToCoding = ref(autoSync.value.enabled && props.defaultSyncToCoding)
const autoRegister = ref(true)
const rows = ref<BatchRow[]>([])
const taskTypes = ref<TeamIterationSelectionOption[]>([])
const ignoreTaskType = ref(false)
const optionsLoading = ref(false)
const optionsError = ref('')
const defaultTaskType = computed(() => preferredIterationTaskType(taskTypes.value, props.codingRole))
const results = ref<BatchResult[]>([])
const batchSize = ref(0)
const createdCount = ref(0)
const problemCount = computed(() => results.value.filter(result => result.status !== 'success').length)
const commands = computed(() => rows.value.flatMap(({ title, estimatedHours, taskType }) => {
  const trimmedTitle = title.trim()
  return trimmedTitle && estimatedHours !== undefined && (ignoreTaskType.value || taskType)
    ? [{ title: trimmedTitle, estimatedHours, taskType: ignoreTaskType.value ? undefined : taskType }]
    : []
}))
const canSubmit = computed(() =>
  !batchSize.value && !optionsLoading.value && !optionsError.value && commands.value.length === rows.value.length
)
let nextRowId = 0
let unmounted = false

const issueHeading = ({ title, issueCode }: Pick<BatchResult, 'title' | 'issueCode'>) =>
  issueCode ? `#${issueCode} ${title}` : title

const addRow = () => {
  rows.value.push({ id: ++nextRowId, title: '', estimatedHours: 1, taskType: defaultTaskType.value })
}
addRow()

const loadTaskTypes = async () => {
  optionsError.value = ''
  optionsLoading.value = true
  try {
    const options = await getTeamIterationIssueCreationOptions(props.iterationId, props.parentIssue.id, 'SUB_TASK')
    ignoreTaskType.value = Boolean(options.ignoreTaskType)
    taskTypes.value = options.taskTypes
    if (!ignoreTaskType.value && !taskTypes.value.length) {
      optionsError.value = '没有可选的任务类型'
      return
    }
    rows.value.forEach(row => { row.taskType ||= defaultTaskType.value })
  } catch (error) {
    optionsError.value = error instanceof Error ? error.message : '任务类型加载失败'
  } finally {
    optionsLoading.value = false
  }
}

const submit = async () => {
  if (!canSubmit.value) return
  const { iterationId, parentIssue } = props
  const shouldSync = autoSync.value.enabled && syncToCoding.value
  const registerHours = shouldSync && autoRegister.value
  const registeredAt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'
  }).format(new Date()).replace(' ', 'T')
  const batch = commands.value
  batchSize.value = batch.length
  submitting.value = true
  try {
    for (const command of batch) {
      if (unmounted) return
      const { title, estimatedHours } = command
      let issue: TeamIterationIssue
      try {
        issue = await addTeamIterationChildIssue(iterationId, parentIssue.id, {
          ...command, issueType: 'SUB_TASK', priority: props.priority, syncToCoding: shouldSync
        })
      } catch (error) {
        const rejected = error instanceof ZhaogangRequestError && error.status < 500 && error.code !== undefined && error.code < 500
        results.value.push({
          title,
          status: rejected ? 'error' : 'warning',
          message: rejected ? `创建失败：${error.message}` : '创建结果待核对，请刷新迭代后确认'
        })
        continue
      }

      if (unmounted) return
      createdCount.value++
      const result = { title, issueCode: issue.issueCode }
      if (!shouldSync) {
        results.value.push({ ...result, status: 'success', message: '已创建到 Dev Hub' })
        continue
      }
      if (!codingBacked(issue)) {
        const status = issue.syncStatus === 'FAILED' ? '同步失败' : '同步结果待核对'
        results.value.push({
          ...result,
          status: 'warning',
          message: `已创建到 Dev Hub，CODING ${status}${issue.syncMessage ? `（${issue.syncMessage}）` : ''}${registerHours ? '，未登记工时' : ''}`
        })
        continue
      }
      if (!registerHours) {
        results.value.push({ ...result, status: 'success', message: '已创建并同步 CODING' })
        continue
      }
      let worklog: TeamIterationIssueWorklog
      try {
        worklog = await registerTeamIterationIssueWorklog(iterationId, issue.id, { spendHours: estimatedHours, registeredAt })
      } catch (error) {
        const reason = error instanceof Error && error.message ? `（${error.message}）` : ''
        results.value.push({ ...result, status: 'warning', message: `已创建并同步 CODING，工时登记结果待核对${reason}` })
        continue
      }
      if (worklog.syncStatus !== 'SYNCED') {
        const status = worklog.syncStatus === 'FAILED' ? '登记失败' : '登记结果待核对'
        results.value.push({
          ...result,
          status: 'warning',
          message: `已创建并同步 CODING，工时${status}${worklog.syncMessage ? `（${worklog.syncMessage}）` : ''}`
        })
        continue
      }

      const registeredMessage = `已登记 ${estimatedHours} 小时`
      try {
        const options = await getTeamIterationIssueStatusOptions(iterationId, issue.id)
        const completedOptions = options.filter(option => option.label.trim() === '已完成')
        const statusId = Number(completedOptions[0]?.value)
        if (completedOptions.length !== 1 || !Number.isSafeInteger(statusId) || statusId <= 0) {
          results.value.push({
            ...result,
            status: 'warning',
            message: `${registeredMessage}，无法确定 CODING 的「已完成」状态，请手动更新`
          })
          continue
        }
        await updateTeamIterationIssueStatus(iterationId, issue.id, statusId)
        results.value.push({ ...result, status: 'success', message: `${registeredMessage}，CODING 状态已设为「已完成」` })
      } catch (error) {
        const reason = error instanceof Error && error.message ? `（${error.message}）` : ''
        results.value.push({
          ...result,
          status: 'warning',
          message: `${registeredMessage}，CODING 状态更新结果待核对${reason}`
        })
      }
    }
  } finally {
    if (!unmounted) {
      submitting.value = false
      emit('submitted', iterationId, parentIssue.id)
    }
  }
}

watch(visible, (open, _, onCleanup) => {
  if (!open) return
  const request = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => {
    request.abort()
    clearTimeout(timer)
  })

  const loadTodayHours = async () => {
    const today = worklogDate.format(new Date())
    try {
      const { statistics } = await getZhaogangWorklogReport(today, today, 'SELF', undefined, false, request.signal)
      if (request.signal.aborted) return
      const hours = statistics.dailyTotals.find(total => total.date === today)?.hours
      todayHoursLabel.value = statistics.coverage.partial || hours === undefined
        ? '工时暂不可用'
        : `今日已登记 ${worklogHours.format(hours)}h`
    } catch {
      if (!request.signal.aborted) todayHoursLabel.value = '工时暂不可用'
    } finally {
      // 登记成功后由后端异步同步，弹窗打开期间继续读取镜像。
      if (!request.signal.aborted) timer = setTimeout(loadTodayHours, 15_000)
    }
  }
  void loadTodayHours()
}, { immediate: true })

onMounted(loadTaskTypes)
onBeforeUnmount(() => { unmounted = true })
</script>

<style scoped>
.batch-header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; }
.batch-today-hours { color: var(--el-text-color-secondary); font-size: 12px; white-space: nowrap; }
.batch-parent { display: flex; align-items: baseline; gap: 8px; margin-bottom: 12px; }
.batch-parent span { flex: none; color: var(--el-text-color-secondary); }
.batch-parent strong { overflow-wrap: anywhere; }
.batch-settings { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; margin-bottom: 12px; }
.batch-settings span { font-size: 12px; color: var(--el-text-color-secondary); }
.batch-options-error { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.batch-rows, .batch-results { max-height: min(50vh, 440px); overflow-y: auto; }
.batch-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(135px, 0.38fr) minmax(150px, 0.48fr) 24px;
  align-items: start;
  gap: 0 12px;
  padding: 0 2px;
}
.batch-row :deep(.el-select) { width: 100%; }
.batch-row.without-task-type { grid-template-columns: minmax(0, 1fr) minmax(135px, 0.38fr) 24px; }
.batch-row.without-task-type .batch-remove { grid-column: -2; }
.batch-row + .batch-row :deep(.el-form-item__label) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.batch-remove { justify-self: center; width: 24px; height: 32px; }
.batch-row:first-child .batch-remove { margin-top: 30px; }
.batch-progress { margin: 0 0 8px; }
.batch-results { list-style: none; margin: 0; padding: 0; }
.batch-results li { display: grid; gap: 4px; padding: 8px 0; border-top: 1px solid var(--el-border-color-lighter); overflow-wrap: anywhere; }
.batch-result.success { color: var(--el-text-color-secondary); }
.batch-result.warning { color: var(--el-color-warning-dark-2); }
.batch-result.error { color: var(--el-color-danger-dark-2); }

@media (max-width: 640px) {
  .batch-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 24px; }
  .batch-row.without-task-type { grid-template-columns: minmax(0, 1fr) 24px; }
  .batch-title { grid-column: 1 / -1; }
}
</style>
