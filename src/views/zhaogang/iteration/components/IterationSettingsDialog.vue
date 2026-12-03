<template>
  <el-dialog v-model="visible" title="迭代管理" width="min(600px, calc(100% - 28px))"
    :close-on-click-modal="!savingProject" :close-on-press-escape="!savingProject" :show-close="!savingProject">
    <section aria-labelledby="iteration-personal-settings">
      <h3 id="iteration-personal-settings">个人默认值</h3>
      <el-form label-position="left" class="personal-form" @submit.prevent>
        <el-form-item label="新增子事项默认同步 CODING">
          <el-switch :model-value="personalDefaults.autoSyncCreatedChildIssue"
            inactive-text="关闭" active-text="开启" aria-label="新增子事项默认同步 CODING"
            @update:model-value="savePersonalDefault('autoSyncCreatedChildIssue', Boolean($event))" />
        </el-form-item>
        <el-form-item label="需求新增子事项的默认类型">
          <el-select :model-value="personalDefaults.defaultRequirementChildType" aria-label="需求新增子事项的默认类型"
            @update:model-value="savePersonalDefault('defaultRequirementChildType', $event)">
            <el-option label="子工作项" value="SUB_TASK" />
            <el-option label="用户故事" value="USER_STORY" />
          </el-select>
        </el-form-item>
        <el-form-item label="子工作项默认优先级">
          <el-select :model-value="personalDefaults.defaultSubTaskPriority" aria-label="子工作项默认优先级"
            @update:model-value="savePersonalDefault('defaultSubTaskPriority', $event)">
            <el-option v-for="option in subTaskPriorityOptions" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="迭代详情默认视图">
          <el-select :model-value="personalDefaults.defaultIterationIssueView" aria-label="迭代详情默认视图"
            @update:model-value="savePersonalDefault('defaultIterationIssueView', $event)">
            <el-option v-for="option in iterationIssueViewOptions" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="迭代事项默认查看方式">
          <el-select :model-value="personalDefaults.defaultIterationIssueExpansion" aria-label="迭代事项默认查看方式"
            @update:model-value="savePersonalDefault('defaultIterationIssueExpansion', $event)">
            <el-option label="收起" value="collapsed" />
            <el-option label="展开" value="expanded" />
          </el-select>
        </el-form-item>
      </el-form>
    </section>

    <section class="project-settings" aria-labelledby="iteration-project-settings">
      <h3 id="iteration-project-settings">忽略子工作项任务类型</h3>
      <div v-loading="loading" class="project-configuration">
        <template v-if="settings">
          <el-form v-if="settings.canManage" class="project-form" @submit.prevent="saveProject">
            <el-input v-model="projectAlias" ref="projectAliasInput" aria-label="项目别名" placeholder="别名（选填）"
              maxlength="128" :disabled="savingProject" />
            <el-input v-model="projectName" aria-label="CODING 项目编号" placeholder="项目编号（链接 /p/ 后）"
              maxlength="128" :disabled="savingProject || Boolean(editingProject)" />
            <div class="project-actions">
              <el-button native-type="submit" :disabled="!projectName.trim() || savingProject">{{ editingProject ? '保存别名' : '添加' }}</el-button>
              <el-button v-if="editingProject" :disabled="savingProject" @click="resetProjectForm">取消</el-button>
            </div>
          </el-form>
          <ul v-if="settings.ignoreTaskTypeProjects.length" class="projects">
            <li v-for="project in settings.ignoreTaskTypeProjects" :key="project">
              <div class="project-label">
                <strong v-if="getProjectAlias(project)">{{ getProjectAlias(project) }}：</strong><span>{{ project }}</span>
              </div>
              <div v-if="settings.canManage" class="project-actions">
                <el-button link type="primary" :disabled="savingProject" :aria-label="`编辑 ${project} 的别名`"
                  @click="editProjectAlias(project)">编辑别名</el-button>
                <el-button link type="danger" :disabled="savingProject"
                  :aria-label="`移除 ${project}`" @click="removeProject(project)">移除</el-button>
              </div>
            </li>
          </ul>
          <p v-else class="project-empty">暂无已配置项目</p>
        </template>
        <el-alert v-if="projectError" :title="projectError" type="error" :closable="false" show-icon />
        <el-button v-if="!settings && projectError" link type="primary" @click="loadSettings">重试</el-button>
      </div>
    </section>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, type Ref } from 'vue'
import { ElMessage, type InputInstance } from 'element-plus'
import {
  deleteIterationIgnoreTaskTypeProject, getTeamIterationSettings, putIterationIgnoreTaskTypeProject
} from '@/api/zhaogangIteration'
import { defaultZhaogangPreferences, iterationIssueViewOptions, saveZhaogangPreferences } from '@/services/zhaogangPreferences'
import type { ZhaogangPreferences, ZhaogangSessionStatus } from '@/types/zhaogang'
import type { TeamIterationSettings } from '@/types/zhaogangIteration'
import { subTaskPriorityOptions } from '../iterationIssuePriority'

const visible = defineModel<boolean>({ required: true })
const session = inject<Ref<ZhaogangSessionStatus | null>>('zhaogangSession')
const preferences = inject<Ref<ZhaogangPreferences>>('zhaogangPreferences')
const personalDefaults = computed(() => preferences?.value ?? defaultZhaogangPreferences())
type PersonalDefaultKey = 'autoSyncCreatedChildIssue' | 'defaultRequirementChildType' | 'defaultSubTaskPriority'
  | 'defaultIterationIssueView' | 'defaultIterationIssueExpansion'
const settings = ref<TeamIterationSettings>()
const loading = ref(false)
const projectName = ref('')
const projectAlias = ref('')
const projectAliasInput = ref<InputInstance>()
const editingProject = ref('')
const projectError = ref('')
const savingProject = ref(false)

const savePersonalDefault = <K extends PersonalDefaultKey>(key: K, value: ZhaogangPreferences[K]) => {
  if (!session?.value || !preferences || preferences.value[key] === value) return
  const updated = { ...preferences.value, [key]: value }
  try {
    saveZhaogangPreferences(session.value.userId, updated)
    preferences.value = updated
  } catch {
    ElMessage.error('无法保存个人默认值，请检查浏览器存储设置')
  }
}

const loadSettings = async () => {
  loading.value = true
  projectError.value = ''
  try {
    settings.value = await getTeamIterationSettings()
  } catch (error) {
    projectError.value = error instanceof Error ? error.message : '项目名单加载失败'
  } finally {
    loading.value = false
  }
}

const getProjectAlias = (project: string) => {
  const alias = settings.value?.ignoreTaskTypeProjectAliases?.[project]
  return typeof alias === 'string' ? alias : ''
}

const resetProjectForm = () => {
  editingProject.value = ''
  projectName.value = ''
  projectAlias.value = ''
  projectError.value = ''
}

const editProjectAlias = async (project: string) => {
  editingProject.value = project
  projectName.value = project
  projectAlias.value = getProjectAlias(project)
  projectError.value = ''
  await nextTick()
  projectAliasInput.value?.focus()
}

const saveProject = async () => {
  if (!settings.value?.canManage || savingProject.value) return
  const project = projectName.value.trim()
  const alias = projectAlias.value.trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(project)) {
    projectError.value = '请输入 CODING 链接中 /p/ 后的项目编号'
    return
  }
  if (!editingProject.value && settings.value.ignoreTaskTypeProjects.includes(project)) {
    projectError.value = '该项目已添加，可直接编辑别名'
    return
  }
  savingProject.value = true
  projectError.value = ''
  try {
    await putIterationIgnoreTaskTypeProject(project, alias)
    if (!settings.value.ignoreTaskTypeProjects.includes(project)) {
      settings.value.ignoreTaskTypeProjects = [...settings.value.ignoreTaskTypeProjects, project].sort()
    }
    settings.value.ignoreTaskTypeProjectAliases = { ...settings.value.ignoreTaskTypeProjectAliases, [project]: alias }
    resetProjectForm()
  } catch (error) {
    projectError.value = error instanceof Error ? error.message : '项目配置保存失败'
  } finally {
    savingProject.value = false
  }
}

const removeProject = async (project: string) => {
  if (!settings.value?.canManage || savingProject.value) return
  savingProject.value = true
  projectError.value = ''
  try {
    await deleteIterationIgnoreTaskTypeProject(project)
    settings.value.ignoreTaskTypeProjects = settings.value.ignoreTaskTypeProjects.filter(item => item !== project)
    if (settings.value.ignoreTaskTypeProjectAliases) delete settings.value.ignoreTaskTypeProjectAliases[project]
    if (editingProject.value === project) resetProjectForm()
  } catch (error) {
    projectError.value = error instanceof Error ? error.message : '项目移除失败'
  } finally {
    savingProject.value = false
  }
}

onMounted(loadSettings)
</script>

<style scoped>
h3 { margin: 0 0 12px; font-size: 16px; }
.personal-form :deep(.el-form-item) {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(116px, 40%, 156px);
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.personal-form :deep(.el-form-item:last-child) { margin-bottom: 0; }
.personal-form :deep(.el-form-item__label) { height: auto; line-height: 1.45; padding: 0; white-space: normal; }
.personal-form :deep(.el-form-item__content) { justify-content: flex-end; }
.personal-form :deep(.el-select) { width: 100%; }
.project-settings { margin-top: 20px; border-top: 1px solid var(--el-border-color-lighter); padding-top: 20px; }
.project-configuration { min-height: 28px; }
.project-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) auto; gap: 8px; }
.project-actions { display: flex; align-items: center; gap: 8px; flex: none; }
.project-actions :deep(.el-button + .el-button) { margin-left: 0; }
.projects { list-style: none; padding: 0; margin: 10px 0 0; }
.projects li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 0; }
.project-label { overflow-wrap: anywhere; }
.project-empty { color: var(--el-text-color-secondary); margin: 10px 0 0; }
.project-configuration .el-alert { margin-top: 8px; }
@media (max-width: 480px) {
  .project-form { grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr); }
  .project-form .project-actions { grid-column: 1 / -1; justify-content: flex-end; }
}
</style>
