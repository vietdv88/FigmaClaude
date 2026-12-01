<template>
  <!-- Năng suất & hoạt động (Tổng quan PD):
       · Năng suất điểm — điểm TB / PD / tuần, / ngày, dự báo tuần tới. Quản trị: mọi PD · quản lý trực tiếp: PD mình quản lý
       · Hoạt động dự án 7 ngày — chỉ người xem được mọi dự án (top tích cực · top không hoạt động) -->
  <template v-if="data && (tp || act || an)">
    <div v-if="tp && part === 'throughput'" class="ins">
      <div class="section-head">
        <span class="card-title">Năng suất điểm {{ tp.scope === 'all' ? 'của PD' : 'của nhóm bạn quản lý' }}
          <InfoTip :text="`Điểm TB / tuần = tổng Điểm sau đánh giá các việc hoàn thành trong ${tp.weeks} tuần gần nhất (tuần trọn, thứ Hai → Chủ nhật) ÷ số tuần, tính từ tuần PD bắt đầu có điểm. Điểm TB / ngày = TB / tuần ÷ ${tp.workdaysPerWeek} ngày làm. Chỉ tính PD có điểm. Dự báo tuần tới = cộng điểm TB / tuần của các PD đó, nếu giữ nhịp như cũ. Chưa trừ ngày nghỉ lễ, nghỉ phép.`" />
        </span>
        <AppSegmented :options="WEEK_OPTIONS" :model-value="insights.weeks" aria-label="Khoảng thống kê" @update:model-value="v => (insights.weeks = v)" />
      </div>
      <div class="section-body">
      <div class="kpi-row kpi-row--5">
        <div v-for="k in kpis" :key="k.label" class="kpi-card">
          <div class="kpi-card__head">
            <span class="kpi-title">{{ k.label }}</span>
            <div class="kpi-icon" :class="`kpi-icon--${k.theme}`"><TIcon :name="k.icon" /></div>
          </div>
          <div class="kpi-num">{{ k.value }}</div>
          <span class="kpi-sub">{{ k.sub }}</span>
        </div>
      </div>
      <div class="card">
        <div class="card__head"><span class="card-title">Điểm TB / PD theo tuần</span></div>
        <div ref="chartEl" class="chart-area" />
      </div>
      <div class="table-card">
        <div class="table-card__head">
          <div class="table-card__title">
            <span class="card-title">Năng suất theo PD</span>
            <span class="table-card__hint">{{ tp.managed }} PD trong phạm vi · {{ tp.weeks }} tuần gần nhất</span>
          </div>
        </div>
        <DataTable :columns="cols" :line-count="0" :rows="view.processed.value" :hide-blank-rows="false" @column-sort="view.onSort" @column-filter="view.onFilter" />
      </div>
      </div>
    </div>

    <div v-if="an && part === 'anomaly'" class="ins">
      <div class="section-head">
        <span class="card-title">Bất thường điểm: tháng trước cao, tháng này tụt
          <InfoTip :text="`Dự báo cuối tháng = điểm tạm tính ÷ số ngày làm đã qua × ${an.workingDays} ngày làm cả tháng (tháng đã chốt lấy điểm chốt). Bất thường = tháng trước thuộc nhóm cao (≥ trung vị ${f1(an.median)} điểm) và dự báo tháng này thấp hơn tháng trước từ ${an.dropPct}% (nghiêm trọng từ ${an.highPct}%). Chỉ cảnh báo khi đã qua ít nhất ${an.minDays} ngày làm. Chưa trừ nghỉ phép từng người.`" />
        </span>
        <span class="table-card__hint">{{ an.ready ? `${an.flagged} PD bất thường` : 'Chưa đủ dữ liệu để cảnh báo' }}</span>
      </div>
      <div class="section-body">
        <p v-if="!an.ready" class="empty-state">Tháng {{ an.month.slice(5) }}/{{ an.month.slice(0, 4) }} mới qua {{ an.elapsed }}/{{ an.workingDays }} ngày làm — cần ≥ {{ an.minDays }} ngày làm mới dự báo đáng tin. Bảng dưới là điểm tạm tính.</p>
        <div class="table-card">
          <div class="table-card__head">
            <div class="table-card__title">
              <span class="card-title">Điểm tháng {{ an.prevMonth.slice(5) }} so với dự báo tháng {{ an.month.slice(5) }}</span>
              <span class="table-card__hint">Đã qua {{ an.elapsed }}/{{ an.workingDays }} ngày làm · {{ an.people.length }} PD có điểm tháng trước</span>
            </div>
          </div>
          <DataTable :columns="anCols" :line-count="0" :rows="anView.processed.value" :hide-blank-rows="false" @column-sort="anView.onSort" @column-filter="anView.onFilter" />
        </div>
      </div>
    </div>

    <div v-if="act && part === 'activity'" class="ins">
      <div class="section-head">
        <span class="card-title">Hoạt động dự án {{ act.days }} ngày qua
          <InfoTip :text="`Tích cực = có việc được tạo mới hoặc cập nhật trong ${act.days} ngày. Không hoạt động = không ai thêm hay sửa việc nào trong ${act.days} ngày (dự án chưa có việc nào xếp sau cùng).`" />
        </span>
        <span class="table-card__hint">{{ act.active.length }}/{{ act.totalProjects }} dự án có hoạt động</span>
      </div>
      <div class="section-body"><div class="ins__half">
        <div class="card">
          <div class="card__head"><span class="card-title">Top dự án hoạt động tích cực</span></div>
          <ul v-if="act.active.length" class="card-list">
            <li v-for="p in act.active.slice(0, TOP)" :key="p.id" class="card-list__item" tabindex="0" @click="open(p)" @keydown.enter="open(p)">
              <span class="card-list__icon card-list__icon--success" :class="{ 'ins__logo': logoOf(p) }"><img v-if="logoOf(p)" :src="logoOf(p)" alt="" /><TIcon v-else name="trending-up" /></span>
              <span class="card-list__body">
                <span class="card-list__title">{{ p.name }}</span>
                <span class="card-list__sub">{{ p.created }} việc mới · {{ p.updated }} việc cập nhật</span>
              </span>
              <span class="card-list__end">
                <span class="card-list__value card-list__value--success">{{ fmtNum(p.touched) }} việc</span>
                <span class="card-list__sub">{{ ago(p.last) }}</span>
              </span>
            </li>
          </ul>
          <p v-else class="empty-state">Không có dự án nào có việc mới hoặc cập nhật trong {{ act.days }} ngày.</p>
        </div>
        <div class="card">
          <div class="card__head"><span class="card-title">Top dự án không hoạt động</span></div>
          <ul v-if="act.inactive.length" class="card-list">
            <li v-for="p in act.inactive.slice(0, TOP)" :key="p.id" class="card-list__item" tabindex="0" @click="open(p)" @keydown.enter="open(p)">
              <span class="card-list__icon card-list__icon--warning" :class="{ 'ins__logo': logoOf(p) }"><img v-if="logoOf(p)" :src="logoOf(p)" alt="" /><TIcon v-else name="moon" /></span>
              <span class="card-list__body">
                <span class="card-list__title">{{ p.name }}</span>
                <span class="card-list__sub">{{ p.tasks ? `${fmtNum(p.tasks)} việc · không ai thêm / cập nhật` : 'Chưa có việc nào' }}</span>
              </span>
              <span class="card-list__end">
                <span class="card-list__value card-list__value--warning">{{ p.last ? `${p.idleDays} ngày` : '–' }}</span>
                <span class="card-list__sub">{{ p.last ? 'chưa có thay đổi' : '' }}</span>
              </span>
            </li>
          </ul>
          <p v-else class="empty-state">Dự án nào cũng có hoạt động trong {{ act.days }} ngày qua.</p>
        </div>
      </div></div>
    </div>
  </template>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { fmtNum } from '@mds/utils/number.js'
import { chartColors } from '@mds/utils/chartColors.js'
import { currentTheme } from '@mds/theme.js'
import AppSegmented from '@mds/components/AppSegmented.vue'
import DataTable from '@mds/components/DataTable.vue'
import TIcon from '@mds/components/TIcon.vue'
import InfoTip from './InfoTip.vue'
import { insights, loadInsights } from '../store/insights.js'
import { db, projectById, userById } from '../store/db.js'
import { avatarOf } from '../store/avatar.js'
import { useTableView } from '../store/useTableView.js'

const TOP = 10
const router = useRouter()
const WEEK_OPTIONS = [{ value: 4, label: '4 tuần' }, { value: 8, label: '8 tuần' }, { value: 12, label: '12 tuần' }]
defineProps({ part: { type: String, default: 'throughput' } })   // throughput = năng suất điểm · activity = hoạt động dự án
const data = computed(() => insights.data)
const tp = computed(() => data.value?.throughput ?? null)
const act = computed(() => data.value?.activity ?? null)
const an = computed(() => data.value?.anomaly ?? null)

watch(() => db.loadGen, loadInsights)   // dữ liệu tải lại → cập nhật
onMounted(() => { if (!insights.data) loadInsights() })

const f1 = n => fmtNum(Math.round(n * 10) / 10)
const kpis = computed(() => {
  const t = tp.value
  return [
    { label: 'Điểm TB / PD / tuần', value: t.scored ? f1(t.avgWeek) : '–', icon: 'calendar', theme: 'brand', sub: t.scored ? `Trên ${t.scored} PD có điểm · ${t.weeks} tuần gần nhất` : 'Chưa có PD có điểm' },
    { label: 'Điểm TB / PD / ngày', value: t.scored ? f1(t.avgDay) : '–', icon: 'math-avg', theme: 'blue', sub: `Tính theo ${t.workdaysPerWeek} ngày làm / tuần` },
    { label: 'Dự báo tuần tới', value: t.scored ? f1(t.forecastNextWeek) : '–', icon: 'trending-up', theme: 'purple', sub: 'Cả nhóm, nếu giữ nhịp trung bình' },
    { label: 'Tuần này (tạm tính)', value: f1(t.people.reduce((a, p) => a + p.current, 0)), icon: 'clock', theme: 'success', sub: `${t.people.filter(p => p.current > 0).length} PD đã có điểm` },
    { label: 'PD có điểm', value: `${t.scored}/${t.managed}`, icon: 'users', theme: 'warning', sub: t.managed - t.scored ? `${t.managed - t.scored} PD chưa có điểm trong ${t.weeks} tuần` : 'Tất cả PD đều có điểm' },
  ]
})

const cols = [
  { key: 'pd',       label: 'Nhân viên',        type: 'avatar-subtext', minWidth: 200 },
  { key: 'avgWeek',  label: 'Điểm TB / tuần',   width: 150, align: 'right' },
  { key: 'avgDay',   label: 'Điểm TB / ngày',   width: 150, align: 'right' },
  { key: 'current',  label: 'Tuần này',         width: 120, align: 'right' },
  { key: 'best',     label: 'Tuần cao nhất',    width: 140, align: 'right' },
  { key: 'pbis',     label: 'Số PBI',           width: 100, align: 'right' },
  { key: 'weeksCounted', label: 'Số tuần tính', width: 130, align: 'right' },
]
const rows = computed(() => (tp.value?.people ?? []).map(p => ({
  id: p.id, pd: { text: userById(p.id)?.name || p.name, subtext: userById(p.id)?.code || userById(p.id)?.email || p.code, avatar: avatarOf(userById(p.id)) }, avgWeek: p.avgWeek, avgDay: p.avgDay, current: p.current, best: p.best, pbis: p.pbis, weeksCounted: p.weeksCounted,
})))
const view = useTableView(rows, { sortValue: (r, k) => (k === 'pd' ? r.pd.text : r[k]) })

const anCols = [
  { key: 'pd',       label: 'Nhân viên',          type: 'avatar-subtext', minWidth: 200 },
  { key: 'last',     label: 'Tháng trước',        width: 130, align: 'right' },
  { key: 'current',  label: 'Tháng này (tạm tính)', width: 170, align: 'right' },
  { key: 'forecast', label: 'Dự báo cuối tháng',  width: 160, align: 'right' },
  { key: 'dropText', label: 'Chênh lệch',         width: 120, align: 'right' },
  { key: 'status',   label: 'Trạng thái',         width: 150 },
]
const anRows = computed(() => (an.value?.people ?? []).map(p => ({
  id: p.id, pd: { text: userById(p.id)?.name || p.name, subtext: userById(p.id)?.code || userById(p.id)?.email || p.code, avatar: avatarOf(userById(p.id)) },
  last: p.last, current: p.current, forecast: p.forecast, dropText: p.drop > 0 ? `−${p.drop}%` : `+${-p.drop}%`,
  status: p.level === 'high' ? 'Tụt nghiêm trọng' : p.level ? 'Tụt mạnh' : p.closed ? 'Đã chốt' : 'Bình thường',
})))
const anView = useTableView(anRows, { sortValue: (r, k) => (k === 'pd' ? r.pd.text : k === 'dropText' ? parseInt(r.dropText.replace('−', '-')) : r[k]) })

const logoOf = p => projectById(p.id)?.logo || ''
function open(p) { router.push('/du-an/' + p.id) }
const ago = iso => {
  if (!iso) return ''
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000))
  return m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`
}

/* ── Biểu đồ: điểm TB / PD theo từng tuần (chỉ PD có điểm trong tuần đó) ── */
const chartEl = ref(null)
let chart = null
const FONT = 'InterVariable, "Inter var", sans-serif'
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
const dmy = ymd => `${ymd.slice(8)}/${ymd.slice(5, 7)}`
function render() {
  if (!chart || !tp.value) return
  const list = tp.value.perWeek
  const axisLabel = { fontFamily: FONT, color: cssVar('--text-secondary'), fontSize: 11 }
  chart.setOption({
    grid: { top: 32, right: 16, bottom: 28, left: 44 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: ps => { const w = list[ps[0].dataIndex]; return `Tuần ${dmy(w.week)}<br/>TB / PD: <b>${f1(w.avg)}</b> điểm<br/>Tổng: ${f1(w.total)} điểm · ${w.people} PD có điểm` } },
    legend: { top: 0, right: 0, textStyle: { fontFamily: FONT, fontSize: 12, color: cssVar('--text-secondary') } },
    xAxis: { type: 'category', data: list.map(w => dmy(w.week)), axisTick: { show: false }, axisLine: { lineStyle: { color: cssVar('--stroke-neutral-light') } }, axisLabel },
    yAxis: { type: 'value', axisLine: { show: false }, axisTick: { show: false }, axisLabel, splitLine: { lineStyle: { color: cssVar('--stroke-neutral-light'), type: 'dashed' } } },
    series: [
      { name: 'Điểm TB / PD', type: 'bar', barMaxWidth: 32, data: list.map(w => w.avg), itemStyle: { color: chartColors(currentTheme.value, 'palette')[0], borderRadius: [4, 4, 0, 0] } },
      { name: 'Trung bình cả kỳ', type: 'line', data: list.map(() => tp.value.avgWeek), symbol: 'none', lineStyle: { color: cssVar('--chart-target'), width: 2, type: 'dashed' } },
    ],
  }, { notMerge: true })
}
let echartsLib = null, ro = null
const onResize = () => chart?.resize()
/* Div biểu đồ có thể bị huỷ / tạo lại khi đổi mục (cùng 1 component, v-if theo part) → mỗi lần div mới xuất hiện phải khởi tạo lại, không dùng lại chart cũ */
function disposeChart() { ro?.disconnect(); ro = null; chart?.dispose(); chart = null }
async function initChart(el) {
  disposeChart()
  if (!el) return
  echartsLib ??= await import('echarts')
  if (chartEl.value !== el) return   // trong lúc chờ tải thư viện, div đã đổi / bị huỷ
  chart = echartsLib.init(el); chart.setOption({ textStyle: { fontFamily: FONT } })
  ro = new ResizeObserver(() => { if (el.clientWidth) { chart?.resize(); render() } })   // div có kích thước thật (hết ẩn / đổi cỡ) → vẽ lại
  ro.observe(el)
  render()
}
watch(chartEl, initChart, { flush: 'post' })
watch(tp, v => { if (v) nextTick(render) })
watch(currentTheme, () => nextTick(render))
onMounted(() => { window.addEventListener('resize', onResize); if (chartEl.value) initChart(chartEl.value) })
onBeforeUnmount(() => { window.removeEventListener('resize', onResize); disposeChart() })
</script>

<style scoped>
.card__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.card-title { font-size: var(--text-h3); font-weight: var(--fw-semibold); line-height: var(--text-h3-lh); color: var(--text-primary); }
.chart-area { height: 260px; margin-top: var(--card-gap); }
.table-card { flex-shrink: 0; background: var(--bg-white); border-radius: var(--radius-card); box-shadow: var(--shadow-card); overflow: hidden; }
.table-card__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: var(--card-py) var(--card-px) var(--card-gap); }
.table-card__title { display: flex; flex-direction: column; gap: 0; }   /* cặp title + hint: padding --pair-pad (style.css), không gap */
.table-card__hint { font-size: var(--text-body); line-height: var(--text-body-lh); color: var(--text-secondary); }
.ins { display: block; }
.ins__logo { background: transparent; }   /* logo giữ nguyên dáng gốc, không nền / không cắt */
.ins__logo img { width: 100%; height: 100%; object-fit: contain; }
.ins__half { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--card-col-gap); }
@media (max-width: 1100px) { .ins__half { grid-template-columns: minmax(0, 1fr); } }
</style>
