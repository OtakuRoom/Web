<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import type { PublicationSource } from '../catalog/publications'
import { t, useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import AlbumCriteria, { validRange } from './AlbumCriteria.vue'
import { gallery } from './galleryLabels'
import { categoryOptions } from './labels'
import { editablePreset, terms, withinWidth, type PresetBook, type PresetChange, type SavedPreset } from './presets'
import { categoryIds, emptyAlbumQuery, systemTag, type AlbumEntry, type AlbumQuery, type CategoryKey } from './query'

const props = defineProps<{
  category: CategoryKey
  entries: readonly AlbumEntry[]
  sources: readonly PublicationSource[]
  item?: SavedPreset
  book: PresetBook
  busy: boolean
}>()
const emit = defineEmits<{ save: [change: PresetChange]; back: [] }>()

const labels = useLabels({
  name: ['名称', '名稱', 'Name', '名前'],
  create: ['创建', '建立', 'Create', '作成'],
  save: ['保存', '儲存', 'Save', '保存'],
  remove: ['删除', '刪除', 'Delete', '削除'],
  discard: ['丢弃修改', '丟棄修改', 'Discard', '破棄'],
  discardHint: ['丢弃当前的修改？', '丟棄目前的修改？', 'Discard current changes?', '現在の変更を破棄しますか？'],
  shared: [
    '保存后，所有使用此筛选器的列表都会立即更新。', '儲存後，所有使用此篩選器的清單都會立即更新。',
    'Saving changes immediately updates every list that uses this filter.',
    '変更を保存すると、このフィルターを使用しているすべてのリストにすぐに反映されます。',
  ],
  confirmDelete: [
    '删除自定义筛选器“{name}”？所有使用它的列表都会立即移除此筛选器。',
    '要刪除自訂篩選器「{name}」嗎？所有使用此篩選器的清單都會立即將它移除。',
    'Delete the custom filter “{name}”? It will be removed immediately from every list that uses it.',
    'カスタムフィルター「{name}」を削除しますか？このフィルターを使用しているすべてのリストからもすぐに削除されます。',
  ],
  width: [
    '名称最多 10 个汉字或 20 个英文字母。', '名稱最多 10 個漢字或 20 個英文字母。',
    'Use up to 20 characters. Non-ASCII characters count as two.', '名前は半角英数字で20文字、全角で10文字までです。',
  ],
  minimum: ['请添加至少一个条件。', '請新增至少一個條件。', 'Add at least one condition.', '条件を1つ以上追加してください。'],
  maximum: ['修改条件后最多可保留 12 项。', '修改條件後最多可保留 12 項。', 'Use at most 12 conditions when editing.', '条件を変更する場合は12件までです。'],
  required: [
    '请保留以下已启用分类的必要标签。', '請保留以下已啟用分類的必要標籤。',
    'Keep the required tags for these enabled categories.', '有効な次のカテゴリの必須タグを残してください。',
  ],
})

function copyQuery(q: AlbumQuery) {
  return { ...q, sources: [...q.sources], required: [...q.required], any: [...q.any], excluded: [...q.excluded] }
}

// One mount per edit. A retry keeps the same ID and never picks up the gallery's search.
const { item, category } = props
const id = item?.id ?? crypto.randomUUID()
const type = categoryIds[category]
const lockedTag = type === null ? undefined : systemTag(type)
const initial = item?.query ?? emptyAlbumQuery()
if (!item && lockedTag) initial.required.push(lockedTag)
const title = ref(item?.title ?? '')
const draft = ref(copyQuery(initial))
const candidate = computed(() => ({ ...item, id, title: title.value.trim(), query: copyQuery(draft.value) }))
const changed = computed(() => JSON.stringify(draft.value) !== JSON.stringify(initial))
const dirty = computed(() => changed.value || candidate.value.title !== (item?.title.trim() ?? ''))
const tooLong = computed(() => !withinWidth(candidate.value.title, 20))
const count = computed(() => terms(draft.value) - Number(!!lockedTag))
const affected = computed(() => categoryOptions.value.filter(option => props.book.enabled[option.key]?.includes(id)))
// Editing from All must not invalidate a preset still in use in a narrower category.
const missing = computed(() => affected.value.filter(option =>
  option.id !== null && !draft.value.required.includes(systemTag(option.id))))
const canSave = computed(() => dirty.value && validRange(draft.value) && !missing.value.length &&
  editablePreset(candidate.value, category, item))

const prompt = ref<'discard' | 'delete'>()
const cancel = ref<HTMLButtonElement>()
const remove = ref<HTMLButtonElement>()
const stay = ref<HTMLButtonElement>()
const warning = useId()
const widthError = useId()
const message = computed(() => prompt.value === 'delete' && item
  ? labels.value.confirmDelete.replace('{name}', () => item.title) : labels.value.discardHint)
onMounted(() => nextTick(() => cancel.value?.focus()))

function save() {
  if (!props.busy && !prompt.value && canSave.value) {
    emit('save', { kind: item ? 'edit' : 'create', category, item: candidate.value })
  }
}
function ask(action: 'discard' | 'delete') {
  prompt.value = action
  void nextTick(() => stay.value?.focus())
}
// An in-app Back can also switch categories on the same route record.
// Keep the current editor until the user decides what to do with the draft.
function leave() {
  if (props.busy) return false
  if (!dirty.value) return true
  if (!prompt.value) ask('discard')
  return false
}
onBeforeRouteLeave(leave)
onBeforeRouteUpdate(leave)

function requestBack() {
  if (props.busy) return
  if (prompt.value) {
    const origin = prompt.value === 'delete' ? remove : cancel
    prompt.value = undefined
    void nextTick(() => origin.value?.focus())
  } else if (dirty.value) ask('discard')
  else emit('back')
}
// Repeated native dialog cancellations can close a sheet even after preventDefault.
function escape(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) requestBack()
}
function confirm() {
  if (props.busy) return
  if (prompt.value === 'delete' && item) emit('save', { kind: 'delete', id })
  else if (prompt.value === 'discard') emit('back')
}
defineExpose({ requestBack })
</script>

<template>
  <div v-if="prompt" class="stack" role="group" :aria-labelledby="warning" @keydown.esc="escape">
    <div :id="warning">
      <p class="message">{{ message }}</p>
      <p v-if="prompt === 'delete' && affected.length" class="muted">
        {{ t.categories }} · {{ affected.map(option => option.name).join(' · ') }}
      </p>
    </div>
    <div class="row actions">
      <button ref="stay" type="button" class="button" :disabled="busy" @click="requestBack">{{ t.cancel }}</button>
      <button type="button" class="button primary danger" :disabled="busy" @click="confirm">
        {{ prompt === 'delete' ? labels.remove : labels.discard }}
      </button>
    </div>
  </div>
  <fieldset v-show="!prompt" class="stack preset-editor" :disabled="busy" @keydown.esc="escape">
    <div class="spread controls">
      <button ref="cancel" type="button" class="button" @click="requestBack">{{ t.cancel }}</button>
      <div class="row">
        <button v-if="item" ref="remove" type="button" class="icon-button danger" :aria-label="labels.remove"
                :title="labels.remove" @click="ask('delete')"><Icon name="trash" :size="20" /></button>
        <button type="button" class="button primary" :disabled="!canSave" @click="save">
          {{ item ? labels.save : labels.create }}
        </button>
      </div>
    </div>
    <p v-if="item" class="muted">{{ labels.shared }}</p>
    <label>{{ labels.name }}
      <input v-model="title" class="field" autocomplete="off" required dir="auto" :aria-invalid="tooLong"
             :aria-describedby="tooLong ? widthError : undefined"
             @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && save()">
    </label>
    <p v-if="tooLong" :id="widthError" role="alert" class="danger">{{ labels.width }}</p>
    <label v-if="item?.query.name">{{ gallery.search }}
      <input class="field" readonly dir="auto" :value="item.query.name">
    </label>
    <AlbumCriteria v-model="draft" :sources="sources" :entries="entries" :all-sources="true"
                   :locked-tag="lockedTag" @apply="save" />
    <p v-if="missing.length" role="alert" class="danger">
      {{ labels.required }} {{ missing.map(option => option.name).join(' · ') }}
    </p>
    <p v-else-if="count > 12" :class="changed ? 'danger' : 'muted'" role="status">{{ labels.maximum }}</p>
    <p v-else-if="!count" class="muted">{{ labels.minimum }}</p>
  </fieldset>
</template>

<style scoped>
.preset-editor { margin: 0; padding: 0; min-width: 0; border: 0; gap: 12px }
.controls { position: sticky; top: -6px; z-index: 1; padding-block: 6px; background: var(--surface) }
.actions { justify-content: end; flex-wrap: wrap }
.field { margin-top: 5px }
.field:read-only { background: var(--soft) }
.field[aria-invalid=true] { border-color: var(--danger) }
.message { max-height: 30dvh; overflow: auto }
.muted, .danger:not(button) { font-size: .9rem }
.preset-editor :deep(:focus) { scroll-margin-top: 64px }
</style>
