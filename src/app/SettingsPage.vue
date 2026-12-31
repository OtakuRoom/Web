<script setup lang="ts">
import { t, locale, localeOptions, languageUnsaved, useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import CoverControls from './CoverControls.vue'
import { appearance, theme, themes, themeUnsaved } from './preferences'

const version = import.meta.env.OTAKU_WEB_VERSION

// Sites can have different terms and support contacts. Local help cannot establish
// which policy or external destination applies here.
// Keep this help available even without account services or storage. A site
// quota cannot predict device space, so give recovery advice at the failed save.
const help = useLabels({
  title: ['本地数据与阅读恢复', '本機資料與閱讀復原', 'Local data and reading recovery', 'ローカルデータと閲覧の再開'],
  privacy: [
    '历史记录、关注列表、自加订阅和保存的筛选按已确认账号保存在本浏览器中。明确未登录时使用独立匿名记录，身份尚未确认时不显示个人记录。阅读进度按账号保存，主题、语言等设备偏好仍共用。记录不会自动跨设备同步。',
    '歷史記錄、關注清單、自行新增的訂閱和儲存的篩選條件按已確認帳號保存在本瀏覽器中。確定未登入時使用獨立匿名記錄，身分尚未確認時不顯示個人記錄。閱讀進度按帳號儲存，主題、語言等裝置偏好仍共用。記錄不會自動跨裝置同步。',
    'History, watchlists, user-added subscriptions and saved filters are stored in this browser for the confirmed account. Signed-out use has separate anonymous records; personal records stay hidden while identity is unresolved. Reading progress is saved per account. Device preferences such as theme and language are shared. Records do not sync automatically across devices.',
    '履歴、ウォッチリスト、自分で追加した購読先、保存した絞り込み条件は、このブラウザ内で確認済みのアカウントごとに保存されます。ログアウト状態が確認された場合は独立した匿名の記録を使い、アカウントの状態が確認できない間は個人の記録を表示しません。閲覧位置はアカウントごとに保存され、テーマや言語などの端末設定は共通です。記録は端末間で自動同期されません。',
  ],
  signIn: [
    '请妥善保存登录令牌，切勿分享。清除本站数据可能会丢失登录信息和本地消费提醒。',
    '請妥善保管登入權杖，切勿分享。清除本站資料可能會遺失登入資訊和本機消費提醒。',
    'Keep your sign-in token private and safe. Clearing site data may erase your sign-in information and local purchase reminders.',
    'ログイントークンは安全に保管し、他人と共有しないでください。サイトデータを消去すると、ログイン情報やこのブラウザの購入通知が失われることがあります。',
  ],
  purchase: [
    '购买结果不明时，请勿重复购买。“账号”页的消费提醒仅限本浏览器中当前账号和适用来源，无法据此核实单笔扣费。',
    '購買結果不明時，請勿重複購買。「帳號」頁的消費提醒僅限此瀏覽器中的目前帳號和適用來源，無法據此核實單筆扣款。',
    'If a purchase is unconfirmed, don’t buy again. Reminders in Account cover only this browser, the current account and applicable sources. They can’t verify individual charges.',
    '購入結果が不明な場合は再購入しないでください。「アカウント」の購入通知は、このブラウザの現在のアカウントと対象ソースに限られ、個別の決済は確認できません。',
  ],
  recovery: [
    '已获授权但内容未显示时，请保留原标签页。刷新、关闭或切换账号可能导致无法恢复。仅在授权仍有效且原页提供“重新加载内容”时使用该选项。',
    '已獲授權但內容未顯示時，請保留原分頁。重新整理、關閉或切換帳號可能導致無法復原。僅在授權仍有效且原分頁提供「重新載入內容」時使用此選項。',
    'If you have access but the content hasn’t appeared, keep the original tab open. Refreshing, closing it or switching accounts may prevent recovery. Use “Reload content” only if offered there while access is still valid.',
    '許可を得ても内容が表示されない場合は、元のタブを開いたままにしてください。更新したり閉じたり、アカウントを切り替えたりすると、閲覧を再開できなくなることがあります。許可が有効で元のタブに「内容を再読込」が表示される場合のみ、この操作を使ってください。',
  ],
})
</script>

<template>
  <div class="narrow stack">
    <section class="card">
      <RouterLink to="/account" class="list-row">
        <Icon name="account" /><span>{{ t.account }}</span><Icon name="right" :size="18" />
      </RouterLink>
      <label class="list-row language">
        <Icon name="language" /><span>{{ appearance.language }}</span>
        <select v-model="locale" :aria-label="appearance.language">
          <option v-for="(name, key) in localeOptions" :key="key" :value="key">{{ name }}</option>
        </select>
      </label>
      <p v-if="languageUnsaved" class="danger" role="status">{{ t.languageUnsaved }}</p>
      <label class="list-row">
        <Icon :name="theme === 'dark' ? 'moon' : 'sun'" /><span>{{ appearance.theme }}</span>
        <select v-model="theme" :aria-label="appearance.theme">
          <option v-for="mode in themes" :key="mode" :value="mode">{{ appearance[mode] }}</option>
        </select>
      </label>
      <p v-if="themeUnsaved" class="danger" role="status">{{ appearance.themeUnsaved }}</p>
    </section>
    <section class="card" :aria-label="appearance.coverDisplay">
      <h2>{{ appearance.content }}</h2>
      <CoverControls />
    </section>
    <details class="card">
      <summary>{{ help.title }} <small class="muted">Web {{ version }}</small></summary>
      <p>{{ help.privacy }}</p>
      <p>{{ help.signIn }}</p>
      <p>{{ help.purchase }}</p>
      <p>{{ help.recovery }}</p>
    </details>
  </div>
</template>

<style scoped>
span { flex: 1 }
select { min-height: 44px; max-width: 60%; text-align: right; color: var(--primary); background: var(--surface) }
.list-row { padding: 8px 16px }
.list-row + .list-row { border-top: 1px solid var(--line); border-radius: 0 }
h2 { padding: 14px 16px 0; color: var(--primary) }
summary { padding: 12px 16px; min-height: 44px; border-radius: 12px; color: var(--primary) }
small { white-space: nowrap }
p { padding: 0 16px 12px }
</style>
