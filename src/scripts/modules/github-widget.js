// Число звёзд берётся из открытого API GitHub. Без токена оно отвечает
// 60 раз в час на один IP, и ответ «не изменилось» тоже расходует лимит.
// Поэтому число запоминается для всех вкладок и показывается сразу из кеша,
// а обновляется не чаще раза в час. Если GitHub не ответил, остаётся последнее
// известное число: звёзды меняются медленно, а пропавшее число выглядит поломкой.
const STORAGE_KEY = 'github-widget-stars'
const CACHE_TTL = 60 * 60 * 1000
const LOADED_CLASS = 'github-widget--loaded'

export function formatStars(count) {
  if (count < 1000) {
    return String(count)
  }

  const thousands = (count / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',')
  return `${thousands}к`
}

function isStarsCount(value) {
  return Number.isInteger(value) && value >= 0
}

function readCache(storage) {
  try {
    const cache = JSON.parse(storage.getItem(STORAGE_KEY))
    return cache && typeof cache === 'object' ? cache : {}
  } catch {
    // Испорченный кеш или localStorage недоступен в приватном режиме
    return {}
  }
}

function writeCache(storage, cache) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // Без кеша виджет тоже работает, просто запросит число снова
  }
}

export async function loadStars(apiUrl, onCount, { request = fetch, storage = localStorage, now = Date.now() } = {}) {
  const cache = readCache(storage)
  const hasCount = isStarsCount(cache.count)
  if (hasCount) {
    onCount(cache.count)
  }

  const isFresh = hasCount && now - cache.savedAt < CACHE_TTL
  const isPaused = now < cache.retryAt
  if (isFresh || isPaused) {
    return
  }

  const response = await request(apiUrl)
  if (!response.ok) {
    // Пока лимит не сбросился, каждый запрос получит тот же отказ. Время сброса
    // GitHub присылает в секундах, без него ждём обычный час
    const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000
    writeCache(storage, { ...cache, retryAt: reset > now ? reset : now + CACHE_TTL })
    throw new Error(`GitHub ответил ${response.status}`)
  }

  const { stargazers_count: count } = await response.json()
  if (!isStarsCount(count)) {
    throw new Error('В ответе GitHub нет числа звёзд')
  }

  writeCache(storage, { count, savedAt: now })
  onCount(count)
}

export async function init(doc = document, options) {
  const widget = doc.querySelector('.github-widget')
  if (!widget) {
    return
  }

  const stargazers = widget.querySelector('.github-widget__stargazers')
  const show = (count) => {
    stargazers.textContent = formatStars(count)
    // Имя начинается с видимого текста, чтобы ссылку можно было назвать голосом
    stargazers.setAttribute('aria-label', `${stargazers.textContent}, всего звёзд: ${count}`)
    widget.classList.add(LOADED_CLASS)
  }

  try {
    await loadStars(widget.dataset.apiUrl, show, options)
  } catch (error) {
    // Без числа остаётся круглая ссылка на репозиторий, с прежним числом виджет не меняется
    console.warn('Не получилось обновить число звёзд репозитория контента.', error)
  }
}

init()
