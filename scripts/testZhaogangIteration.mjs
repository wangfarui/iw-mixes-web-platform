import assert from 'node:assert/strict'
import {mkdir, readFile, rm} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'

const root = process.cwd()
const tempDir = path.join(root, 'node_modules/.cache/zhaogang-iteration-tests')
await rm(tempDir, {recursive: true, force: true})
await mkdir(tempDir, {recursive: true})

const outfile = path.join(tempDir, 'coding-issue-association-feedback.mjs')
await build({
  entryPoints: [path.join(root, 'src/views/zhaogang/iteration/codingIssueAssociationFeedback.ts')],
  outfile,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2020',
  logLevel: 'silent'
})

const {formatCodingIssueAssociationResult} = await import(pathToFileURL(outfile).href)
const url = 'https://g-iijw5014.coding.net/p/yuncunzheng/requirements/issues/4783/detail'
const result = formatCodingIssueAssociationResult([{
  url,
  message: '#4783 事项类型为“史诗”，暂不支持关联。'
}])

assert.equal(result, '#4783 事项类型为“史诗”，暂不支持关联。')
assert.equal(formatCodingIssueAssociationResult([
  {url, message: '#4783 事项类型为“史诗”，暂不支持关联。'},
  {url: 'https://g-iijw5014.coding.net/p/yuncunzheng/requirements/issues/4784/detail', message: '关联失败'}
]), '· #4783 事项类型为“史诗”，暂不支持关联。\n· #4784 关联失败')

const hierarchyOutfile = path.join(tempDir, 'iteration-issue-hierarchy.mjs')
await build({
  entryPoints: [path.join(root, 'src/views/zhaogang/iteration/iterationIssueHierarchy.ts')],
  outfile: hierarchyOutfile,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2020',
  logLevel: 'silent'
})

const hierarchy = await import(pathToFileURL(hierarchyOutfile).href)
assert.deepEqual(hierarchy.manualChildIssueTypes('REQUIREMENT'), ['USER_STORY', 'SUB_TASK'])
assert.deepEqual(hierarchy.manualChildIssueTypes('TASK'), ['SUB_TASK'])
assert.deepEqual(hierarchy.manualChildIssueTypes('USER_STORY'), ['SUB_TASK'])
assert.equal(hierarchy.canAddChildIssues('TASK'), true)
assert.equal(hierarchy.canAddChildIssues('SUB_TASK'), false)
assert.equal(hierarchy.defaultManualChildIssueType('TASK'), 'SUB_TASK')
assert.equal(hierarchy.defaultManualChildIssueType('REQUIREMENT'), 'SUB_TASK')
assert.equal(hierarchy.defaultManualChildIssueType('REQUIREMENT', 'USER_STORY'), 'USER_STORY')
assert.equal(hierarchy.canSyncWorkbenchIssueType('TASK'), false)
const linkedRequirement = {
  id: 1, issueType: 'REQUIREMENT', source: 'CODING', syncStatus: 'SYNCED', issueCode: 7000, children: []
}
assert.equal(hierarchy.childIssueAutoSyncAvailability(linkedRequirement, 'USER_STORY').enabled, true)
const localRequirement = {
  id: 2, issueType: 'REQUIREMENT', source: 'WORKBENCH', syncStatus: 'NOT_REQUIRED', children: []
}
assert.deepEqual(hierarchy.childIssueAutoSyncAvailability(localRequirement, 'USER_STORY'), {
  enabled: false,
  reason: '父事项尚未关联 CODING，子事项只保存在 Dev Hub'
})
const localStory = {
  id: 3, parentId: 1, issueType: 'USER_STORY', source: 'WORKBENCH', syncStatus: 'PENDING', children: []
}
linkedRequirement.children = [localStory]
assert.equal(hierarchy.childIssueAutoSyncAvailability(localStory, 'SUB_TASK').enabled, false)
const boundStory = { ...localStory, issueCode: 7001, syncStatus: 'SYNCED' }
assert.equal(hierarchy.childIssueAutoSyncAvailability(boundStory, 'SUB_TASK').enabled, true)
assert.equal(hierarchy.childIssueAutoSyncAvailability(boundStory, 'DEFECT').enabled, false)
assert.equal(hierarchy.canOfferParentChange({ issueType: 'USER_STORY', projectName: 'app' }), true)
assert.equal(hierarchy.canOfferParentChange({ issueType: 'TASK', projectName: 'app' }), false)
assert.equal(hierarchy.canOfferParentChange({ issueType: 'SUB_TASK', projectName: '  ' }), false)

const preferencesOutfile = path.join(tempDir, 'zhaogang-preferences.mjs')
await build({
  entryPoints: [path.join(root, 'src/services/zhaogangPreferences.ts')],
  outfile: preferencesOutfile,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2020',
  alias: { '@': path.join(root, 'src') },
  logLevel: 'silent'
})
const preferencesModule = await import(pathToFileURL(preferencesOutfile).href)
assert.equal(preferencesModule.defaultZhaogangPreferences().autoSyncCreatedChildIssue, true)
const preferenceStorage = new Map()
globalThis.window = {
  localStorage: {
    getItem: key => preferenceStorage.get(key) ?? null,
    setItem: (key, value) => preferenceStorage.set(key, value)
  }
}
preferenceStorage.set('zhaogang:preferences:100', JSON.stringify({autoSyncCreatedChildIssue: false, planView: 'card'}))
assert.equal(preferencesModule.loadZhaogangPreferences(100).autoSyncCreatedChildIssue, true)
assert.equal(JSON.parse(preferenceStorage.get('zhaogang:preferences:100')).autoSyncCreatedChildIssue, true)
const migratedPreferences = preferencesModule.loadZhaogangPreferences(100)
assert.equal(migratedPreferences.planView, 'card')
assert.equal(migratedPreferences.defaultRequirementChildType, 'SUB_TASK')
assert.equal(migratedPreferences.defaultSubTaskPriority, '1')
assert.equal(migratedPreferences.defaultIterationIssueView, 'all')
assert.equal(migratedPreferences.defaultIterationIssueExpansion, 'collapsed')
preferencesModule.saveZhaogangPreferences(100, {
  ...migratedPreferences, autoSyncCreatedChildIssue: false, defaultRequirementChildType: 'USER_STORY',
  defaultSubTaskPriority: '3', defaultIterationIssueView: 'completed', defaultIterationIssueExpansion: 'expanded'
})
assert.deepEqual(preferencesModule.loadZhaogangPreferences(100), {
  ...migratedPreferences, autoSyncCreatedChildIssue: false, defaultRequirementChildType: 'USER_STORY',
  defaultSubTaskPriority: '3', defaultIterationIssueView: 'completed', defaultIterationIssueExpansion: 'expanded'
})
assert.equal(preferencesModule.loadZhaogangPreferences(101).autoSyncCreatedChildIssue, true)
assert.equal(preferencesModule.loadZhaogangPreferences(101).defaultIterationIssueView, 'all')
assert.equal(preferencesModule.loadZhaogangPreferences(101).defaultIterationIssueExpansion, 'collapsed')
preferenceStorage.set('zhaogang:preferences:102', JSON.stringify({
  iterationDefaultsVersion: 1, autoSyncCreatedChildIssue: false, defaultIterationIssueView: 'invalid'
}))
assert.equal(preferencesModule.loadZhaogangPreferences(102).defaultIterationIssueView, 'all')
assert.equal(preferencesModule.loadZhaogangPreferences(102).autoSyncCreatedChildIssue, false)

const statusFilterOutfile = path.join(tempDir, 'iteration-issue-status-filter.mjs')
await build({
  entryPoints: [path.join(root, 'src/views/zhaogang/iteration/iterationIssueStatusFilter.ts')],
  outfile: statusFilterOutfile,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2020',
  alias: { '@': path.join(root, 'src') },
  logLevel: 'silent'
})

const statusFilter = await import(pathToFileURL(statusFilterOutfile).href)
const statusIssues = [{
  id: 1, issueType: 'REQUIREMENT', issueTypeName: '需求', statusName: '开发中', children: [{
    id: 2, issueType: 'USER_STORY', issueTypeName: '用户故事', statusName: '开发中', children: [{
      id: 3, issueType: 'SUB_TASK', issueTypeName: '子工作项', statusName: '已完成', children: []
    }, {
      id: 4, issueType: 'SUB_TASK', issueTypeName: '子工作项', statusName: '', children: []
    }]
  }]
}]
const statusGroups = statusFilter.buildIterationIssueStatusFilterGroups(statusIssues)
assert.deepEqual(statusGroups.map(group => [group.label, group.options.map(option => option.label)]), [
  ['需求', ['开发中']],
  ['用户故事', ['开发中']],
  ['子工作项', ['已完成', '无 CODING 状态']]
])
const customStatus = (...statusValues) => ({ view: 'custom', statusValues })
const filteredStatusIssues = statusFilter.filterIterationIssueTree(statusIssues, customStatus('SUB_TASK::已完成'))
assert.equal(filteredStatusIssues.length, 1)
assert.equal(filteredStatusIssues[0].children.length, 1)
assert.deepEqual(filteredStatusIssues[0].children[0].children.map(issue => issue.id), [3])
assert.equal(statusFilter.iterationIssueStatusMatchCount(statusIssues, ['SUB_TASK::已完成']), 1)
const filteredStoryIssues = statusFilter.filterIterationIssueTree(statusIssues, customStatus('USER_STORY::开发中'))
assert.equal(filteredStoryIssues[0].children[0].id, 2)
assert.equal(statusFilter.iterationIssueStatusMatchCount(statusIssues, ['USER_STORY::开发中']), 1)
assert.deepEqual(statusFilter.iterationIssueParentIds(statusIssues), [1, 2])
assert.deepEqual(statusFilter.retainExpandedIterationIssueIds([2, 999, 2], statusIssues), [2])
assert.deepEqual(statusFilter.iterationIssueExpandRowKeys([1, 2, 1]), ['1', '2'])
const refreshedStatusIssues = [...statusIssues, {
  id: 5, issueType: 'TASK', issueTypeName: '任务', statusName: '处理中', children: [{
    id: 6, issueType: 'SUB_TASK', issueTypeName: '子工作项', statusName: '未开始', children: []
  }]
}]
assert.deepEqual(statusFilter.retainExpandedIterationIssueIds([2], refreshedStatusIssues), [2])

const issue = (id, issueType, attributes = {}) => ({ id, issueType, statusName: '', worklogs: [], children: [], ...attributes })
const subTask = (id, assigneeUserId, statusName, recordedWorklogCount) => issue(id, 'SUB_TASK', {
  assigneeUserId, statusName, recordedWorklogCount, assigneeName: '同名成员'
})
const issuesByAssignee = [
  issue(10, 'REQUIREMENT', { assigneeUserId: 20, children: [
    issue(11, 'USER_STORY', { children: [
      subTask(12, 10, '已完成', 1), subTask(13, 10, '已完成', 0), subTask(14, 10, '处理中', 1),
      subTask(15, 20, '已完成', 1), subTask(16, null, '', 0),
      issue(17, 'DEFECT', { assigneeUserId: 10, statusName: '已完成' }),
      issue(18, 'DEFECT', { assigneeUserId: 20, statusName: '未开始' }),
      subTask(23, 10, '未开始', 0), subTask(24, 10, '进行中', 1), subTask(25, 10, '', 0)
    ] })
  ] }),
  issue(19, 'TASK'),
  issue(21, 'DEFECT', { assigneeUserId: null }),
  subTask(22, 10, '已完成', 1)
]
const visibleIds = (view, assigneeUserId, statusValues = []) => statusFilter.flattenIterationIssues(
  statusFilter.filterIterationIssueTree(issuesByAssignee, { view, assigneeUserId, statusValues })
).map(({ id }) => id)
assert.deepEqual(visibleIds('incomplete', 10), [10, 11, 14, 17, 23, 19])
assert.deepEqual(visibleIds('incomplete', 20), [10, 11, 18, 19])
assert.deepEqual(visibleIds('completed', 10), [10, 11, 12, 13, 17, 19, 22])
assert.deepEqual(visibleIds('completed', 20), [10, 11, 15, 18, 19])
assert.deepEqual(visibleIds('completed', undefined), [10, 11, 12, 13, 15, 17, 18, 19, 21, 22])
assert.deepEqual(visibleIds('all', 10), [10, 11, 12, 13, 14, 17, 23, 24, 25, 19, 22])
assert.deepEqual(visibleIds('all', undefined), [10, 11, 12, 13, 14, 15, 16, 17, 18, 23, 24, 25, 19, 21, 22])
assert.deepEqual(visibleIds('custom', 20, ['SUB_TASK::已完成']), [10, 11, 15])
assert.equal(statusFilter.iterationIssueStatusMatchCount(issuesByAssignee, ['SUB_TASK::已完成'], 20), 1)

const apiOutfile = path.join(tempDir, 'zhaogang-iteration-api.mjs')
await build({
  entryPoints: [path.join(root, 'src/api/zhaogangIteration.ts')],
  outfile: apiOutfile,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2020',
  alias: { '@': path.join(root, 'src') },
  define: { 'import.meta.env.VITE_BUILD_ENV': '"dev"' },
  logLevel: 'silent'
})

let capturedRequest
let responseData = null
globalThis.fetch = async (url, init) => {
  capturedRequest = {url: String(url), init}
  return new Response(JSON.stringify({code: 200, message: 'success', data: responseData}), {
    status: 200,
    headers: {'Content-Type': 'application/json'}
  })
}
const iterationApi = await import(pathToFileURL(apiOutfile).href)
await iterationApi.removeTeamIterationIssues(7, [11, 12])
assert.equal(capturedRequest.url, '/external-service/api/zhaogang/iterations/7/issues/batch-delete')
assert.equal(capturedRequest.init.method, 'POST')
assert.deepEqual(JSON.parse(capturedRequest.init.body), {issueIds: [11, 12], deleteCoding: false})
await iterationApi.addTeamIterationChildIssue(7, 11, {
  issueType: 'SUB_TASK', title: '实现接口', priority: '1', syncToCoding: true
})
assert.equal(capturedRequest.url, '/external-service/api/zhaogang/iterations/7/issues/11/children')
assert.equal(capturedRequest.init.method, 'POST')
assert.deepEqual(JSON.parse(capturedRequest.init.body), {
  issueType: 'SUB_TASK', title: '实现接口', priority: '1', syncToCoding: true
})
responseData = {id: 12, issueType: 'SUB_TASK', priority: '0', worklogs: [], children: []}
const updatedPriorityIssue = await iterationApi.updateTeamIterationIssue(7, 12, {
  title: '实现接口', estimatedHours: 1, taskType: '开发任务', priority: '0'
})
assert.equal(capturedRequest.url, '/external-service/api/zhaogang/iterations/7/issues/12')
assert.equal(capturedRequest.init.method, 'PUT')
assert.equal(JSON.parse(capturedRequest.init.body).priority, '0')
assert.equal(updatedPriorityIssue.priority, '0')
responseData = {issues: [], members: [], releasePlans: [], issueCount: 0}
await iterationApi.transitionTeamIteration(7, 3, 'TESTING', 5, 9)
assert.equal(capturedRequest.url, '/external-service/api/zhaogang/iterations/7/stage')
assert.equal(capturedRequest.init.method, 'POST')
assert.deepEqual(JSON.parse(capturedRequest.init.body), {
  versionNo: 3, targetStage: 'TESTING', previousIterationId: 5, nextIterationId: 9
})
responseData = null

const detailSource = await readFile(
  path.join(root, 'src/views/zhaogang/iteration/ZhaogangIterationDetailView.vue'),
  'utf8'
)
const selectionColumnIndex = detailSource.indexOf('type="selection"')
const firstBusinessColumnIndex = detailSource.indexOf('label="类型"')
const batchDeleteButtonIndex = detailSource.indexOf('@click="removeSelectedIssues"')
const syncCodingButtonIndex = detailSource.indexOf('@click="syncCodingIssues"')
assert.ok(selectionColumnIndex >= 0 && selectionColumnIndex < firstBusinessColumnIndex)
assert.ok(batchDeleteButtonIndex >= 0 && batchDeleteButtonIndex < syncCodingButtonIndex)
assert.match(detailSource, /:disabled="!selectedIssueIds\.length"/)
assert.match(detailSource, /v-model="issueStatusFilters"/)
assert.match(detailSource, /:data="filteredIssues"/)
assert.match(detailSource, /:expand-row-keys="visibleExpandedIssueKeys"/)
assert.match(detailSource, /const visibleExpandedIssueKeys = computed\(\(\) => iterationIssueExpandRowKeys\(/)
assert.match(detailSource, /@expand-change="handleIssueExpandChange"/)
assert.doesNotMatch(detailSource, /default-expand-all/)
assert.match(detailSource, /preserveExpansion[\s\S]*retainExpandedIterationIssueIds\(expandedIssueIds\.value, loadedDetail\.issues\)/)
assert.match(detailSource, /const shouldExpandParent = parentIssueId !== undefined && !visibleExpandedIssueKeys\.value\.includes\(String\(parentIssueId\)\)/)
assert.match(detailSource, /if \(result\.successCount && parentIssueId !== undefined && shouldExpandParent\) expandIssueAfterChildAdded\(parentIssueId\)/)
assert.match(detailSource, /await load\(\)\s+if \(parentIssueId !== undefined && shouldExpandParent\) expandIssueAfterChildAdded\(parentIssueId\)/)
assert.match(detailSource, /暂无匹配事项/)
assert.doesNotMatch(detailSource, /:model-value="detail\.stage"/)
assert.match(detailSource, /label="迭代状态" required><el-select v-model="editForm\.stage"/)
assert.match(detailSource, /stage: editForm\.stage/)
assert.doesNotMatch(detailSource, /editForm\.version/)
assert.match(detailSource, /v-model="childSyncToCoding"/)
assert.match(detailSource, /:disabled="!childAutoSyncAvailability\.enabled"/)
assert.match(detailSource, /syncToCoding: syncRequested/)
assert.doesNotMatch(detailSource, /字段参考项目|referenceProjectName/)
assert.match(detailSource, /getTeamIterationIssueCreationOptions\(id\(\), parent\.id, issueType\)/)
assert.ok(detailSource.indexOf('class="child-entry-row"') < detailSource.indexOf('<template v-if="childMode === \'LINK\'">'))
assert.match(detailSource, /issue\.recordedHours \?\? localWorklogTotal\(issue\)/)
assert.match(detailSource, /issue\.recordedWorklogCount \?\? issue\.worklogs\.length/)
assert.doesNotMatch(detailSource, /Math\.max\(Number\(issue\.recordedHours/)

const boardSource = await readFile(
  path.join(root, 'src/views/zhaogang/iteration/ZhaogangIterationListView.vue'),
  'utf8'
)
assert.match(boardSource, /:sort="true"/)
assert.match(boardSource, /@update="onDrop\(\$event, stage\.value\)"/)
assert.match(boardSource, /previousIterationId[\s\S]*nextIterationId/)
assert.match(boardSource, /sourceStage !== targetStage/)
assert.match(boardSource, /排序已保存/)
assert.doesNotMatch(boardSource, /targetStage !== item\.stage/)
assert.match(boardSource, /\.iteration-card-list \{ flex: 1 0 auto; \}/)
assert.match(boardSource, /\.column-state \{[^}]*pointer-events: none;/)

const workbenchSource = await readFile(
  path.join(root, 'src/views/zhaogang/ZhaogangWorkbench.vue'),
  'utf8'
)
assert.doesNotMatch(workbenchSource, /v-model="preferences\.autoSyncCreatedChildIssue"/)

const iterationEditorSource = await readFile(
  path.join(root, 'src/views/zhaogang/iteration/components/IterationEditorDialog.vue'),
  'utf8'
)
assert.match(iterationEditorSource, /stage: 'NOT_STARTED' as TeamIterationStage/)
assert.match(iterationEditorSource, /label="迭代状态" required><el-select v-model="form\.stage"/)
assert.match(iterationEditorSource, /stage: form\.stage/)
assert.doesNotMatch(iterationEditorSource, /form\.version/)

const releasePanelSource = await readFile(
  path.join(root, 'src/views/zhaogang/iteration/components/IterationReleasePanel.vue'),
  'utf8'
)
assert.match(releasePanelSource, /const autoRefreshEnabled = ref\(true\)/)
assert.match(releasePanelSource, /const refreshInterval = ref\(30\)/)
assert.match(releasePanelSource, /\{ label: '15 秒', value: 15 \}/)
assert.match(releasePanelSource, /\{ label: '30 秒', value: 30 \}/)
assert.match(releasePanelSource, /\{ label: '60 秒', value: 60 \}/)
assert.match(releasePanelSource, /\{ label: '3 分钟', value: 180 \}/)
assert.match(releasePanelSource, /if \(autoRefreshEnabled\.value\) void refreshAllSilently\(\)/)
assert.match(releasePanelSource, /window\.clearInterval\(autoRefreshTimer\)/)
assert.match(releasePanelSource, /const planKeyword = ref\(''\)/)
assert.match(releasePanelSource, /item\.planName\.toLowerCase\(\)\.includes\(keyword\)/)
assert.equal(releasePanelSource.match(/:data="filteredReleasePlans"/g)?.length, 2)
assert.match(releasePanelSource, /const releasePlans = \[\.\.\.props\.releasePlans\]/)
assert.match(releasePanelSource, /const refreshAllSilently = \(\) => refreshAllPlans\(false\)/)
assert.match(releasePanelSource, /loading: !hasDetail/)
assert.match(releasePanelSource, /detailRefreshing: hasDetail/)
assert.equal(releasePanelSource.match(/k8sLoading && !runtime\[scope\.row\.id\]\?\.k8s/g)?.length, 2)
assert.match(releasePanelSource, /k8s: preserveCurrent \? current\.k8s : refreshed/)
assert.match(releasePanelSource, /const environment = environments\.find\(item => normalizeBuildEnvironment\(item\) === 'sit'\)[\s\S]*?\|\| environments\[0\][\s\S]*?\|\| ''/)
assert.equal(releasePanelSource.match(/command="open-k8s">前往 K8s 页面/g)?.length, 2)
assert.match(releasePanelSource, /command="open-coding">前往 CODING 发布页<\/el-dropdown-item>\s*<el-dropdown-item :icon="TopRight" command="open-k8s">前往 K8s 页面/)
assert.match(releasePanelSource, /k8sEnvironmentFromBuild\(selectedEnvironmentFor\(releasePlan\)\)/)
assert.match(releasePanelSource, /getCachedZhaogangK8sNamespace\(environment\)/)
assert.match(releasePanelSource, /zhaogangK8sDashboardUrl\(environment, namespace, deploymentName\)/)

const prototypeOutfile = path.join(tempDir, 'iteration-prototype-link.mjs')
await build({
  entryPoints: [path.join(root, 'src/views/zhaogang/iteration/iterationPrototypeLink.ts')],
  outfile: prototypeOutfile, bundle: true, platform: 'browser', format: 'esm', target: 'es2020', logLevel: 'silent'
})
const {prototypeLinkError} = await import(pathToFileURL(prototypeOutfile).href)
for (const value of ['', '  ', 'https://example.com/design?id=1#page', ' http://localhost:8080/原型 ', 'https://example.com/%FF']) {
  assert.equal(prototypeLinkError(value), '', value)
}
assert.match(prototypeLinkError('', true), /请输入/)
for (const value of ['javascript:alert(1)', 'data:text/html,hello', 'ftp://example.com/a', '//example.com/a',
  'example.com/a', 'https://', 'https://example.com/a b', 'https://example.com/%', 'http://example.com:99999/']) {
  assert.match(prototypeLinkError(value), /HTTP\/HTTPS/, value)
}
const maxPrototype = 'https://example.com/' + 'a'.repeat(235)
assert.equal(maxPrototype.length, 255)
assert.equal(prototypeLinkError(maxPrototype), '')
assert.match(prototypeLinkError(maxPrototype + 'a'), /255/)

console.log('zhaogang iteration tests passed')

// Removal scope includes descendants hidden by filters, deduplicates parent/child selection,
// and preserves the tree depth needed by the reviewable confirmation list.
const scopeFile = path.join(tempDir, 'iteration-removal-scope.mjs')
await build({ entryPoints: [path.join(root, 'src/views/zhaogang/iteration/iterationRemovalScope.ts')], outfile: scopeFile,
  bundle: true, platform: 'browser', format: 'esm', target: 'es2020', logLevel: 'silent' })
const { iterationRemovalScope, removalCodingCount } = await import(pathToFileURL(scopeFile).href)
const subtree = [{ id: 1, projectName: 'p', issueCode: 100, children: [
  { id: 2, projectName: 'p', issueCode: 101, children: [] }, { id: 3, children: [] }] },
  { id: 4, projectName: 'p', issueCode: 200, children: [] }]
const scope = iterationRemovalScope(subtree, [1, 2, 1])
assert.deepEqual(scope.map(row => [row.issue.id, row.depth, row.selected]), [[1, 0, true], [2, 1, true], [3, 1, false]])
assert.equal(removalCodingCount(scope), 2)
assert.deepEqual(iterationRemovalScope(subtree, [2]).map(row => [row.issue.id, row.depth]), [[2, 0]])
assert.deepEqual(iterationRemovalScope(subtree, []), [])
await iterationApi.removeTeamIterationIssues(7, [11], true, [11, 12])
assert.deepEqual(JSON.parse(capturedRequest.init.body), { issueIds: [11], deleteCoding: true, expectedIssueIds: [11, 12] })
await iterationApi.getTeamIterationIssueWorklogs(7, 11)
assert.equal(capturedRequest.url, '/external-service/api/zhaogang/iterations/7/issues/11/worklogs')
assert.equal(capturedRequest.init.method, undefined)
await iterationApi.deleteTeamIterationIssueWorklog(7, 11, 99)
assert.equal(capturedRequest.url, '/external-service/api/zhaogang/iterations/7/issues/11/worklogs/99')
assert.equal(capturedRequest.init.method, 'DELETE')
console.log('Iteration removal scope and local worklog API checks passed')
