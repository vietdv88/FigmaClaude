import * as store from './store.js'
import { viewOf, counts, summaryIndex } from './view.js'
import { computeFinalScore, workingDaysOf } from '../src/store/scoring.js'

/* ═══════════════════════════════════════════════════════════════════════════
   Báo cáo thông minh cho trang Tổng quan:
   1) Hoạt động dự án 7 ngày — chỉ người xem được mọi dự án (Quản trị hệ thống / Quản trị PD, BA / HRBP)
      Tích cực = có việc được tạo mới hoặc cập nhật trong 7 ngày · Không hoạt động = không ai thêm / sửa việc nào.
   2) Năng suất điểm của PD — trung bình điểm / tuần, / ngày, dự báo tuần tới.
      Quản trị: mọi PD · Quản lý trực tiếp: PD mình quản lý (để ước lượng 1 người trong nhóm làm được bao nhiêu điểm).
   ═══════════════════════════════════════════════════════════════════════════ */
const DAY = 86400e3
const WORKDAYS_PER_WEEK = 5
const r1 = n => Math.round(n * 10) / 10
const isoDay = ms => new Date(ms).toISOString().slice(0, 10)
/** Thứ Hai của tuần chứa ngày YYYY-MM-DD */
const mondayOf = ymd => { const d = new Date(ymd + 'T00:00:00Z'); return isoDay(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY) }

export function activityOf(v, days = 7) {
  if (!v.all) return null
  const sinceMs = Date.now() - days * DAY, sinceIso = new Date(sinceMs).toISOString()
  const touch = new Map(store.taskTouchByProject(sinceIso).map(r => [r.projectId, r]))
  const created = {}
  for (const t of store.all('tasks')) if ((t.createdAt || '') >= sinceIso) created[t.projectId] = (created[t.projectId] ?? 0) + 1
  const rows = store.all('projects').filter(p => !p.archived).map(p => {
    const t = touch.get(p.id)
    const touched = t?.touched ?? 0, made = created[p.id] ?? 0
    return {
      id: p.id, name: p.name, code: p.code, tasks: t?.total ?? 0,
      created: made, updated: Math.max(0, touched - made), touched,
      last: t?.last ?? null, idleDays: t?.last ? Math.floor((Date.now() - Date.parse(t.last)) / DAY) : null,
    }
  })
  const active = rows.filter(r => r.touched > 0).sort((a, b) => b.touched - a.touched || b.created - a.created || String(b.last).localeCompare(String(a.last)))
  // Lâu không động nhất lên đầu; dự án chưa có việc nào xếp cuối (chưa bắt đầu, không phải “bỏ quên”)
  const inactive = rows.filter(r => r.touched === 0).sort((a, b) => (a.last ? 0 : 1) - (b.last ? 0 : 1) || String(a.last).localeCompare(String(b.last)))
  return { days, totalProjects: rows.length, active, inactive }
}

export function throughputOf(v, weeks = 8) {
  const ids = (v.pdAll ? [...v.peerPds] : [...v.managed].filter(id => v.peerPds.has(id)))
  const users = new Map(store.all('users').map(u => [u.id, u]))
  const scope = ids.filter(id => users.get(id) && users.get(id).status !== 'disabled')
  if (!scope.length) return null
  weeks = [4, 8, 12].includes(weeks) ? weeks : 8
  const cfg = store.getConfig(), thisMon = mondayOf(isoDay(Date.now()))
  const weekKeys = Array.from({ length: weeks }, (_, i) => isoDay(Date.parse(thisMon + 'T00:00:00Z') - (weeks - i) * 7 * DAY))   // N tuần ĐÃ TRỌN, cũ → mới
  const idx = new Map(weekKeys.map((k, i) => [k, i])), inScope = new Set(scope)
  const pts = new Map(scope.map(id => [id, { weekly: new Array(weeks).fill(0), current: 0, pbis: 0 }]))
  for (const t of store.all('tasks')) {
    if (!inScope.has(t.pdId) || !counts(t, cfg)) continue
    const wk = mondayOf(t.completedDate), p = pts.get(t.pdId)
    const f = computeFinalScore(t, cfg)
    if (wk === thisMon) p.current += f
    else if (idx.has(wk)) { p.weekly[idx.get(wk)] += f; p.pbis++ }
  }
  const people = scope.map(id => {
    const p = pts.get(id), u = users.get(id)
    p.weekly = p.weekly.map(r1)
    const first = p.weekly.findIndex(x => x > 0)
    const span = first < 0 ? 0 : weeks - first   // tính từ tuần đầu tiên PD có điểm (người mới vào không bị kéo trung bình xuống)
    const total = p.weekly.reduce((a, b) => a + b, 0)
    const avgWeek = span ? total / span : 0
    return { id, name: u.name || u.email, code: u.code || '', weekly: p.weekly, current: r1(p.current), pbis: p.pbis, weeksCounted: span,
      avgWeek: r1(avgWeek), avgDay: r1(avgWeek / WORKDAYS_PER_WEEK), best: Math.max(0, ...p.weekly) }
  }).sort((a, b) => b.avgWeek - a.avgWeek)
  const scored = people.filter(p => p.avgWeek > 0)
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
  const avgWeek = mean(scored.map(p => p.avgWeek))
  const perWeek = weekKeys.map((week, i) => {
    const vals = people.map(p => p.weekly[i]).filter(x => x > 0)
    return { week, total: r1(vals.reduce((a, b) => a + b, 0)), people: vals.length, avg: r1(mean(vals)) }
  })
  return {
    weeks, workdaysPerWeek: WORKDAYS_PER_WEEK, scope: v.pdAll ? 'all' : 'team',
    managed: people.length, scored: scored.length,
    avgWeek: r1(avgWeek), avgDay: r1(avgWeek / WORKDAYS_PER_WEEK),
    forecastNextWeek: r1(scored.reduce((a, p) => a + p.avgWeek, 0)),   // cả nhóm tuần tới nếu giữ nhịp trung bình
    perWeek, people,
  }
}

/* ═══ Bất thường điểm: tháng trước cao, tháng này đang tụt mạnh (dù chưa chốt) ═══
   Dự báo cuối tháng = điểm tạm tính ÷ số ngày làm đã qua × số ngày làm cả tháng (tháng đã chốt → lấy điểm chốt).
   Chỉ cảnh báo khi đã qua ≥ MIN_DAYS ngày làm (đầu tháng dữ liệu quá ít, dự báo nhiễu). */
const ANOMALY_MIN_DAYS = 5
const ANOMALY_DROP = 0.5        // dự báo thấp hơn tháng trước ≥ 50% → bất thường
const ANOMALY_HIGH_DROP = 0.7   // ≥ 70% → nghiêm trọng
const ymOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const weekdaysUntil = (ym, day) => {
  const [y, m] = ym.split('-').map(Number); let n = 0
  for (let d = 1; d <= day; d++) { const w = new Date(y, m - 1, d).getDay(); if (w !== 0 && w !== 6) n++ }
  return n
}

export function anomalyOf(v) {
  const ids = (v.pdAll ? [...v.peerPds] : [...v.managed].filter(id => v.peerPds.has(id)))
  const users = new Map(store.all('users').map(u => [u.id, u]))
  const scope = ids.filter(id => users.get(id) && users.get(id).status !== 'disabled')
  if (!scope.length) return null
  const now = new Date(), cur = ymOf(now), prev = ymOf(new Date(now.getFullYear(), now.getMonth() - 1, 1))
  const sm = summaryIndex()
  const wdCur = workingDaysOf(cur, store.get('months', cur)?.holidays ?? 0)
  const elapsed = Math.min(wdCur, weekdaysUntil(cur, now.getDate()))
  const ready = elapsed >= ANOMALY_MIN_DAYS
  const prevScores = scope.map(id => sm[prev]?.[id]?.final ?? 0).filter(x => x > 0).sort((a, b) => a - b)
  const median = prevScores.length ? prevScores[Math.floor(prevScores.length / 2)] : 0
  const people = scope.map(id => {
    const u = users.get(id), last = r1(sm[prev]?.[id]?.final ?? 0), now_ = sm[cur]?.[id]?.final ?? 0
    const closed = !!store.all('closings').find(c => c.month === cur && c.pdId === id)
    const forecast = closed ? now_ : (elapsed > 0 ? now_ / elapsed * wdCur : 0)
    const drop = last > 0 ? 1 - forecast / last : 0
    // Tháng trước phải thuộc nhóm cao (≥ trung vị của nhóm) mới coi là "đang tụt" — người vốn thấp thì không phải bất thường
    const wasHigh = last > 0 && last >= median
    const level = (ready || closed) && wasHigh && drop >= ANOMALY_DROP ? (drop >= ANOMALY_HIGH_DROP ? 'high' : 'medium') : null
    return { id, name: u.name || u.email, code: u.code || '', last, current: r1(now_), forecast: r1(forecast), drop: Math.round(drop * 100), pbis: sm[cur]?.[id]?.pbis ?? 0, closed, wasHigh, level }
  }).filter(p => p.last > 0).sort((a, b) => (b.level ? 1 : 0) - (a.level ? 1 : 0) || b.drop - a.drop)
  return {
    prevMonth: prev, month: cur, workingDays: wdCur, elapsed, minDays: ANOMALY_MIN_DAYS, ready,
    dropPct: ANOMALY_DROP * 100, highPct: ANOMALY_HIGH_DROP * 100, median: r1(median),
    flagged: people.filter(p => p.level).length, people,
  }
}

export const insightsFor = (user, { days = 7, weeks = 8 } = {}) => {
  const v = viewOf(user)
  return { activity: activityOf(v, days), throughput: throughputOf(v, weeks), anomaly: anomalyOf(v) }
}
