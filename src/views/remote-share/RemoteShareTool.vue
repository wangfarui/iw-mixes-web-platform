<template>
  <div class="remote-share-page">
    <header class="tool-header">
      <div>
        <p class="eyebrow">两台设备共享</p>
        <h1>远程共享</h1>
      </div>
      <ToolHomeButton />
    </header>

    <main class="remote-share-grid">
      <section class="panel session-panel">
        <h2>创建或加入会话</h2>
        <template v-if="!device">
          <el-alert v-if="sessionEnded" type="info" :closable="false" show-icon title="会话已结束" />
          <el-button type="primary" :loading="loading" class="wide-button" @click="createSession">创建新会话</el-button>
          <el-divider>或</el-divider>
          <el-input v-model="joinLink" placeholder="输入 4 位会话码，或粘贴分享链接" clearable />
          <el-button :loading="loading" class="wide-button" @click="joinSession">加入会话</el-button>
        </template>
        <template v-else>
          <el-tag :type="paired ? 'success' : 'info'" effect="light">{{ paired ? '两台设备已连接' : '等待另一台设备加入' }}</el-tag>
          <p class="status-copy">当前设备：{{ device.slot }} · 会话有效至 {{ expiryText }}</p>
          <p v-if="device.joinCode" class="join-code">会话码：<strong>{{ device.joinCode }}</strong><el-button text type="primary" @click="copyText(device.joinCode)">复制</el-button></p>
          <el-input :model-value="shareUrl" readonly>
            <template #append><el-button @click="copyShareUrl">复制链接</el-button></template>
          </el-input>
          <el-button type="danger" plain class="wide-button" @click="endSession">结束会话</el-button>
        </template>
      </section>

      <section class="panel send-panel">
        <h2>发送内容</h2>
        <el-tabs v-model="activeTab" stretch>
          <el-tab-pane label="文本" name="text">
            <el-input v-model="textDraft" type="textarea" :rows="10" maxlength="10000" placeholder="输入要共享的文本…" />
            <el-button type="primary" class="wide-button" :disabled="!device || !textDraft.trim()" :loading="sending" @click="sendText">发送文本</el-button>
          </el-tab-pane>
          <el-tab-pane label="图片 / 文件" name="file">
            <el-upload drag :auto-upload="false" :show-file-list="false" :on-change="selectFile">
              <el-icon class="upload-icon"><UploadFilled /></el-icon>
              <div class="el-upload__text">拖入或选择图片、文件</div>
              <template #tip><div class="el-upload__tip">单项最大 10 MB</div></template>
            </el-upload>
            <div v-if="selectedFile" class="file-summary">{{ selectedFile.name }} · {{ formatBytes(selectedFile.size) }}</div>
            <el-button type="primary" class="wide-button" :disabled="!device || !selectedFile" :loading="fileSending" @click="sendFile">发送文件</el-button>
          </el-tab-pane>
        </el-tabs>
      </section>

      <section class="panel records-panel">
        <div class="records-header">
          <h2>收发记录</h2>
          <el-button text type="danger" :disabled="records.length === 0" @click="clearRecords">清空</el-button>
        </div>
        <el-empty v-if="records.length === 0" :description="device ? '暂无收发记录' : '创建或加入会话后，收发内容会显示在这里。'" />
        <article v-for="record in records" :key="record.id" class="record-item" :class="record.direction">
          <div class="record-header">
            <span class="record-meta">{{ record.direction === 'sent' ? '已发送' : '已接收' }} · {{ record.at }}</span>
            <el-button v-if="!record.file && record.fileKind !== 'file'" class="record-action" @click="copyText(record.text)">
              <el-icon><DocumentCopy /></el-icon>复制文本
            </el-button>
          </div>
          <img v-if="record.imageUrl" :src="record.imageUrl" :alt="record.text" class="record-image">
          <pre>{{ record.text }}</pre>
          <div v-if="record.file" class="record-actions">
            <el-button class="record-action record-action-primary" @click="downloadFile(record)">
              <el-icon><Download /></el-icon>下载文件
            </el-button>
          </div>
        </article>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage, type UploadFile } from 'element-plus'
import { DocumentCopy, Download, UploadFilled } from '@element-plus/icons-vue'
import ToolHomeButton from '@/views/tools/components/ToolHomeButton.vue'
import { beginRemoteShareBinary, claimRemoteShareTexts, closeRemoteShareSession, completeRemoteShareBinary, createRemoteShareSession, downloadRemoteShareChunk, getRemoteShareState, joinRemoteShareSession, joinRemoteShareSessionByCode, pendingRemoteShareBinaries, receiptRemoteShareBinary, receiptRemoteShareDirectTransfer, RemoteShareRequestError, sendRemoteShareText, uploadRemoteShareChunk, type RemoteShareDevice } from '@/api/remoteShare'
import { SMALL_TEXT_BYTES, createSessionSecret, decryptBytes, decryptText, deriveSessionMaterial, encryptBytes, encryptText, readSessionSecret, shareLink, utf8ByteLength, type RemoteShareMaterial } from '@/utils/remote-share/remoteShareProtocol'
import { RemoteSharePeer } from '@/utils/remote-share/remoteSharePeer'

interface PendingFile { itemId?: string; chunks?: number; name: string; type: string; kind: 'file' | 'text'; blob?: Blob }
interface RecordItem { id: string; direction: 'sent' | 'received'; text: string; at: string; file?: PendingFile; fileKind?: 'file' | 'text'; imageUrl?: string }

const loading = ref(false)
const sending = ref(false)
const joinLink = ref('')
const textDraft = ref('')
const activeTab = ref('text')
const device = ref<RemoteShareDevice>()
const material = ref<RemoteShareMaterial>()
const paired = ref(false)
const sessionEnded = ref(false)
const records = ref<RecordItem[]>([])
const selectedFile = ref<File>()
const fileSending = ref(false)
const knownPendingFiles = new Set<string>()
let pollTimer: number | undefined
let directPeer: RemoteSharePeer | undefined

const shareUrl = computed(() => material.value ? shareLink(window.location.origin, readSessionSecret(window.location.hash) || '') : '')
const expiryText = computed(() => device.value ? new Date(device.value.expiresAt).toLocaleString() : '')

const updateExpiry = (currentDevice: RemoteShareDevice, expiresAt: string) => {
  if (device.value === currentDevice && Date.parse(expiresAt) > Date.parse(currentDevice.expiresAt)) {
    currentDevice.expiresAt = expiresAt
  }
}

const secretFromInput = (value: string) => {
  const hash = value.includes('#') ? value.slice(value.indexOf('#')) : `#s=${value.replace(/^#?s=/, '')}`
  return readSessionSecret(hash)
}

const activate = async (secret: string, action: 'create' | 'join') => {
  loading.value = true
  try {
    const nextMaterial = await deriveSessionMaterial(secret)
    const nextDevice = action === 'create' ? await createRemoteShareSession(nextMaterial, secret) : await joinRemoteShareSession(nextMaterial)
    await activateMaterial(nextMaterial, nextDevice, secret)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '无法建立会话')
  } finally {
    loading.value = false
  }
}

const createSession = () => activate(createSessionSecret(), 'create')
const joinSession = async () => {
  const joinCode = joinLink.value.trim()
  if (/^\d{4}$/.test(joinCode)) {
    loading.value = true
    try {
      const joined = await joinRemoteShareSessionByCode(joinCode)
      const nextMaterial = await deriveSessionMaterial(joined.sessionSecret)
      await activateMaterial(nextMaterial, joined, joined.sessionSecret)
    } catch (error) {
      ElMessage.error(error instanceof Error ? error.message : '无法加入会话')
    } finally {
      loading.value = false
    }
    return
  }
  const secret = secretFromInput(joinLink.value)
  if (!secret) return ElMessage.warning('请输入 4 位会话码或有效的分享链接')
  await activate(secret, 'join')
}

const activateMaterial = async (nextMaterial: RemoteShareMaterial, nextDevice: RemoteShareDevice, secret: string) => {
  material.value = nextMaterial
  device.value = nextDevice
  sessionEnded.value = false
  window.history.replaceState(null, '', shareLink(window.location.origin, secret))
  await refresh()
  startPolling()
}

const refresh = async () => {
  const currentMaterial = material.value
  const currentDevice = device.value
  if (!currentMaterial || !currentDevice) return
  try {
    const state = await getRemoteShareState(currentMaterial.roomId, currentDevice.capability)
    if (device.value !== currentDevice) return
    updateExpiry(currentDevice, state.expiresAt)
    paired.value = state.paired
    if (paired.value && !directPeer) startPeer()
    const pending = await claimRemoteShareTexts(currentMaterial.roomId, currentDevice.capability)
    if (device.value !== currentDevice) return
    for (const item of pending) {
      const text = await decryptText(currentMaterial.contentKey, item.ciphertext)
      if (device.value !== currentDevice) return
      records.value.unshift({ id: item.id, direction: 'received', text, at: new Date().toLocaleTimeString() })
    }
    const binaries = await pendingRemoteShareBinaries(currentMaterial.roomId, currentDevice.capability)
    if (device.value !== currentDevice) return
    for (const item of binaries) {
      if (knownPendingFiles.has(item.itemId)) continue
      const manifest = JSON.parse(await decryptText(currentMaterial.contentKey, item.encryptedManifest)) as { name: string; type: string; kind?: 'file' | 'text' }
      if (device.value !== currentDevice) return
      if (knownPendingFiles.has(item.itemId)) continue
      knownPendingFiles.add(item.itemId)
      const kind = manifest.kind || 'file'
      records.value.unshift({ id: item.itemId, direction: 'received', text: kind === 'text' ? '收到长文本，点击领取后可复制。' : `收到文件：${manifest.name}`, at: new Date().toLocaleTimeString(), file: { itemId: item.itemId, chunks: item.chunks, name: manifest.name, type: manifest.type, kind }, fileKind: kind })
    }
  } catch (error) {
    if (device.value !== currentDevice) return
    if (error instanceof RemoteShareRequestError && (error.status === 404 || error.status === 410)) {
      clearSession(true)
      return
    }
    throw error
  }
}

const startPeer = () => {
  const currentMaterial = material.value
  const currentDevice = device.value
  if (!currentMaterial || !currentDevice || directPeer) return
  directPeer = new RemoteSharePeer(currentMaterial.roomId, currentDevice.capability, currentDevice.slot, async (ciphertext) => {
    try {
      const text = await decryptText(currentMaterial.contentKey, ciphertext)
      if (device.value !== currentDevice) return
      records.value.unshift({ id: crypto.randomUUID(), direction: 'received', text, at: new Date().toLocaleTimeString() })
    } catch { ElMessage.warning('内容接收失败') }
  }, () => undefined, async (encryptedManifest, encryptedChunks) => {
    try {
      const manifest = JSON.parse(await decryptText(currentMaterial.contentKey, encryptedManifest)) as { name: string; type: string; kind?: 'file' | 'text' }
      const parts = await Promise.all(encryptedChunks.map(part => decryptBytes(currentMaterial.contentKey, part)))
      if (device.value !== currentDevice) return
      void receiptRemoteShareDirectTransfer(currentMaterial.roomId, currentDevice.capability)
        .then(state => updateExpiry(currentDevice, state.expiresAt))
        .catch(() => {
          if (device.value === currentDevice) ElMessage.warning('内容已接收，会话续期失败')
        })
      if (manifest.kind === 'text') {
        const text = await new Blob(parts, { type: manifest.type }).text()
        records.value.unshift({ id: crypto.randomUUID(), direction: 'received', text, at: new Date().toLocaleTimeString() })
        return
      }
      const blob = new Blob(parts, { type: manifest.type })
      records.value.unshift({
        id: crypto.randomUUID(),
        direction: 'received',
        text: `收到文件：${manifest.name}`,
        at: new Date().toLocaleTimeString(),
        file: { name: manifest.name, type: manifest.type, kind: 'file', blob },
        fileKind: 'file'
      })
    } catch { ElMessage.warning('文件接收失败') }
  })
  directPeer.connect()
}

const startPolling = () => {
  window.clearInterval(pollTimer)
  pollTimer = window.setInterval(() => refresh().catch(() => undefined), 2500)
}

const sendText = async () => {
  if (!material.value || !device.value) return
  sending.value = true
  try {
    const plaintext = textDraft.value.trim()
    if (utf8ByteLength(plaintext) <= SMALL_TEXT_BYTES && directPeer?.isRelayOpen()) {
      const ciphertext = await encryptText(material.value.contentKey, plaintext)
      directPeer.sendRelay(ciphertext)
    } else if (utf8ByteLength(plaintext) > SMALL_TEXT_BYTES) {
      await sendBinary(new File([plaintext], 'shared-text.txt', { type: 'text/plain;charset=utf-8' }), 'text')
    } else {
      const ciphertext = await encryptText(material.value.contentKey, plaintext)
      await sendRemoteShareText(material.value.roomId, device.value.capability, ciphertext)
    }
    records.value.unshift({ id: crypto.randomUUID(), direction: 'sent', text: plaintext, at: new Date().toLocaleTimeString() })
    textDraft.value = ''
    ElMessage.success('发送成功')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '发送失败')
  } finally {
    sending.value = false
  }
}

const selectFile = (uploadFile: UploadFile) => {
  const file = uploadFile.raw
  if (!file) return
  if (file.size > 10 * 1024 * 1024) return ElMessage.error('单个文件不能超过 10 MB')
  selectedFile.value = file
}
const sendFile = async () => {
  if (!material.value || !device.value || !selectedFile.value) return
  fileSending.value = true
  try {
    const file = selectedFile.value
    await sendBinary(file, 'file')
    records.value.unshift({
      id: crypto.randomUUID(),
      direction: 'sent',
      text: `已发送文件：${file.name}`,
      at: new Date().toLocaleTimeString(),
      fileKind: 'file',
      imageUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined
    })
    selectedFile.value = undefined
    ElMessage.success('发送成功')
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '文件发送失败') } finally { fileSending.value = false }
}
const sendBinary = async (file: File, kind: 'file' | 'text') => {
  if (!material.value || !device.value) return
  const chunkSize = 1024 * 1024
  const chunks = Math.ceil(file.size / chunkSize)
  const totalBytes = file.size + chunks * 28
  const itemId = crypto.randomUUID().replace(/-/g, '')
  const manifest = await encryptText(material.value.contentKey, JSON.stringify({ name: file.name, type: file.type || 'application/octet-stream', size: file.size, kind }))
  const encryptedChunks: Uint8Array[] = []
  for (let index = 0; index < chunks; index += 1) {
    const source = new Uint8Array(await file.slice(index * chunkSize, Math.min(file.size, (index + 1) * chunkSize)).arrayBuffer())
    encryptedChunks.push(await encryptBytes(material.value.contentKey, source))
  }
  if (await waitForDirectPath()) {
    await directPeer!.sendFile(manifest, encryptedChunks)
    return
  }
  await beginRemoteShareBinary(material.value.roomId, device.value.capability, itemId, totalBytes, chunks, manifest)
  for (let index = 0; index < chunks; index += 1) {
    await uploadRemoteShareChunk(material.value.roomId, device.value.capability, itemId, index, encryptedChunks[index])
  }
  await completeRemoteShareBinary(material.value.roomId, device.value.capability, itemId)
}
const downloadFile = async (record: RecordItem) => {
  if (!record.file || !material.value || !device.value) return
  try {
    const pendingFile = record.file
    let blob = pendingFile.blob
    if (!blob) {
      if (!pendingFile.itemId || pendingFile.chunks === undefined) throw new Error('文件已不可用')
      const chunks: Uint8Array[] = []
      for (let index = 0; index < pendingFile.chunks; index += 1) {
        chunks.push(await decryptBytes(material.value.contentKey, await downloadRemoteShareChunk(material.value.roomId, device.value.capability, pendingFile.itemId, index)))
      }
      blob = new Blob(chunks, { type: pendingFile.type })
    }
    if (pendingFile.kind === 'text') {
      record.text = await blob.text()
      await receiptRemoteShareBinary(material.value.roomId, device.value.capability, pendingFile.itemId!)
      record.file = undefined
      ElMessage.success('长文本已领取')
      return
    }
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = pendingFile.name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    if (pendingFile.itemId) await receiptRemoteShareBinary(material.value.roomId, device.value.capability, pendingFile.itemId)
    record.file = undefined
    record.text = `已领取文件：${record.text.replace('收到文件：', '')}`
    ElMessage.success('文件已下载')
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '文件下载失败') }
}
const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`
const waitForDirectPath = async () => {
  if (directPeer?.isOpen()) return true
  if (!directPeer && paired.value) startPeer()
  if (directPeer) return directPeer.waitForReady(5000)
  await new Promise(resolve => window.setTimeout(resolve, 5000))
  return false
}
const copyText = async (value: string) => { await navigator.clipboard.writeText(value); ElMessage.success('已复制') }
const copyShareUrl = () => copyText(shareUrl.value)
const clearRecords = () => {
  records.value.forEach(record => { if (record.imageUrl) URL.revokeObjectURL(record.imageUrl) })
  // Keep the seen file IDs until the session ends so polling cannot restore cleared records.
  records.value = []
}
const clearSession = (ended: boolean) => {
  directPeer?.close()
  directPeer = undefined
  window.clearInterval(pollTimer)
  clearRecords()
  device.value = undefined
  material.value = undefined
  paired.value = false
  knownPendingFiles.clear()
  sessionEnded.value = ended
  window.history.replaceState(null, '', '/tools/remote-share')
}
const endSession = async () => {
  if (!material.value || !device.value) return
  await closeRemoteShareSession(material.value.roomId, device.value.capability)
  clearSession(false)
}

onMounted(async () => {
  const secret = readSessionSecret(window.location.hash)
  if (secret) joinLink.value = shareLink(window.location.origin, secret)
})
onBeforeUnmount(() => {
  window.clearInterval(pollTimer)
  directPeer?.close()
  clearRecords()
})
</script>

<style scoped>
.remote-share-page { min-height: 100%; padding: 28px; background: #f5f7fb; color: #1f2937; }
.tool-header { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; max-width: 1500px; margin: 0 auto 20px; }
.tool-header h1 { margin: 4px 0; font-size: 30px; }.tool-header p { margin: 0; color: #64748b; }.eyebrow { color: #4f46e5 !important; font-weight: 700; font-size: 13px; }
.remote-share-grid { max-width: 1500px; margin: auto; display: grid; grid-template-columns: minmax(260px, .8fr) minmax(360px, 1.1fr) minmax(360px, 1.2fr); gap: 20px; }
.records-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.records-header h2 { margin: 0; }
.record-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.panel { background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; box-shadow: 0 2px 8px rgb(15 23 42 / 6%); padding: 22px; min-height: 480px; }.panel h2 { margin-top: 0; font-size: 19px; }.wide-button { width: 100%; margin-top: 14px; }.status-copy,.hint { color: #64748b; font-size: 13px; line-height: 1.6; }.join-code { margin: 12px 0; color: #4f46e5; font-size: 16px; letter-spacing: .06em; }.join-code strong { font-size: 24px; margin: 0 6px; }.file-summary { margin: 14px 0; color: #334155; }.upload-icon { font-size: 42px; color: #6366f1; }.record-item { margin-bottom: 12px; padding: 12px; border-radius: 10px; background: #f8fafc; }.record-item.sent { border-left: 3px solid #6366f1; }.record-item.received { border-left: 3px solid #10b981; }.record-meta { color: #94a3b8; font-size: 12px; }.record-item pre { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; margin: 0; }.record-image { display: block; max-width: 100%; max-height: 220px; margin: 8px 0; border-radius: 8px; object-fit: contain; background: #eef2ff; }.record-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid #e5e7eb; }.record-action { height: 30px; margin: 0; padding: 0 12px; border: 1px solid #cbd5e1; border-radius: 16px; color: #475569; background: #fff; font-size: 12px; font-weight: 600; }.record-action:hover { color: #4f46e5; border-color: #a5b4fc; background: #eef2ff; }.record-action-primary { color: #fff; border-color: #4f46e5; background: #4f46e5; }.record-action-primary:hover { color: #fff; border-color: #4338ca; background: #4338ca; }.record-action .el-icon { margin-right: 4px; font-size: 14px; }
@media (max-width: 1080px) { .remote-share-grid { grid-template-columns: 1fr 1fr; }.records-panel { grid-column: 1 / -1; min-height: 260px; } }
@media (max-width: 700px) { .remote-share-page { padding: 16px; }.tool-header { flex-direction: column; }.remote-share-grid { grid-template-columns: 1fr; }.records-panel { grid-column: auto; } }
</style>
