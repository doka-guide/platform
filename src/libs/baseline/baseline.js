const BROWSERS = ['chrome', 'edge', 'firefox', 'safari']

// Названия статусов совпадают с теми, что понимает веб-компонент <doka-baseline>
const STATUS_BY_BASELINE = { high: 'widely', low: 'newly', false: 'limited' }
const STATUS_RANK = ['limited', 'newly', 'widely']

// В web-features у старых версий и дат бывает «≤»: точное значение неизвестно, но не позже указанного
function stripRange(value) {
  return String(value).replace('≤', '')
}

// Сравнивает версии по частям, чтобы 15.10 оказалась больше 15.4
function compareVersions(a, b) {
  const aParts = stripRange(a).split('.').map(Number)
  const bParts = stripRange(b).split('.').map(Number)
  for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
    const diff = (aParts[i] || 0) - (bParts[i] || 0)
    if (diff !== 0) {
      return diff
    }
  }
  return 0
}

function maxDate(dates) {
  const filtered = dates.filter(Boolean).map(stripRange).sort()
  return filtered.length > 0 ? filtered[filtered.length - 1] : null
}

// Группа могла переехать (moved) или распасться на несколько (split)
function resolveFeatures(webFeatures, groupId, featureKeys) {
  const item = webFeatures[groupId]
  if (!item) {
    return []
  }
  if (item.kind === 'moved') {
    return resolveFeatures(webFeatures, item.redirect_target, featureKeys)
  }
  if (item.kind === 'split') {
    const targets = item.redirect_targets.map((id) => webFeatures[id]).filter((target) => target?.status)
    const withKeys = targets.filter((target) =>
      featureKeys.some((key) => Object.hasOwn(target.status.by_compat_key ?? {}, key)),
    )
    return withKeys.length > 0 ? withKeys : targets.slice(0, 1)
  }
  return item.status ? [item] : []
}

// Записи поддержки: по ключам из статьи, а если ни один не нашёлся — по группе целиком
function getEntries(webFeatures, group) {
  const featureKeys = [group.features ?? []].flat()
  const features = resolveFeatures(webFeatures, group.group, featureKeys)

  return features.flatMap((feature) => {
    const byKey = feature.status.by_compat_key ?? {}
    const entries = featureKeys.filter((key) => Object.hasOwn(byKey, key)).map((key) => byKey[key])
    return entries.length > 0 ? entries : [feature.status]
  })
}

function getBaseline(groups, webFeatures) {
  const entries = [groups ?? []].flat().flatMap((group) => getEntries(webFeatures, group))
  if (entries.length === 0) {
    return null
  }

  // Статус статьи — худший из статусов её ключей: бейдж и иконки считаются по одним данным
  const status = entries
    .map((entry) => STATUS_BY_BASELINE[entry.baseline] ?? 'limited')
    .reduce((worst, current) => (STATUS_RANK.indexOf(current) < STATUS_RANK.indexOf(worst) ? current : worst))

  // Браузер поддерживает статью, только если поддерживает все её ключи. Версия — самая поздняя из них
  const versions = {}
  for (const browser of BROWSERS) {
    const browserVersions = entries.map((entry) => entry.support?.[browser])
    if (browserVersions.every(Boolean)) {
      versions[browser] = stripRange(browserVersions.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b)))
    }
  }

  let date = null
  if (status === 'widely') {
    date = maxDate(entries.map((entry) => entry.baseline_high_date))
  } else if (status === 'newly') {
    date = maxDate(entries.map((entry) => entry.baseline_low_date))
  }

  return { status, date, versions }
}

module.exports = {
  getBaseline,
  compareVersions,
}
