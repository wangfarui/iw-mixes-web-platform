<template>
  <section v-loading="loading" class="iteration-detail-view">
    <div v-if="loading && !detail" class="detail-loading-state" role="status" aria-live="polite">
      <el-skeleton :rows="8" animated />
      <p>正在加载迭代详情...</p>
    </div>
    <template v-else-if="detail">
      <header class="detail-header">
        <div class="detail-heading">
          <el-button class="back-button" link :icon="ArrowLeft" title="返回迭代看板" @click="router.push('/zhaogang/iterations')">返回</el-button>
          <div class="title-block">
            <div class="title-row">
              <el-select
                v-model="selectedIterationId"
                class="iteration-selector"
                filterable
                :disabled="loading || saving || syncingCoding || deletingIssues"
                :loading="iterationOptionsLoading"
                :filter-method="filterIterationOptions"
                :no-match-text="iterationSelectorKeyword ? '没有匹配的迭代' : '暂无可选迭代'"
                :no-data-text="iterationSelectorKeyword ? '没有匹配的迭代' : '暂无可选迭代'"
                placeholder="选择迭代"
                aria-label="选择迭代"
                @visible-change="onIterationSelectorVisibleChange"
                @change="switchIteration"
                @keydown.esc.capture="filterIterationOptions('')"
              >
                <el-option
                  v-for="iteration in visibleIterationOptions"
                  :key="iteration.id"
                  :label="iteration.name"
                  :value="iteration.id"
                >
                  <div class="iteration-option">
                    <span class="iteration-option-name">{{ iteration.name }}</span>
                    <span class="iteration-option-stage">{{ stageLabel(iteration.stage) }}</span>
                  </div>
                </el-option>
              </el-select>
              <el-tag v-if="detail.version" effect="plain">{{ detail.version }}</el-tag>
              <el-button class="detail-meta-toggle" link :aria-expanded="iterationInfoExpanded"
                aria-controls="iteration-detail-info" @click="iterationInfoExpanded = !iterationInfoExpanded">
                迭代信息<el-icon :class="{ 'is-expanded': iterationInfoExpanded }"><ArrowDown /></el-icon>
              </el-button>
            </div>
            <div v-show="iterationInfoExpanded" id="iteration-detail-info" class="detail-meta">
              <span><small>周期</small>{{ detail.startDate || '未设置' }} - {{ detail.plannedReleaseDate || '未设置' }}</span>
              <span><small>创建人</small>{{ detail.creator.userName }}</span>
              <button type="button" @click="openMemberViewer"><small>成员</small>{{ detail.members.length }} 人</button>
              <span><small>事项</small>{{ detail.issueCount }} 项</span>
              <span><small>更新</small>{{ formatDate(detail.updatedAt) }}</span>
            </div>
          </div>
        </div>
        <div class="header-actions">
          <el-button :icon="UserFilled" @click="openMemberViewer">成员</el-button>
          <el-button v-if="releasePanelMode === 'drawer'" :icon="Expand" title="打开发布项目抽屉" @click="openReleaseDrawer">发布项目</el-button>
          <el-button v-if="detail.permissions.canEdit" :icon="Edit" @click="openEdit">编辑</el-button>
          <el-button v-if="detail.permissions.canDelete" type="danger" plain :icon="Delete" @click="removeIteration">删除</el-button>
        </div>
      </header>

      <section class="issue-section">
        <header class="section-header">
          <div><h3>迭代事项</h3><span>{{ detail.issueCount }} 项</span></div>
          <div class="section-toolbar">
            <el-select v-model="assigneeFilter" clearable filterable :value-on-clear="null"
              class="issue-assignee-filter" placeholder="全部" aria-label="处理人">
              <template #prefix>处理人</template>
              <el-option label="我" value="self" />
              <el-option v-for="member in assigneeOptions" :key="member.userId" :label="member.userName" :value="member.userId" />
            </el-select>
            <el-select v-model="issueView" class="issue-view-filter" aria-label="事项视图">
              <template #prefix>视图</template>
              <el-option v-for="option in iterationIssueViewOptions" :key="option.value" :label="option.label" :value="option.value" />
            </el-select>
            <el-select
              v-if="issueView === 'custom'"
              v-model="issueStatusFilters"
              multiple
              clearable
              filterable
              collapse-tags
              collapse-tags-tooltip
              :max-collapse-tags="1"
              class="issue-status-filter"
              placeholder="事项状态"
              aria-label="按事项类型和状态筛选"
            >
              <el-option-group v-for="group in issueStatusFilterGroups" :key="group.issueType" :label="group.label">
                <el-option
                  v-for="option in group.options"
                  :key="option.value"
                  :label="`${group.label} / ${option.label}`"
                  :value="option.value"
                ><span>{{ option.label }}</span></el-option>
              </el-option-group>
            </el-select>
            <span v-if="issueView === 'custom' && issueStatusFilters.length" class="filter-result">匹配 {{ issueStatusMatchCount }} 项</span>
            <div v-if="detail.permissions.canEdit" class="section-actions">
              <el-button type="danger" plain :icon="Delete" :loading="deletingIssues" :disabled="!selectedIssueIds.length" @click="removeSelectedIssues">批量移除</el-button>
              <el-button type="primary" plain :icon="RefreshRight" :loading="syncingCoding" @click="syncCodingIssues">同步 CODING 事项</el-button>
              <el-button type="primary" plain :icon="Link" @click="issueDialogVisible = true">关联 CODING 事项</el-button>
              <el-button type="primary" :icon="Plus" @click="openRootIssueEditor">新增事项</el-button>
            </div>
          </div>
        </header>
        <div class="issue-table-viewport">
          <el-table
            v-if="filteredIssues.length"
            :data="filteredIssues"
            row-key="id"
            height="100%"
            border
            :expand-row-keys="visibleExpandedIssueKeys"
            :row-class-name="issueRowClass"
            :tree-props="{ children: 'children' }"
            @expand-change="handleIssueExpandChange"
            @selection-change="handleIssueSelectionChange"
          >
          <el-table-column v-if="detail.permissions.canEdit" type="selection" width="48" fixed="left" />
          <el-table-column label="类型" width="140" min-width="140" :resizable="false" class-name="issue-type-column">
            <template #header>
              <div class="issue-type-header">
                <span>类型</span>
                <el-tooltip :content="issueTreeToggleLabel" placement="top">
                  <el-button text circle size="small" :icon="hasExpandedIssueBranch ? DArrowLeft : DArrowRight"
                    :aria-label="issueTreeToggleLabel" :disabled="!filteredIssueParentIds.length" @click.stop="toggleIssueBranches" />
                </el-tooltip>
              </div>
            </template>
            <template #default="scope"><el-tag :type="issueTagType(scope.row.issueType)" effect="light">{{ scope.row.issueTypeName }}</el-tag></template>
          </el-table-column>
          <el-table-column label="事项" min-width="330">
            <template #default="scope">
              <div class="issue-content" :style="{ paddingLeft: `${issueLevel(scope.row) * 14}px` }">
                <div class="issue-heading">
                  <button v-if="scope.row.url" type="button" class="issue-link" @click="openCoding(scope.row.url)">
                    <strong>{{ scope.row.title || (scope.row.issueCode ? `#${scope.row.issueCode}` : '事项不可用') }}</strong>
                    <span>{{ scope.row.projectName }}<template v-if="scope.row.issueCode"> · #{{ scope.row.issueCode }}</template></span>
                  </button>
                  <div v-else class="issue-link static">
                    <strong>{{ scope.row.title }}</strong>
                    <span v-if="scope.row.projectName">{{ scope.row.projectName }}</span>
                  </div>
                  <el-button
                    v-if="scope.row.title?.trim()"
                    class="issue-copy-button"
                    link
                    :icon="CopyDocument"
                    title="复制标题"
                    aria-label="复制标题"
                    @click.stop="copyIssueTitle(scope.row)"
                  />
                </div>
                <p v-if="scope.row.description" class="issue-description">{{ scope.row.description }}</p>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="来源" width="130">
            <template #default="scope">
              <el-tag v-if="scope.row.source === 'CODING'" size="small" effect="plain">CODING</el-tag>
              <el-tag v-else-if="scope.row.syncStatus === 'SYNCED'" size="small" type="success" effect="plain">已同步</el-tag>
              <el-tag v-else-if="scope.row.syncStatus === 'SYNCING'" size="small" type="warning" effect="plain">同步中</el-tag>
              <el-tag v-else-if="scope.row.syncStatus === 'UNKNOWN'" size="small" type="warning" effect="plain">待核对</el-tag>
              <el-tag v-else-if="scope.row.syncStatus === 'FAILED'" size="small" type="danger" effect="plain">同步失败</el-tag>
              <el-tag v-else size="small" type="info" effect="plain">本地事项</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="处理人" width="140">
            <template #default="scope"><span :class="{ 'muted-text': !scope.row.assigneeName }">{{ scope.row.assigneeName || '-' }}</span></template>
          </el-table-column>
          <el-table-column label="CODING 状态" width="140">
            <template #default="scope">
              <el-select
                v-if="detail.permissions.canEdit && canModifyCoding(scope.row)"
                v-model="statusValueByIssue[scope.row.id]"
                :loading="statusLoadingIssueId === scope.row.id"
                :disabled="saving"
                :placeholder="scope.row.statusName || '未知'"
                class="status-select"
                @visible-change="onStatusDropdownVisible(scope.row, $event)"
                @change="onStatusChanged(scope.row, $event)"
              >
                <el-option v-for="item in statusOptionsByIssue[scope.row.id] || []" :key="item.value" :label="item.label" :value="Number(item.value)" />
              </el-select>
              <el-tag v-else-if="scope.row.issueCode && scope.row.available" effect="plain">{{ scope.row.statusName || '未知' }}</el-tag>
              <span v-else-if="scope.row.warning || scope.row.syncMessage" class="warning-text">{{ scope.row.warning || scope.row.syncMessage }}</span>
              <span v-else class="muted-text">-</span>
            </template>
          </el-table-column>
          <el-table-column label="事项字段 / 工时" min-width="260">
            <template #default="scope">
              <div class="issue-meta">
                <span v-if="scope.row.issueType === 'USER_STORY'">开发团队：{{ scope.row.developmentTeam || '-' }}</span>
                <span v-if="scope.row.issueType === 'USER_STORY'">DoD：{{ scope.row.definitionOfDone || '-' }}</span>
                <span v-if="scope.row.issueType === 'SUB_TASK'">预估：{{ scope.row.estimatedHours ?? '-' }} h</span>
                <span v-if="scope.row.issueType === 'SUB_TASK' && ignoredTaskTypeProjects && !ignoredTaskTypeProjects.has(scope.row.projectName)">
                  任务类型：{{ scope.row.taskType || '-' }}
                </span>
                <span v-if="scope.row.issueType === 'DEFECT'">线上 Bug：{{ scope.row.onlineBug === undefined || scope.row.onlineBug === null ? '-' : scope.row.onlineBug ? '是' : '否' }}</span>
                <span v-if="scope.row.issueType === 'DEFECT'">优先级：{{ scope.row.bugPriority || '-' }}</span>
                <template v-if="scope.row.issueType === 'SUB_TASK'">
                  <button type="button" class="worklog-details-link" @click="openWorklogDetails(scope.row)">已登记：{{ worklogTotal(scope.row) }} h / {{ worklogCount(scope.row) }} 次</button>
                  <button v-for="worklog in failedWorklogs(scope.row)" :key="worklog.id" type="button" class="retry-link" @click="retryWorklog(scope.row, worklog.id)">重试 {{ formatDate(worklog.registeredAt) }} 的工时</button>
                </template>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="220" :fixed="narrowIssueViewport ? false : 'right'">
            <template #default="scope">
              <div v-if="detail.permissions.canEdit" class="issue-actions">
              <el-button link type="primary" :icon="Edit" @click="openIssueEditor(scope.row)">编辑</el-button>
              <el-button v-if="canAddChildren(scope.row)" link type="primary" @click="openChildEditor(scope.row)">+子事项</el-button>
              <el-button v-if="canAddChildren(scope.row)" link type="primary" @click="batchParent = scope.row">批量录入</el-button>
              <el-dropdown trigger="click" @command="handleIssueCommand">
                <el-button link type="primary">更多</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item v-if="canSync(scope.row)" :command="`sync:${scope.row.id}`" :icon="RefreshRight">同步到 CODING</el-dropdown-item>
                    <el-dropdown-item v-if="canRegisterWorklog(scope.row)" :command="`worklog:${scope.row.id}`" :icon="Timer">登记工时</el-dropdown-item>
                    <el-dropdown-item v-if="scope.row.issueType === 'REQUIREMENT'" :command="`prototype:${scope.row.id}`" :icon="Link">跳转到需求原型</el-dropdown-item>
                    <el-dropdown-item v-if="canBindCoding(scope.row)" :command="`bind:${scope.row.id}`" :icon="Link">维护 CODING 链接</el-dropdown-item>
                    <el-dropdown-item v-if="scope.row.url" :command="`open:${scope.row.id}`" :icon="Link">跳转到 CODING</el-dropdown-item>
                    <el-dropdown-item v-if="canChangeParent(scope.row)" :command="`parent:${scope.row.id}`" :icon="Connection">更改父事项</el-dropdown-item>
                    <el-dropdown-item divided :command="`remove:${scope.row.id}`" :icon="Delete">移除</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              </div>
            </template>
          </el-table-column>
          </el-table>
          <el-empty v-else :description="detail.issues.length ? '暂无匹配事项' : '暂无迭代事项'" />
        </div>
      </section>

      <IterationReleasePanel
        :key="detail.id"
        ref="releasePanelRef"
        :iteration-id="detail.id"
        :release-plans="detail.releasePlans"
        :can-edit="detail.permissions.canEdit"
        @added="releasePlanAdded"
        @removed="releasePlanRemoved"
        @refresh="load"
        @mode-change="onReleasePanelModeChange"
      />
    </template>

    <el-dialog v-model="editVisible" title="编辑迭代" width="min(640px, calc(100% - 28px))">
      <el-form label-position="top">
        <div class="form-grid">
          <el-form-item label="迭代标题" required><el-input v-model="editForm.name" maxlength="128" /></el-form-item>
          <el-form-item label="迭代状态" required><el-select v-model="editForm.stage" class="full-control"><el-option v-for="stage in stageOptions" :key="stage.value" :label="stage.label" :value="stage.value" /></el-select></el-form-item>
          <el-form-item label="开始日期"><el-date-picker v-model="editForm.startDate" value-format="YYYY-MM-DD" type="date" class="full-control" /></el-form-item>
          <el-form-item label="计划上线日期"><el-date-picker v-model="editForm.plannedReleaseDate" value-format="YYYY-MM-DD" type="date" class="full-control" /></el-form-item>
        </div>
      </el-form>
      <template #footer><el-button @click="editVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="saveEdit">保存</el-button></template>
    </el-dialog>

    <el-dialog v-model="memberDialogVisible" :title="memberEditing ? '维护迭代成员' : '迭代成员'" width="min(780px, calc(100% - 28px))">
      <template v-if="!memberEditing">
        <el-table :data="detail?.members || []" border>
          <el-table-column label="成员" min-width="210"><template #default="scope"><div class="member-cell"><el-avatar :size="30" :src="scope.row.user.avatar">{{ scope.row.user.userName.slice(0, 1) }}</el-avatar><strong>{{ scope.row.user.userName }}</strong><el-tag v-if="scope.row.user.userId === detail?.creator.userId" size="small" type="info">创建人</el-tag></div></template></el-table-column>
          <el-table-column label="团队" min-width="160"><template #default="scope">{{ scope.row.team.name || '-' }}</template></el-table-column>
          <el-table-column label="角色" min-width="220"><template #default="scope"><div class="role-list"><el-tag v-for="role in scope.row.roles" :key="role" size="small" effect="plain">{{ roleLabel(role) }}</el-tag><span v-if="!scope.row.roles.length" class="muted-text">未设置</span></div></template></el-table-column>
        </el-table>
      </template>
      <template v-else>
        <el-form label-position="top">
          <el-form-item label="Dev Hub 团队" required><el-select v-model="selectedTeamIds" multiple filterable class="full-control" placeholder="选择一个或多个 Dev Hub 团队"><el-option v-for="team in teamOptions" :key="team.teamId" :label="team.teamName" :value="team.teamId" /></el-select></el-form-item>
          <template v-for="teamId in selectedTeamIds" :key="teamId"><el-form-item :label="`${teamById.get(teamId)?.teamName || 'Dev Hub 团队'}成员`" required><el-select v-model="selectedByTeam[teamId]" multiple filterable class="full-control" placeholder="选择团队成员"><el-option v-for="member in teamById.get(teamId)?.members || []" :key="member.userId" :label="member.userName" :value="member.userId" :disabled="member.userId === detail?.creator.userId" /></el-select></el-form-item></template>
        </el-form>
        <el-table :data="memberDrafts" border class="member-editor-table">
          <el-table-column label="团队" min-width="150"><template #default="scope"><el-tag effect="plain">{{ scope.row.teamName }}</el-tag></template></el-table-column>
          <el-table-column label="成员" min-width="180"><template #default="scope">{{ scope.row.user.userName }}</template></el-table-column>
          <el-table-column label="角色（可选）" min-width="320"><template #default="scope"><el-select v-model="scope.row.roles" multiple clearable class="full-control" placeholder="可不选择角色"><el-option v-for="role in roleOptions" :key="role.value" :label="role.label" :value="role.value" /></el-select></template></el-table-column>
        </el-table>
        <el-alert v-if="!teamOptions.length && !membersLoading" type="warning" :closable="false" show-icon title="请先创建或加入 Dev Hub 团队" />
      </template>
      <template #footer>
        <el-button @click="memberDialogVisible = false">关闭</el-button>
        <el-button v-if="!memberEditing && detail?.permissions.canManageMembers" type="primary" :icon="Edit" @click="startMemberEdit">维护成员</el-button>
        <el-button v-if="memberEditing" @click="memberEditing = false">返回查看</el-button>
        <el-button v-if="memberEditing" type="primary" :loading="saving" :disabled="!memberDrafts.length" @click="saveMembers">保存</el-button>
      </template>
    </el-dialog>

    <IterationIssueEditorDialog
      v-model="issueEditVisible"
      :iteration-id="id()"
      :issue="issueEditing"
      @saved="issueSaved"
    />

    <IterationPrototypeLinkDialog
      v-if="prototypeIssue"
      :key="`${prototypeIterationId}:${prototypeIssue.id}`"
      v-model="prototypeVisible"
      :iteration-id="prototypeIterationId"
      :issue="prototypeIssue"
      @saved="prototypeSaved"
    />

    <el-dialog v-model="issueDialogVisible" title="关联 CODING 事项" width="min(620px, calc(100% - 28px))">
      <el-form label-position="top"><el-form-item label="CODING 事项链接（可多条）" required><el-input v-model="codingUrl" type="textarea" :rows="5" maxlength="5000" :placeholder="codingIssueUrlPlaceholder" /></el-form-item></el-form>
      <template #footer><el-button @click="issueDialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" :disabled="!extractCodingIssueUrls(codingUrl).length" @click="saveCodingIssue">关联</el-button></template>
    </el-dialog>

    <el-dialog v-model="bindingVisible" title="维护 CODING 链接" width="min(560px, calc(100% - 28px))"
      :close-on-click-modal="!saving" :close-on-press-escape="!saving" :show-close="!saving">
      <el-form label-position="top">
        <el-form-item label="本地事项"><el-input :model-value="bindingIssue?.title" disabled /></el-form-item>
        <el-form-item label="CODING 事项链接" required :error="bindingError">
          <el-input v-model="bindingUrl" maxlength="1000" placeholder="粘贴已有的同类型 CODING 事项链接" @input="bindingError = ''" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="saving" @click="bindingVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" :disabled="!bindingUrl.trim()" @click="saveCodingLink">绑定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="childDialogVisible" :title="childParent ? '新增子事项' : '新增事项'" width="min(680px, calc(100% - 28px))"
      :close-on-click-modal="!saving" :close-on-press-escape="!saving" :show-close="!saving">
      <el-form label-position="top">
        <el-form-item v-if="childParent" label="父事项"><el-input :model-value="childParent.title" disabled /></el-form-item>
        <div v-if="childParent" class="child-entry-row">
          <el-form-item label="录入方式"><el-radio-group v-model="childMode"><el-radio-button value="CREATE">人工创建</el-radio-button><el-radio-button value="LINK">关联 CODING</el-radio-button></el-radio-group></el-form-item>
          <el-form-item v-if="childMode === 'CREATE'" label="CODING 同步" class="child-sync-field">
            <div class="child-sync-option">
              <el-switch
                v-model="childSyncToCoding"
                :disabled="!childAutoSyncAvailability.enabled"
                active-text="创建后同步 CODING"
              />
              <span v-if="!childAutoSyncAvailability.enabled" class="child-sync-reason">{{ childAutoSyncAvailability.reason }}</span>
            </div>
          </el-form-item>
        </div>
        <template v-if="childMode === 'LINK'">
          <el-form-item label="CODING 事项链接（可多条）" required><el-input v-model="childCodingUrl" type="textarea" :rows="5" maxlength="5000" :placeholder="codingIssueUrlPlaceholder" /></el-form-item>
        </template>
        <template v-else>
          <el-form-item v-if="childIssueTypeOptions.length > 1" label="事项类型" required><el-select v-model="childForm.issueType" class="issue-type-select"><el-option v-for="item in childIssueTypeOptions" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
          <el-form-item label="标题" required><el-input v-model="childForm.title" maxlength="256" /></el-form-item>
          <el-form-item label="描述"><el-input v-model="childForm.description" class="markdown-input" type="textarea" :rows="6" resize="vertical" maxlength="4000" show-word-limit spellcheck="false" placeholder="支持 Markdown 格式，例如标题、列表、链接和代码块" /></el-form-item>
          <div v-loading="creationOptionsLoading" class="typed-fields">
            <template v-if="childForm.issueType === 'USER_STORY'">
              <div class="story-field-row">
                <el-form-item label="开发团队" required>
                  <el-input v-if="!childParent" v-model="childForm.developmentTeam" maxlength="128" />
                  <el-select v-else v-model="childForm.developmentTeam" filterable><el-option v-for="item in creationOptions.developmentTeams" :key="item.value" :label="item.label" :value="item.value" /></el-select>
                </el-form-item>
                <el-form-item label="DoD" required>
                  <el-input v-if="!childParent" v-model="childForm.definitionOfDone" maxlength="256" />
                  <el-select v-else v-model="childForm.definitionOfDone" filterable><el-option v-for="item in creationOptions.definitionsOfDone" :key="item.value" :label="item.label" :value="item.value" /></el-select>
                </el-form-item>
              </div>
            </template>
            <template v-if="childForm.issueType === 'SUB_TASK'">
              <div class="sub-task-field-row" :class="{ 'without-task-type': creationOptions.ignoreTaskType }">
                <IterationHoursInput v-model="childForm.estimatedHours" label="预估工时（小时）" />
                <el-form-item v-if="!creationOptions.ignoreTaskType" label="任务类型" required>
                  <el-input v-if="!childParent" v-model="childForm.taskType" maxlength="128" />
                  <el-select v-else v-model="childForm.taskType" filterable class="task-type-control"><el-option v-for="item in creationOptions.taskTypes" :key="item.value" :label="item.label" :value="item.value" /></el-select>
                </el-form-item>
                <el-form-item label="优先级" required><el-select v-model="childForm.priority" class="full-control"><el-option v-for="item in subTaskPriorityOptions" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
              </div>
            </template>
            <template v-if="childForm.issueType === 'DEFECT'">
              <div class="story-field-row">
                <el-form-item label="是否线上 Bug" required>
                  <el-switch v-model="childForm.onlineBug" inline-prompt active-text="是" inactive-text="否" />
                </el-form-item>
                <el-form-item label="Bug 优先级" required>
                  <el-select v-model="childForm.bugPriority" class="full-control">
                    <el-option v-for="item in subTaskPriorityOptions" :key="item.value" :label="item.label" :value="item.label" />
                  </el-select>
                </el-form-item>
              </div>
            </template>
          </div>
        </template>
      </el-form>
      <template #footer><el-button :disabled="saving" @click="childDialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" :disabled="!childSubmitEnabled || creationOptionsLoading" @click="saveChildIssue">{{ childMode === 'LINK' ? '关联' : '创建' }}</el-button></template>
    </el-dialog>

    <el-dialog v-model="parentDialogVisible" title="更改父事项" width="min(640px, calc(100% - 28px))"
      :close-on-click-modal="!saving" :close-on-press-escape="!saving" :show-close="!saving" @closed="resetParentSearch">
      <div class="parent-search-row">
        <el-input v-model="parentKeyword" placeholder="输入父事项 ID 或标题" clearable :disabled="saving" @input="scheduleParentSearch">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button :disabled="saving" @click="parentDialogVisible = false">取消</el-button>
      </div>
      <p v-if="parentSearchLoading" class="muted-text parent-error">搜索中</p>
      <p v-else-if="parentKeyword.trim() && !parentError && !parentCandidates.length" class="muted-text parent-error">没有匹配的父事项</p>
      <div v-else-if="parentCandidates.length" class="parent-results">
        <button v-for="item in parentCandidates" :key="item.issueCode" type="button" class="parent-result" :disabled="saving" @click="changeIssueParent(item)">
          <el-tag size="small" :type="issueTagType(item.issueType)" effect="light">{{ item.issueTypeName }}</el-tag>
          <span><strong v-if="item.issueCode">#{{ item.issueCode }}</strong>{{ item.title }}</span>
        </button>
      </div>
      <p v-if="parentError" class="warning-text parent-error">{{ parentError }}</p>
    </el-dialog>

    <IterationBatchEntryDialog
      v-if="batchParent"
      v-model:submitting="batchSubmitting"
      :iteration-id="id()"
      :parent-issue="batchParent"
      :coding-role="preferencesRef?.codingRole"
      :default-sync-to-coding="preferencesRef?.autoSyncCreatedChildIssue ?? true"
      :priority="preferencesRef?.defaultSubTaskPriority ?? defaultSubTaskPriority"
      @submitted="refreshAfterBatchEntry"
      @closed="batchParent = undefined"
    />

    <el-dialog v-model="worklogDialogVisible" title="登记工时" width="min(520px, calc(100% - 28px))">
      <el-form label-position="top">
        <el-form-item label="子工作项"><el-input :model-value="worklogIssue?.title" disabled /></el-form-item>
        <IterationHoursInput v-model="worklogForm.spendHours" label="使用工时（小时）" />
        <el-form-item label="登记时间" required><el-date-picker v-model="worklogForm.registeredAt" type="datetime" format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DDTHH:mm" class="full-control" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="worklogDialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" :disabled="!worklogSubmitEnabled" @click="saveWorklog">登记</el-button></template>
    </el-dialog>
    <IterationIssueWorklogsDialog v-model="worklogDetailsVisible" :iteration-id="id()" :issue="worklogDetailsIssue"
      :can-edit="!!detail?.permissions.canEdit" @changed="refreshAfterWorklogDeletion" />
    <IterationRemoveIssuesDialog v-model="removeIssuesVisible" :issues="detail?.issues || []" :selected-ids="removingIssueIds"
      :submitting="deletingIssues" :error="removeIssuesError" @confirm="confirmRemoveIssues" />
    <el-dialog v-model="removeFailuresVisible" title="部分事项未移除" width="min(620px, calc(100% - 28px))">
      <p>已移除 {{ removedIssueCount }} 个事项，以下事项已保留。</p>
      <div class="removal-failures" style="max-height: 55vh; overflow: auto; overflow-wrap: anywhere"><p v-for="failure in removeFailures" :key="failure.issueId"><strong>{{ failure.title }}</strong>：{{ failure.reason }}</p></div>
      <template #footer><el-button @click="removeFailuresVisible = false">关闭</el-button></template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref, watch, type Ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowDown, ArrowLeft, Connection, CopyDocument, DArrowLeft, DArrowRight, Delete, Edit, Expand,
  Link, Plus, RefreshRight, Search, Timer, UserFilled
} from '@element-plus/icons-vue'
import {
  addTeamIterationChildIssue, addTeamIterationCodingIssue, addTeamIterationRootIssue, bindTeamIterationIssue, deleteTeamIteration, getTeamIteration,
  getTeamIterationIssueCreationOptions, getTeamIterationIssueStatusOptions, getTeamIterationMemberOptions, getTeamIterationSettings, getTeamIterations, registerTeamIterationIssueWorklog,
  removeTeamIterationIssue, removeTeamIterationIssues, replaceTeamIterationMembers, retryTeamIterationIssueWorklog,
  searchTeamIterationParentIssues, syncTeamIterationCodingIssues, syncTeamIterationIssue, updateTeamIteration, updateTeamIterationIssueParent, updateTeamIterationIssueStatus
} from '@/api/zhaogangIteration'
import type {
  IterationIssueView, TeamIterationCreateChildIssueCommand, TeamIterationDetail, TeamIterationIssue, TeamIterationIssueCreationOptions, TeamIterationIssueType, TeamIterationListItem, TeamIterationRole,
  TeamIterationParentIssueOption, TeamIterationReleasePlan, TeamIterationSelectionOption, TeamIterationStage, TeamIterationTeamOption, TeamIterationUser
} from '@/types/zhaogangIteration'
import type { ZhaogangPreferences, ZhaogangSessionStatus } from '@/types/zhaogang'
import { defaultIterationIssueView, iterationIssueViewOptions } from '@/services/zhaogangPreferences'
import IterationBatchEntryDialog from './components/IterationBatchEntryDialog.vue'
import IterationIssueWorklogsDialog from './components/IterationIssueWorklogsDialog.vue'
import IterationRemoveIssuesDialog from './components/IterationRemoveIssuesDialog.vue'
import type { TeamIterationCodingSyncFailure } from '@/types/zhaogangIteration'
import IterationHoursInput from './components/IterationHoursInput.vue'
import IterationIssueEditorDialog from './components/IterationIssueEditorDialog.vue'
import IterationPrototypeLinkDialog from './components/IterationPrototypeLinkDialog.vue'
import { prototypeLinkError } from './iterationPrototypeLink'
import { defaultSubTaskPriority, subTaskPriorityOptions } from './iterationIssuePriority'
import { preferredIterationTaskType } from './iterationTaskType'
import IterationReleasePanel from './components/IterationReleasePanel.vue'
import {
  formatCodingIssueAssociationResult,
  type CodingIssueAssociationFailure
} from './codingIssueAssociationFeedback'
import {
  canAddChildIssues, canOfferParentChange, canSyncWorkbenchIssueType, childIssueAutoSyncAvailability, codingBacked,
  defaultManualChildIssueType, manualChildIssueTypes
} from './iterationIssueHierarchy'
import {
  buildIterationIssueStatusFilterGroups, filterIterationIssueTree, iterationIssueExpandRowKeys,
  iterationIssueParentIds,
  retainExpandedIterationIssueIds,
  iterationIssueStatusMatchCount as countIterationIssueStatusMatches
} from './iterationIssueStatusFilter'

const route = useRoute()
const router = useRouter()
const preferencesRef = inject<Ref<ZhaogangPreferences>>('zhaogangPreferences')
const sessionRef = inject<Ref<ZhaogangSessionStatus | null>>('zhaogangSession')
const loading = ref(false)
const saving = ref(false)
const syncingCoding = ref(false)
const deletingIssues = ref(false)
const worklogDetailsVisible = ref(false)
const worklogDetailsIssue = ref<TeamIterationIssue>()
const removeIssuesVisible = ref(false)
const removingIssueIds = ref<number[]>([])
const removeIssuesError = ref('')
const removeFailuresVisible = ref(false)
const removeFailures = ref<TeamIterationCodingSyncFailure[]>([])
const removedIssueCount = ref(0)
const openWorklogDetails = (issue: TeamIterationIssue) => {
  worklogDetailsIssue.value = issue; worklogDetailsVisible.value = true
}
const refreshAfterWorklogDeletion = async () => {
  await load('工时已删除，事项汇总刷新失败，请稍后刷新')
}
const detail = ref<TeamIterationDetail>()
const ignoredTaskTypeProjects = ref<Set<string>>()
const selectedIterationId = ref<number>()
const iterationOptions = ref<TeamIterationListItem[]>([])
const iterationSelectorKeyword = ref('')
const iterationOptionsLoading = ref(false)
let iterationOptionsRequestId = 0
let detailRequestId = 0
let iterationOptionsLoaded = false
const releasePanelRef = ref<{ openDrawer: () => void } | null>(null)
const releasePanelMode = ref<'bottom' | 'drawer'>('bottom')
const selectedIssues = ref<TeamIterationIssue[]>([])
const issueViewportQuery = window.matchMedia('(max-width: 640px)')
const narrowIssueViewport = ref(issueViewportQuery.matches)
const updateIssueViewport = (event: MediaQueryListEvent) => { narrowIssueViewport.value = event.matches }
const iterationInfoExpanded = ref(false)
const assigneeFilter = ref<number | 'self' | null>('self')
const preferredIssueView = computed(() => preferencesRef?.value.defaultIterationIssueView ?? defaultIterationIssueView)
const issueView = ref<IterationIssueView>(preferredIssueView.value)
const issueStatusFilters = ref<string[]>([])
const expandedIssueIds = ref<number[]>([])
const filterExpandedIssueIds = ref<number[]>([])
const editVisible = ref(false)
const memberDialogVisible = ref(false)
const memberEditing = ref(false)
const issueDialogVisible = ref(false)
const issueEditVisible = ref(false)
const issueEditing = ref<TeamIterationIssue>()
const bindingVisible = ref(false)
const bindingIssue = ref<TeamIterationIssue>()
const bindingUrl = ref('')
const bindingError = ref('')
const prototypeVisible = ref(false)
const prototypeIssue = ref<TeamIterationIssue>()
const prototypeIterationId = ref(0)
const statusLoadingIssueId = ref<number>()
const statusOptionsByIssue = reactive<Record<number, TeamIterationSelectionOption[]>>({})
const statusValueByIssue = reactive<Record<number, number | undefined>>({})
const childDialogVisible = ref(false)
const childParent = ref<TeamIterationIssue>()
const batchParent = ref<TeamIterationIssue>()
const batchSubmitting = ref(false)
const childMode = ref<'CREATE' | 'LINK'>('CREATE')
const childCodingUrl = ref('')
const childSyncToCoding = ref(false)
const creationOptionsLoading = ref(false)
let creationOptionsRequestId = 0
const creationOptions = reactive<TeamIterationIssueCreationOptions>({
  issueType: 'SUB_TASK', developmentTeams: [], definitionsOfDone: [], taskTypes: [], bugPriorities: [], ignoreTaskType: false
})
const worklogDialogVisible = ref(false)
const worklogIssue = ref<TeamIterationIssue>()
const parentDialogVisible = ref(false)
const parentIssue = ref<TeamIterationIssue>()
const parentKeyword = ref('')
const parentError = ref('')
const parentSearchLoading = ref(false)
const parentCandidates = ref<TeamIterationParentIssueOption[]>([])
let parentSearchRequest = 0
let parentSearchTimer = 0
const codingUrl = ref('')
const membersLoading = ref(false)
const teamOptions = ref<TeamIterationTeamOption[]>([])
const selectedTeamIds = ref<number[]>([])
const selectedByTeam = reactive<Record<number, number[]>>({})
const draftRoles = reactive<Record<string, TeamIterationRole[]>>({})
const editForm = reactive({ name: '', stage: 'NOT_STARTED' as TeamIterationStage, startDate: '', plannedReleaseDate: '' })
const childForm = reactive({ issueType: 'SUB_TASK' as TeamIterationIssueType, title: '', description: '', developmentTeam: '', definitionOfDone: '', estimatedHours: 1 as number | undefined, taskType: '', priority: defaultSubTaskPriority, onlineBug: false, bugPriority: '' })
const worklogForm = reactive({ spendHours: 1 as number | undefined, registeredAt: '' })
const worklogSubmitEnabled = computed(() => worklogForm.spendHours !== undefined && Boolean(worklogForm.registeredAt))
const codingIssueUrlPlaceholder = '可粘贴多条链接，每条以 https:// 开始、detail 结尾\n例如：https://g-iijw5014.coding.net/p/.../issues/xxx/detail'
const stageOptions: Array<{ value: TeamIterationStage, label: string }> = [
  { value: 'NOT_STARTED', label: '未开始' }, { value: 'DEVELOPING', label: '开发中' },
  { value: 'TESTING', label: '测试中' }, { value: 'RELEASED', label: '已上线' }
]
const roleOptions: Array<{ value: TeamIterationRole, label: string }> = [
  { value: 'PRODUCT', label: '产品' }, { value: 'BACKEND', label: '后端' },
  { value: 'FRONTEND', label: '前端' }, { value: 'QA', label: '测试' }
]
const issueTypeOptions: Array<{ value: TeamIterationIssueType, label: string }> = [
  { value: 'REQUIREMENT', label: '需求' }, { value: 'TASK', label: '任务' },
  { value: 'USER_STORY', label: '用户故事' }, { value: 'SUB_TASK', label: '子工作项' },
  { value: 'DEFECT', label: '缺陷' }
]
const childIssueTypeOptions = computed(() => {
  if (!childParent.value) return issueTypeOptions
  const allowed = manualChildIssueTypes(childParent.value.issueType)
  return issueTypeOptions.filter(item => allowed.includes(item.value))
})
const childAutoSyncAvailability = computed(() => childIssueAutoSyncAvailability(childParent.value, childForm.issueType))
const childSubmitEnabled = computed(() => {
  if (childMode.value === 'LINK') return extractCodingIssueUrls(childCodingUrl.value).length > 0
  if (!childForm.title.trim()) return false
  if (childForm.issueType === 'USER_STORY') return Boolean(childForm.developmentTeam.trim() && childForm.definitionOfDone.trim())
  if (childForm.issueType === 'SUB_TASK') {
    return childForm.estimatedHours !== undefined && Boolean(childForm.priority)
      && (creationOptions.ignoreTaskType || Boolean(childForm.taskType.trim()))
  }
  if (childForm.issueType === 'DEFECT') return Boolean(childForm.bugPriority)
  return true
})
const teamById = computed(() => new Map(teamOptions.value.map(team => [team.teamId, team])))
const memberDrafts = computed(() => selectedTeamIds.value.flatMap(teamId => {
  const team = teamById.value.get(teamId)
  return (selectedByTeam[teamId] || []).map(userId => {
    const user = team?.members.find(member => member.userId === userId)
    if (!user || !team) return null
    const key = `${teamId}:${userId}`
    if (!draftRoles[key]) draftRoles[key] = []
    return { key, teamId, teamName: team.teamName, user, roles: draftRoles[key] }
  }).filter((item): item is { key: string, teamId: number, teamName: string, user: TeamIterationUser, roles: TeamIterationRole[] } => Boolean(item))
}))
const id = () => Number(route.params.iterationId)
const visibleIterationOptions = computed(() => {
  const keyword = iterationSelectorKeyword.value.trim().toLocaleLowerCase()
  const current = detail.value
  const options = iterationOptions.value.filter(iteration => iteration.id !== current?.id)
  if (current) options.unshift(current)
  return options.filter(iteration => !keyword || iteration.name.toLocaleLowerCase().includes(keyword))
})
const selectedIssueIds = computed(() => selectedIssues.value.map(issue => issue.id))
const currentUserId = computed(() => sessionRef?.value?.userId)
const assigneeOptions = computed(() => [...new Map((detail.value?.members || [])
  .map(({ user }) => [user.userId, user])).values()].filter(user => user.userId !== currentUserId.value))
const selectedAssigneeUserId = computed(() => assigneeFilter.value === 'self' ? currentUserId.value : assigneeFilter.value ?? undefined)
const issueStatusFilterGroups = computed(() => buildIterationIssueStatusFilterGroups(detail.value?.issues || []))
const availableIssueStatusFilterValues = computed(() => new Set(issueStatusFilterGroups.value.flatMap(group => group.options.map(option => option.value))))
const filteredIssues = computed(() => filterIterationIssueTree(detail.value?.issues || [], {
  view: issueView.value,
  assigneeUserId: selectedAssigneeUserId.value,
  statusValues: issueStatusFilters.value
}))
const filteredIssueParentIds = computed(() => iterationIssueParentIds(filteredIssues.value))
const issueStatusMatchCount = computed(() => countIterationIssueStatusMatches(
  detail.value?.issues || [], issueStatusFilters.value, selectedAssigneeUserId.value
))
const visibleExpandedIssueKeys = computed(() => iterationIssueExpandRowKeys([
  ...expandedIssueIds.value,
  ...filterExpandedIssueIds.value
]))
const hasExpandedIssueBranch = computed(() => {
  const expandedKeys = new Set(visibleExpandedIssueKeys.value)
  return filteredIssues.value.some(issue => issue.children.length > 0 && expandedKeys.has(String(issue.id)))
})
const issueTreeToggleLabel = computed(() => hasExpandedIssueBranch.value ? '全部收起' : '全部展开')

const extractCodingIssueUrls = (value: string) => [...new Set(value.match(/https:\/\/[^\s]*?detail/g)?.map(url => url.trim()) || [])]

const associateCodingIssues = async (urls: string[], parentIssueId?: number) => {
  const failures: CodingIssueAssociationFailure[] = []
  for (const url of urls) {
    try {
      await addTeamIterationCodingIssue(id(), url, parentIssueId)
    } catch (error) {
      failures.push({ url, message: error instanceof Error ? error.message : '关联失败' })
    }
  }
  return { successCount: urls.length - failures.length, failures }
}

const showCodingIssueAssociationFailures = (failures: CodingIssueAssociationFailure[]) => {
  void ElMessageBox.alert(formatCodingIssueAssociationResult(failures), '关联结果', {
    type: 'warning',
    confirmButtonText: '知道了',
    customClass: 'coding-association-result-dialog'
  }).catch(() => undefined)
}

const load = async (refreshFailureMessage?: string) => {
  const iterationId = id()
  const requestId = ++detailRequestId
  const preserveExpansion = detail.value?.id === iterationId
  selectedIterationId.value = iterationId
  loading.value = true
  selectedIssues.value = []
  if (detail.value && detail.value.id !== iterationId) {
    detail.value = undefined
    Object.keys(statusOptionsByIssue).forEach(key => delete statusOptionsByIssue[Number(key)])
    Object.keys(statusValueByIssue).forEach(key => delete statusValueByIssue[Number(key)])
  }
  try {
    const loadedDetail = await getTeamIteration(iterationId)
    if (requestId !== detailRequestId) return
    detail.value = loadedDetail
    if (!iterationOptionsLoaded) void loadIterationOptions()
    if (preserveExpansion) {
      expandedIssueIds.value = retainExpandedIterationIssueIds(expandedIssueIds.value, loadedDetail.issues)
      filterExpandedIssueIds.value = retainExpandedIterationIssueIds(filterExpandedIssueIds.value, loadedDetail.issues)
    } else {
      const expandByDefault = preferencesRef?.value.defaultIterationIssueExpansion === 'expanded'
      expandedIssueIds.value = expandByDefault ? iterationIssueParentIds(loadedDetail.issues) : []
      filterExpandedIssueIds.value = []
    }
  } catch (error) {
    if (requestId === detailRequestId) {
      if (refreshFailureMessage) ElMessage.warning(refreshFailureMessage)
      else ElMessage.error(error instanceof Error ? error.message : '迭代详情加载失败')
    }
  } finally { if (requestId === detailRequestId) loading.value = false }
}

const loadAllIterations = async (stage: TeamIterationStage) => {
  const pageSize = 50
  const items: TeamIterationListItem[] = []
  let pageNumber = 1
  let total = 0
  do {
    const page = await getTeamIterations({ stage, pageNumber, pageSize })
    items.push(...page.items)
    total = page.total
    pageNumber += 1
    if (!page.items.length) break
  } while (items.length < total)
  return items
}

const loadIterationOptions = async () => {
  if (iterationOptionsLoading.value) return
  const requestId = ++iterationOptionsRequestId
  iterationOptionsLoading.value = true
  try {
    const iterations = (await Promise.all(
      (['NOT_STARTED', 'DEVELOPING', 'TESTING'] as TeamIterationStage[]).map(loadAllIterations)
    )).flat()
    const byId = new Map<number, TeamIterationListItem>()
    iterations.forEach(iteration => byId.set(iteration.id, iteration))
    if (requestId !== iterationOptionsRequestId) return
    iterationOptions.value = Array.from(byId.values())
    iterationOptionsLoaded = true
  } catch (error) {
    if (requestId === iterationOptionsRequestId) {
      ElMessage.error(error instanceof Error ? error.message : '迭代选项加载失败')
    }
  } finally {
    if (requestId === iterationOptionsRequestId) iterationOptionsLoading.value = false
  }
}

const filterIterationOptions = (keyword: string) => {
  iterationSelectorKeyword.value = keyword
}

const onIterationSelectorVisibleChange = (visible: boolean) => {
  iterationSelectorKeyword.value = ''
  if (visible) void loadIterationOptions()
}

const switchIteration = async (iterationId: number) => {
  if (!iterationId || iterationId === id()) return
  await router.push(`/zhaogang/iterations/${iterationId}`)
}

const stageLabel = (stage: TeamIterationStage) => stageOptions.find(item => item.value === stage)?.label || stage

const openEdit = () => {
  if (!detail.value) return
  Object.assign(editForm, { name: detail.value.name, stage: detail.value.stage, startDate: detail.value.startDate || '', plannedReleaseDate: detail.value.plannedReleaseDate || '' })
  editVisible.value = true
}

const saveEdit = async () => {
  if (!detail.value || !editForm.name.trim()) return
  saving.value = true
  try {
    detail.value = await updateTeamIteration(id(), { versionNo: detail.value.versionNo, name: editForm.name.trim(), stage: editForm.stage, startDate: editForm.startDate || undefined, plannedReleaseDate: editForm.plannedReleaseDate || undefined })
    editVisible.value = false
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '迭代保存失败') } finally { saving.value = false }
}

const openMemberViewer = () => { memberEditing.value = false; memberDialogVisible.value = true }

const startMemberEdit = async () => {
  if (!detail.value) return
  Object.keys(selectedByTeam).forEach(key => delete selectedByTeam[Number(key)])
  Object.keys(draftRoles).forEach(key => delete draftRoles[key])
  membersLoading.value = true
  try {
    teamOptions.value = await getTeamIterationMemberOptions()
    const selected = new Set<number>()
    detail.value.members.forEach(member => {
      if (member.team.id <= 0) return
      selected.add(member.team.id)
      selectedByTeam[member.team.id] = [...(selectedByTeam[member.team.id] || []), member.user.userId]
      draftRoles[`${member.team.id}:${member.user.userId}`] = [...member.roles]
    })
    selectedTeamIds.value = [...selected]
    memberEditing.value = true
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '团队成员加载失败') }
  finally { membersLoading.value = false }
}

watch(selectedTeamIds, ids => { Object.keys(selectedByTeam).forEach(key => { if (!ids.includes(Number(key))) delete selectedByTeam[Number(key)] }) })

const saveMembers = async () => {
  if (!detail.value) return
  saving.value = true
  try {
    detail.value = await replaceTeamIterationMembers(id(), detail.value.versionNo, memberDrafts.value.map(item => ({ teamId: item.teamId, userId: item.user.userId, roles: item.roles })))
    memberEditing.value = false
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '成员保存失败') }
  finally { saving.value = false }
}

const saveCodingIssue = async () => {
  const urls = extractCodingIssueUrls(codingUrl.value)
  if (!urls.length) {
    ElMessage.error('请填写以 https:// 开始并以 detail 结尾的 CODING 链接')
    return
  }
  saving.value = true
  try {
    const result = await associateCodingIssues(urls)
    await load()
    if (!result.failures.length) {
      codingUrl.value = ''
      issueDialogVisible.value = false
      ElMessage.success(`已关联 ${result.successCount} 条 CODING 事项`)
    } else {
      codingUrl.value = result.failures.map(item => item.url).join('\n')
      showCodingIssueAssociationFailures(result.failures)
    }
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : 'CODING 事项关联失败') }
  finally { saving.value = false }
}

const openIssueEditor = (issue: TeamIterationIssue) => {
  issueEditing.value = issue
  issueEditVisible.value = true
}

const toggleIssueBranches = () => {
  expandedIssueIds.value = hasExpandedIssueBranch.value ? [] : filteredIssueParentIds.value
  filterExpandedIssueIds.value = []
}

const handleIssueExpandChange = (issue: TeamIterationIssue, expanded: boolean) => {
  const expandedIds = new Set(expandedIssueIds.value)
  if (expanded) expandedIds.add(issue.id)
  else expandedIds.delete(issue.id)
  expandedIssueIds.value = [...expandedIds]
  if (!expanded) filterExpandedIssueIds.value = filterExpandedIssueIds.value.filter(issueId => issueId !== issue.id)
}

const expandIssueAfterChildAdded = (issueId: number) => {
  if (!detail.value || !iterationIssueParentIds(detail.value.issues).includes(issueId)) return
  expandedIssueIds.value = [...new Set([...expandedIssueIds.value, issueId])]
}

const issueSaved = () => { void load() }

const refreshAfterBatchEntry = async (iterationId: number, parentIssueId: number) => {
  if (id() !== iterationId) return
  await load('批量录入后刷新详情失败，请稍后刷新')
  if (id() === iterationId) expandIssueAfterChildAdded(parentIssueId)
}

const findIssueByCode = (issues: TeamIterationIssue[], issueCode: number): TeamIterationIssue | undefined => {
  for (const issue of issues) {
    if (issue.issueCode === issueCode) return issue
    const nested = findIssueByCode(issue.children || [], issueCode)
    if (nested) return nested
  }
  return undefined
}

const resetParentSearch = () => {
  window.clearTimeout(parentSearchTimer)
  parentSearchRequest += 1
  parentKeyword.value = ''
  parentError.value = ''
  parentSearchLoading.value = false
  parentCandidates.value = []
}

const scheduleParentSearch = () => {
  window.clearTimeout(parentSearchTimer)
  parentError.value = ''
  const keyword = parentKeyword.value.trim()
  const moving = parentIssue.value
  if (!keyword || !moving) {
    parentSearchRequest += 1
    parentSearchLoading.value = false
    parentCandidates.value = []
    return
  }
  parentSearchTimer = window.setTimeout(() => { void runParentSearch(moving.id, keyword) }, 300)
}

const runParentSearch = async (issueId: number, keyword: string) => {
  const requestId = ++parentSearchRequest
  const iterationId = id()
  parentSearchLoading.value = true
  try {
    const options = await searchTeamIterationParentIssues(iterationId, issueId, keyword)
    if (requestId !== parentSearchRequest || id() !== iterationId || parentKeyword.value.trim() !== keyword) return
    parentCandidates.value = options
  } catch (error) {
    if (requestId === parentSearchRequest && id() === iterationId) {
      parentCandidates.value = []
      parentError.value = error instanceof Error ? error.message : '查询 CODING 父事项失败'
    }
  } finally {
    if (requestId === parentSearchRequest) parentSearchLoading.value = false
  }
}

const openParentDialog = (issue: TeamIterationIssue) => {
  parentIssue.value = issue
  resetParentSearch()
  parentDialogVisible.value = true
}

const changeIssueParent = async (parent: TeamIterationParentIssueOption) => {
  const moving = parentIssue.value
  if (!moving || saving.value) return
  const iterationId = id()
  saving.value = true
  parentError.value = ''
  try {
    await updateTeamIterationIssueParent(iterationId, moving.id, parent.issueCode)
    if (id() !== iterationId) return
    parentDialogVisible.value = false
    await load()
    const localParent = (detail.value?.issues || []).length
      ? findIssueByCode(detail.value?.issues || [], parent.issueCode)
      : undefined
    if (localParent) expandIssueAfterChildAdded(localParent.id)
    ElMessage.success(codingBacked(moving) && !moving.manuallyLinked ? '已更换父事项并同步 CODING' : '已更换父事项')
  } catch (error) {
    if (id() === iterationId) parentError.value = error instanceof Error ? error.message : '更换父事项失败'
  } finally {
    saving.value = false
  }
}

const releasePlanAdded = (releasePlan: TeamIterationReleasePlan) => {
  if (!detail.value || detail.value.releasePlans.some(item => item.id === releasePlan.id)) return
  detail.value.releasePlans = [...detail.value.releasePlans, releasePlan]
}

const releasePlanRemoved = (releasePlanId: number) => {
  if (!detail.value) return
  detail.value.releasePlans = detail.value.releasePlans.filter(item => item.id !== releasePlanId)
}

const openReleaseDrawer = () => { releasePanelRef.value?.openDrawer() }
const onReleasePanelModeChange = (mode: 'bottom' | 'drawer') => { releasePanelMode.value = mode }

const loadStatusOptions = async (issue: TeamIterationIssue) => {
  if (statusOptionsByIssue[issue.id]) return
  statusLoadingIssueId.value = issue.id
  try {
    const options = await getTeamIterationIssueStatusOptions(id(), issue.id)
    statusOptionsByIssue[issue.id] = options
    const current = options.find(item => item.label === issue.statusName)
    if (current) statusValueByIssue[issue.id] = Number(current.value)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : 'CODING 状态加载失败')
  } finally { statusLoadingIssueId.value = undefined }
}

const onStatusDropdownVisible = (issue: TeamIterationIssue, visible: boolean) => {
  if (visible) void loadStatusOptions(issue)
}

const onStatusChanged = (issue: TeamIterationIssue, value: string | number) => {
  void saveIssueStatus(issue, Number(value))
}

const saveIssueStatus = async (issue: TeamIterationIssue, statusId: number) => {
  if (!statusId) return
  saving.value = true
  try {
    await updateTeamIterationIssueStatus(id(), issue.id, statusId)
    await load()
    ElMessage.success('CODING 状态已更新')
  } catch (error) {
    statusValueByIssue[issue.id] = undefined
    ElMessage.error(error instanceof Error ? error.message : 'CODING 状态同步失败')
  }
  finally { saving.value = false }
}

const resetTypedCreationFields = () => Object.assign(childForm, {
  developmentTeam: '', definitionOfDone: '', estimatedHours: 1, taskType: '',
  priority: (childParent.value && preferencesRef?.value.defaultSubTaskPriority) || defaultSubTaskPriority,
  onlineBug: false, bugPriority: '中'
})

const openIssueCreation = (issueType: TeamIterationIssueType, parent?: TeamIterationIssue) => {
  childParent.value = parent
  childMode.value = 'CREATE'
  childCodingUrl.value = ''
  Object.assign(childForm, { issueType, title: '', description: '' })
  resetTypedCreationFields()
  childSyncToCoding.value = childAutoSyncAvailability.value.enabled && (preferencesRef?.value.autoSyncCreatedChildIssue ?? true)
  childDialogVisible.value = true
  void loadCreationOptions()
}

const openRootIssueEditor = () => openIssueCreation('REQUIREMENT')
const openChildEditor = (issue: TeamIterationIssue) => {
  const defaultType = defaultManualChildIssueType(issue.issueType, preferencesRef?.value.defaultRequirementChildType)
  if (defaultType) openIssueCreation(defaultType, issue)
}

const saveCodingLink = async () => {
  if (!bindingIssue.value || !bindingUrl.value.trim() || saving.value) return
  const iterationId = id()
  saving.value = true
  bindingError.value = ''
  try {
    const updated = await bindTeamIterationIssue(iterationId, bindingIssue.value.id, bindingUrl.value.trim())
    if (id() !== iterationId) return
    const issue = findIssue(detail.value?.issues || [], updated.id)
    if (issue) Object.assign(issue, updated, { children: issue.children })
    bindingVisible.value = false
    await load()
    ElMessage.success('已绑定 CODING 事项')
  } catch (error) {
    if (id() === iterationId) bindingError.value = error instanceof Error ? error.message : 'CODING 链接绑定失败'
  } finally { saving.value = false }
}

const saveChildIssue = async () => {
  if (!childSubmitEnabled.value || saving.value) return
  const iterationId = id()
  const parentIssueId = childParent.value?.id
  const shouldExpandParent = parentIssueId !== undefined && !visibleExpandedIssueKeys.value.includes(String(parentIssueId))
  saving.value = true
  try {
    if (childMode.value === 'LINK') {
      const urls = extractCodingIssueUrls(childCodingUrl.value)
      const result = await associateCodingIssues(urls, parentIssueId)
      await load()
      if (result.successCount && parentIssueId !== undefined && shouldExpandParent) expandIssueAfterChildAdded(parentIssueId)
      if (!result.failures.length) {
        childCodingUrl.value = ''
        childDialogVisible.value = false
        ElMessage.success(`已关联 ${result.successCount} 条 CODING 子事项`)
      } else {
        childCodingUrl.value = result.failures.map(item => item.url).join('\n')
        showCodingIssueAssociationFailures(result.failures)
      }
    } else {
      const syncRequested = childAutoSyncAvailability.value.enabled && childSyncToCoding.value
      const command: Omit<TeamIterationCreateChildIssueCommand, 'syncToCoding'> = {
        issueType: childForm.issueType, title: childForm.title.trim(), description: childForm.description || undefined,
        developmentTeam: childForm.issueType === 'USER_STORY' ? childForm.developmentTeam : undefined,
        definitionOfDone: childForm.issueType === 'USER_STORY' ? childForm.definitionOfDone : undefined,
        estimatedHours: childForm.issueType === 'SUB_TASK' ? childForm.estimatedHours : undefined,
        taskType: childForm.issueType === 'SUB_TASK' && !creationOptions.ignoreTaskType ? childForm.taskType : undefined,
        priority: childForm.issueType === 'SUB_TASK' ? childForm.priority : undefined,
        onlineBug: childForm.issueType === 'DEFECT' ? childForm.onlineBug : undefined,
        bugPriority: childForm.issueType === 'DEFECT' ? childForm.bugPriority : undefined
      }
      const created = parentIssueId === undefined
        ? await addTeamIterationRootIssue(iterationId, command)
        : await addTeamIterationChildIssue(iterationId, parentIssueId, { ...command, syncToCoding: syncRequested })
      if (id() !== iterationId) return
      childDialogVisible.value = false
      await load()
      if (parentIssueId !== undefined && shouldExpandParent) expandIssueAfterChildAdded(parentIssueId)
      if (!syncRequested) ElMessage.success(parentIssueId === undefined ? '事项已创建' : '子事项已创建')
      else if (created.syncStatus === 'SYNCED') ElMessage.success('子事项已创建并同步 CODING')
      else if (created.syncStatus === 'UNKNOWN') ElMessage.warning(created.syncMessage || '子事项已创建，CODING 同步结果不确定，请先核对后再处理')
      else ElMessage.warning(created.syncMessage || '子事项已创建，但自动同步 CODING 失败，可通过更多操作重试')
    }
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '事项创建失败') }
  finally { saving.value = false }
}

const loadCreationOptions = async () => {
  const requestId = ++creationOptionsRequestId
  const issueType = childForm.issueType
  Object.assign(creationOptions, { issueType, developmentTeams: [], definitionsOfDone: [], taskTypes: [],
    bugPriorities: [], ignoreTaskType: false })
  creationOptionsLoading.value = false
  const parent = childParent.value
  if (!parent || childMode.value !== 'CREATE') return
  creationOptionsLoading.value = true
  try {
    const options = await getTeamIterationIssueCreationOptions(id(), parent.id, issueType)
    if (requestId !== creationOptionsRequestId || childMode.value !== 'CREATE'
      || childParent.value?.id !== parent.id || childForm.issueType !== issueType) return
    Object.assign(creationOptions, options)
    if (issueType === 'USER_STORY') {
      const normalizeLabel = (value: string) => value.trim().replace(/\s+/g, '').toLowerCase()
      const workbenchTeamNames = new Set((detail.value?.members || [])
        .filter(member => member.team.id > 0 && member.team.name)
        .map(member => normalizeLabel(member.team.name)))
      const matchingTeam = creationOptions.developmentTeams.find(item =>
        workbenchTeamNames.has(normalizeLabel(item.label)) || workbenchTeamNames.has(normalizeLabel(item.value)))
      const releasedDoD = creationOptions.definitionsOfDone.find(item =>
        normalizeLabel(item.label) === '上线完成' || normalizeLabel(item.value) === '上线完成')
      childForm.developmentTeam ||= matchingTeam?.value || creationOptions.developmentTeams[0]?.value || ''
      childForm.definitionOfDone ||= releasedDoD?.value || creationOptions.definitionsOfDone[0]?.value || ''
    } else if (issueType === 'SUB_TASK' && !creationOptions.ignoreTaskType) {
      childForm.taskType ||= preferredIterationTaskType(creationOptions.taskTypes, preferencesRef?.value.codingRole)
        || creationOptions.taskTypes[0]?.value || ''
    }
  } catch (error) {
    if (requestId === creationOptionsRequestId) {
      ElMessage.error(error instanceof Error ? error.message : 'CODING 事项字段加载失败')
    }
  } finally { if (requestId === creationOptionsRequestId) creationOptionsLoading.value = false }
}

watch(() => childForm.issueType, () => {
  resetTypedCreationFields()
  if (childDialogVisible.value) void loadCreationOptions()
})
watch(childMode, () => { if (childDialogVisible.value) void loadCreationOptions() })
watch(() => childAutoSyncAvailability.value.enabled, enabled => {
  childSyncToCoding.value = enabled && (preferencesRef?.value.autoSyncCreatedChildIssue ?? true)
})
watch(availableIssueStatusFilterValues, availableValues => {
  const retainedFilters = issueStatusFilters.value.filter(value => availableValues.has(value))
  if (retainedFilters.length !== issueStatusFilters.value.length) issueStatusFilters.value = retainedFilters
})
watch([assigneeFilter, issueView, issueStatusFilters], () => {
  const focusMatches = selectedAssigneeUserId.value !== undefined || issueView.value === 'completed'
    || (issueView.value === 'custom' && issueStatusFilters.value.length > 0)
  filterExpandedIssueIds.value = focusMatches ? filteredIssueParentIds.value : []
}, { deep: true })
watch(assigneeOptions, options => {
  const selected = assigneeFilter.value
  if (detail.value && typeof selected === 'number' && !options.some(user => user.userId === selected)) {
    assigneeFilter.value = 'self'
  }
})

const localMinute = () => {
  const value = new Date()
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

const openWorklogEditor = (issue: TeamIterationIssue) => {
  worklogIssue.value = issue
  const remainingHours = (issue.estimatedHours ?? 0) - recordedWorklogHours(issue)
  Object.assign(worklogForm, { spendHours: remainingHours > 0 ? remainingHours : 1, registeredAt: localMinute() })
  worklogDialogVisible.value = true
}

const saveWorklog = async () => {
  const { spendHours, registeredAt } = worklogForm
  if (!worklogIssue.value || spendHours === undefined || !registeredAt || saving.value) return
  saving.value = true
  try {
    await registerTeamIterationIssueWorklog(id(), worklogIssue.value.id, { spendHours, registeredAt })
    worklogDialogVisible.value = false
    await load()
    ElMessage.success('工时已登记并同步 CODING')
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '工时登记失败') }
  finally { saving.value = false }
}

const retryWorklog = async (issue: TeamIterationIssue, worklogId: number) => {
  saving.value = true
  try { await retryTeamIterationIssueWorklog(id(), issue.id, worklogId); await load(); ElMessage.success('工时同步成功') }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : '工时同步失败') }
  finally { saving.value = false }
}

const syncIssue = async (issue: TeamIterationIssue) => {
  try {
    await ElMessageBox.confirm(`确认将“${issue.title}”同步到 CODING？`, '同步事项', { type: 'warning' })
    saving.value = true
    await syncTeamIterationIssue(id(), issue.id)
    await load()
    ElMessage.success('同步成功')
  } catch (error) { if (error instanceof Error) ElMessage.error(error.message) }
  finally { saving.value = false }
}

const syncCodingIssues = async () => {
  try {
    await ElMessageBox.confirm('将以 CODING 最新数据覆盖当前迭代中已关联事项。人工补绑的事项保留在 Dev Hub 中的父子关系。', '同步 CODING 事项', { type: 'warning' })
    syncingCoding.value = true
    const result = await syncTeamIterationCodingIssues(id())
    await load()
    const summary = `同步完成：成功 ${result.successCount} 项，失败 ${result.failureCount} 项`
    if (result.failureCount) {
      const details = result.failures.map(item => `· ${item.title}：${item.reason}`).join('\n')
      await ElMessageBox.alert(`${summary}\n\n${details}`, '同步结果', { type: 'warning' })
    } else {
      ElMessage.success(summary)
    }
  } catch (error) {
    if (error instanceof Error && error.message !== 'cancel') ElMessage.error(error.message)
  } finally { syncingCoding.value = false }
}

const handleIssueCommand = (command: string) => {
  const [action, rawId] = command.split(':')
  const issue = findIssue(detail.value?.issues || [], Number(rawId))
  if (!issue) return
  if (action === 'sync') void syncIssue(issue)
  else if (action === 'bind' && canBindCoding(issue)) {
    bindingIssue.value = issue
    bindingUrl.value = ''
    bindingError.value = ''
    bindingVisible.value = true
  } else if (action === 'worklog') openWorklogEditor(issue)
  else if (action === 'prototype') openPrototype(issue)
  else if (action === 'open' && issue.url) openCoding(issue.url)
  else if (action === 'parent' && canChangeParent(issue)) openParentDialog(issue)
  else if (action === 'remove') void removeIssue(issue)
}

const prototypeSaved = (url: string, issueId: number, iterationId: number) => {
  if (detail.value?.id !== iterationId) return
  const issue = findIssue(detail.value.issues, issueId)
  if (issue) issue.prototypeUrl = url
}

const openPrototype = (issue: TeamIterationIssue) => {
  if (issue.prototypeUrl?.trim()) {
    const error = prototypeLinkError(issue.prototypeUrl, true)
    if (error) { ElMessage.error(error); return }
    window.open(issue.prototypeUrl.trim(), '_blank', 'noopener,noreferrer')
    return
  }
  prototypeIterationId.value = id()
  prototypeIssue.value = issue
  prototypeVisible.value = true
}

const findIssue = (issues: TeamIterationIssue[], issueId: number): TeamIterationIssue | undefined => {
  for (const issue of issues) {
    if (issue.id === issueId) return issue
    const nested = findIssue(issue.children, issueId)
    if (nested) return nested
  }
  return undefined
}

const handleIssueSelectionChange = (issues: TeamIterationIssue[]) => {
  selectedIssues.value = issues
}

const openRemoveIssues = (issueIds: number[]) => {
  if (!issueIds.length || deletingIssues.value) return
  removingIssueIds.value = [...issueIds]; removeIssuesError.value = ''; removeIssuesVisible.value = true
}
const removeSelectedIssues = () => openRemoveIssues(selectedIssueIds.value)
const removeIssue = (issue: TeamIterationIssue) => openRemoveIssues([issue.id])
const confirmRemoveIssues = async (deleteCoding: boolean, expectedIssueIds: number[]) => {
  if (deletingIssues.value) return
  const iterationId = id()
  deletingIssues.value = true; removeIssuesError.value = ''
  try {
    const result = await removeTeamIterationIssues(iterationId, removingIssueIds.value, deleteCoding, expectedIssueIds)
    if (iterationId !== id()) return
    removeIssuesVisible.value = false
    removedIssueCount.value = result.removedIssueIds.length
    removeFailures.value = result.failures
    if (result.failures.length) removeFailuresVisible.value = true
    else ElMessage.success(`已移除 ${result.removedIssueIds.length} 个迭代事项`)
    await load('移除结果已保存，列表刷新失败，请稍后刷新')
  } catch (error) {
    if (iterationId === id()) removeIssuesError.value = error instanceof Error ? error.message : '移除失败，请稍后重试'
  } finally { deletingIssues.value = false }
}

const removeIteration = async () => {
  try {
    await ElMessageBox.confirm('删除后该迭代将不再显示，CODING 事项不会被修改。', '删除迭代', { type: 'warning' })
    await deleteTeamIteration(id())
    await router.push('/zhaogang/iterations')
  } catch (error) { if (error instanceof Error) ElMessage.error(error.message) }
}

const canAddChildren = (issue: TeamIterationIssue) => canAddChildIssues(issue.issueType)
const canChangeParent = (issue: TeamIterationIssue) => canOfferParentChange(issue)
const canSync = (issue: TeamIterationIssue) => issue.source === 'WORKBENCH' && (issue.syncStatus === 'PENDING' || issue.syncStatus === 'FAILED') && canSyncWorkbenchIssueType(issue.issueType)
const canBindCoding = (issue: TeamIterationIssue) => issue.source === 'WORKBENCH'
  && !issue.url && !issue.issueCode && issue.syncStatus !== 'SYNCING'
const canModifyCoding = codingBacked
const canRegisterWorklog = (issue: TeamIterationIssue) => issue.issueType === 'SUB_TASK' && canModifyCoding(issue)
const localWorklogTotal = (issue: TeamIterationIssue) => issue.worklogs.reduce((sum, item) => sum + Number(item.spendHours || 0), 0)
const recordedWorklogHours = (issue: TeamIterationIssue) => Number(issue.recordedHours ?? localWorklogTotal(issue))
const worklogTotal = (issue: TeamIterationIssue) => recordedWorklogHours(issue).toFixed(2).replace(/\.00$/, '')
const worklogCount = (issue: TeamIterationIssue) => Number(issue.recordedWorklogCount ?? issue.worklogs.length)
const failedWorklogs = (issue: TeamIterationIssue) => issue.worklogs.filter(item => item.syncStatus === 'FAILED')
const issueLevels = computed(() => {
  const levels = new Map<number, number>()
  const visit = (issues: TeamIterationIssue[], level: number) => {
    issues.forEach(issue => {
      levels.set(issue.id, level)
      if (issue.children.length) visit(issue.children, level + 1)
    })
  }
  visit(detail.value?.issues || [], 0)
  return levels
})
const issueLevel = (issue: TeamIterationIssue) => issueLevels.value.get(issue.id) || 0
const issueRowClass = ({ row }: { row: TeamIterationIssue }) => `issue-level-${Math.min(issueLevel(row), 2)}`
const openCoding = (url: string) => window.open(url, '_blank', 'noopener')
const copyIssueTitle = async ({ issueCode, title }: TeamIterationIssue) => {
  try {
    await navigator.clipboard.writeText(issueCode ? `#${issueCode} ${title}` : title)
    ElMessage.success('已复制标题')
  } catch {
    ElMessage.error('复制标题失败')
  }
}
const roleLabel = (value: TeamIterationRole) => roleOptions.find(item => item.value === value)?.label || value
const issueTagType = (value: TeamIterationIssueType) => value === 'DEFECT' ? 'danger' : value === 'USER_STORY' ? 'warning' : value === 'SUB_TASK' ? 'success' : value === 'TASK' ? 'info' : 'primary'
const formatDate = (value: string) => value?.replace('T', ' ').slice(0, 16) || '未设置'

onMounted(async () => {
  issueViewportQuery.addEventListener('change', updateIssueViewport)
  void load()
  const settings = await getTeamIterationSettings().catch(() => undefined)
  ignoredTaskTypeProjects.value = new Set(settings?.ignoreTaskTypeProjects)
})
onBeforeUnmount(() => issueViewportQuery.removeEventListener('change', updateIssueViewport))
onBeforeRouteLeave(() => !batchSubmitting.value)
onBeforeRouteUpdate((to, from) => to.params.iterationId === from.params.iterationId || !batchSubmitting.value)
watch(() => route.params.iterationId, () => {
  iterationInfoExpanded.value = false
  assigneeFilter.value = 'self'
  issueView.value = preferredIssueView.value
  issueStatusFilters.value = []
  worklogDetailsVisible.value = false; removeIssuesVisible.value = false; removeFailuresVisible.value = false
  prototypeVisible.value = false
  bindingVisible.value = false
  childDialogVisible.value = false
  batchParent.value = undefined
  void load()
})
</script>

<style scoped>
.iteration-detail-view { display: flex; box-sizing: border-box; width: 100%; height: 100%; min-width: 0; min-height: 0; flex-direction: column; overflow: hidden; }
.detail-loading-state { min-height: 420px; padding: 28px 18px; background: #fff; border: 1px solid #e2e7ee; border-radius: 6px; }.detail-loading-state p { margin: 16px 0 0; color: #718097; font-size: 14px; text-align: center; }
.detail-header,.detail-heading,.title-row,.detail-meta,.header-actions,.section-header,.section-header>div,.member-cell,.role-list { display: flex; align-items: center; gap: 10px; }
.detail-header { align-items: flex-start; justify-content: space-between; gap: 12px; padding: 8px 12px; }
.detail-heading,.title-block,.title-row { min-width: 0; }
.detail-heading { --iteration-title-height: 34px; align-items: flex-start; flex: 1 1 auto; }
.back-button { flex: 0 0 auto; min-height: var(--iteration-title-height); }
.title-block { flex: 1 1 auto; }
.iteration-selector { width: 320px; min-width: 0; max-width: 100%; }
.iteration-selector :deep(.el-select__wrapper) { min-height: var(--iteration-title-height); padding: 0 11px; font-size: 22px; background: transparent; box-shadow: none; }
.iteration-selector :deep(.el-select__caret) { color: #718097; }
.iteration-selector :deep(.el-select__selected-item) { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.iteration-option { display: flex; align-items: center; justify-content: space-between; gap: 16px; width: 100%; }
.iteration-option-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.iteration-option-stage { flex: 0 0 auto; color: #8a96a8; font-size: 12px; }
.title-row :deep(.el-tag) { flex: 0 0 auto; }
.detail-meta-toggle { --el-button-text-color: #69768a; flex: none; }
.detail-meta-toggle .el-icon { margin-left: 4px; }
.detail-meta-toggle .is-expanded { transform: rotate(180deg); }
.detail-meta { flex-wrap: wrap; gap: 5px 18px; margin-top: 7px; color: #617087; font-size: 12px; }
.detail-meta span,.detail-meta button { display: inline-flex; align-items: center; gap: 5px; padding: 0; color: inherit; line-height: 1.4; white-space: nowrap; background: transparent; border: 0; }
.detail-meta small { color: #98a2b2; font-size: 12px; }
.detail-meta button { cursor: pointer; }
.detail-meta button:hover { color: #2878ed; }
.header-actions { flex-wrap: wrap; justify-content: flex-end; }
.header-actions :deep(.el-select) { width: 130px; }
.issue-section { display: flex; min-height: 0; flex: 1 1 auto; flex-direction: column; overflow: hidden; background: #fff; }
.issue-table-viewport { min-height: 0; flex: 1 1 auto; overflow: hidden; }
.issue-table-viewport :deep(.el-empty) { height: 100%; padding: 0; }
.section-header { justify-content: space-between; padding: 8px 12px; }
.section-header h3 { white-space: nowrap; }
.section-toolbar { justify-content: flex-end; flex-wrap: wrap; }
.issue-assignee-filter { width: 180px; }
.issue-view-filter { width: 155px; }
.issue-status-filter { width: 220px; }
.filter-result { color: #7b8798; font-size: 12px; white-space: nowrap; }
.parent-search-row { display: flex; gap: 8px; }
.parent-search-row .el-input { flex: 1; }
.parent-results { margin-top: 8px; max-height: 320px; overflow: auto; border: 1px solid var(--el-border-color); }
.parent-result { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; border: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.parent-result:hover { background: var(--el-fill-color-light); }
.parent-result strong { margin-right: 6px; }
.parent-error { margin: 8px 0 0; }
.issue-actions { display: flex; align-items: center; justify-content: flex-end; gap: 0; width: max-content; margin-left: auto; white-space: nowrap; }
.issue-actions :deep(.el-button) { margin: 0; padding-right: 1px; padding-left: 1px; }
.issue-actions :deep(.el-button > span) { margin-left: 2px; }
.section-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.section-actions :deep(.el-button + .el-button) { margin-left: 0; }
.section-header h3 { margin: 0; font-size: 17px; }
.section-header span { color: #8994a5; font-size: 12px; }
:deep(.issue-type-column .cell) { padding-right: 4px; padding-left: 8px; text-align: left; white-space: nowrap; }
.issue-type-header { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.issue-type-header :deep(.el-icon) { transform: rotate(90deg); }
:deep(.issue-level-1 .issue-type-column .el-table__indent) { padding-left: 6px !important; }
:deep(.issue-level-2 .issue-type-column .el-table__indent) { padding-left: 12px !important; }
:deep(.issue-type-column .el-table__expand-icon) { margin-right: 4px; }
.issue-content { min-width: 0; }
.issue-heading { display: flex; align-items: flex-start; gap: 4px; }
.issue-link { display: grid; min-width: 0; gap: 5px; padding: 0; color: #27364b; text-align: left; overflow-wrap: anywhere; background: transparent; border: 0; cursor: pointer; }
.issue-copy-button { flex: none; min-width: 24px; min-height: 24px; }
.issue-link.static { cursor: default; }
.issue-link span,.warning-text,.muted-text { color: #8994a5; font-size: 12px; }
.warning-text { line-height: 1.4; }
.status-select { width: 100%; }
.issue-description { max-width: 560px; margin: 7px 0 0; overflow: hidden; color: #69768a; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.issue-meta { display: grid; gap: 4px; color: #69768a; font-size: 12px; }
.worklog-details-link { justify-self: start; padding: 0; color: var(--el-color-primary); font: inherit; line-height: inherit; text-align: left; background: transparent; border: 0; cursor: pointer; }
.worklog-details-link:hover { color: var(--el-color-primary-light-3); }
.worklog-details-link:focus-visible { outline: 2px solid var(--el-color-primary-light-5); outline-offset: 2px; }
.retry-link { width: fit-content; padding: 0; color: #d14949; font-size: 12px; background: transparent; border: 0; cursor: pointer; }
.typed-fields { min-height: 44px; }
.child-entry-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 24px; align-items: start; }
.child-sync-field { min-width: 260px; justify-self: end; }
.child-sync-option { display: grid; gap: 5px; }
.child-sync-reason { color: #8994a5; font-size: 12px; line-height: 1.4; }
.issue-type-select { width: 180px; }
.sub-task-field-row { display: grid; grid-template-columns: 140px minmax(0, 1fr) 120px; gap: 16px; align-items: start; }
.sub-task-field-row.without-task-type { grid-template-columns: 140px 120px; }
@media(max-width:640px){.sub-task-field-row.without-task-type{grid-template-columns:1fr}}
.task-type-control { width: 220px; }
.story-field-row { display: grid; grid-template-columns: repeat(2,minmax(0,220px)); gap: 16px; }
.story-field-row :deep(.el-select) { width: 100%; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
.full-control { width: 100%; }
.markdown-input :deep(.el-textarea__inner) {
  min-height: 144px;
  line-height: 1.6;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.member-editor-table { margin-top: 14px; }
.role-list { flex-wrap: wrap; }
:global(.coding-association-result-dialog .el-message-box__message p) { overflow-wrap: anywhere; white-space: pre-wrap; }
@media(max-width:1100px){.detail-header{flex-wrap:wrap}.header-actions{width:100%;justify-content:flex-end}}
@media(max-width:640px){.detail-header{display:block}.detail-heading{gap:4px}.back-button{padding-right:4px;padding-left:0}.iteration-selector{width:100%;min-width:0}.iteration-selector :deep(.el-select__wrapper){font-size:20px}.detail-meta{gap:4px 12px}.header-actions{width:auto;justify-content:flex-start;margin-top:8px}.form-grid,.story-field-row,.sub-task-field-row,.child-entry-row{grid-template-columns:1fr}.child-sync-field{min-width:0;justify-self:stretch}.task-type-control{width:100%}}
@media(max-width:640px){.section-header{display:block}.section-toolbar{justify-content:flex-start;margin-top:8px}.issue-assignee-filter,.issue-view-filter{flex:1 1 130px}.issue-status-filter,.section-actions{width:100%}.section-actions{justify-content:flex-start}}
</style>
