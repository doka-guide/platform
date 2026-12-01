// Число звёзд берётся из открытого API GitHub. Без токена оно отвечает
// 60 раз в час на один IP, поэтому число запоминается на час для всех вкладок:
// иначе запрос уходил бы с каждой открытой статьёй, и при активном чтении
// или за общим офисным IP виджет быстро остался бы без числа.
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

function readCache(storage, now) {
  try {
    const { count, savedAt } = JSON.parse(storage.getItem(STORAGE_KEY))
    return isStarsCount(count) && now - savedAt < CACHE_TTL ? count : null
  } catch {
    // Пустой или испорченный кеш, или localStorage недоступен в приватном режиме
    return null
  }
}

function writeCache(storage, count, now) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ count, savedAt: now }))
  } catch {
    // Без кеша виджет тоже работает, просто запросит число снова
  }
}

export async function getStarsCount(apiUrl, { request = fetch, storage = localStorage, now = Date.now() } = {}) {
  const cached = readCache(storage, now)
  if (cached !== null) {
    return cached
  }

  // При превышении лимита GitHub отвечает 403 с объектом ошибки, а не числом
  const response = await request(apiUrl)
  if (!response.ok) {
    throw new Error(`GitHub ответил ${response.status}`)
  }

  const { stargazers_count: count } = await response.json()
  if (!isStarsCount(count)) {
    throw new Error('В ответе GitHub нет числа звёзд')
  }

  writeCache(storage, count, now)
  return count
}

export async function init(doc = document, options) {
  const widget = doc.querySelector('.github-widget')
  if (!widget) {
    return
  }

  try {
    const count = await getStarsCount(widget.dataset.apiUrl, options)
    const stargazers = widget.querySelector('.github-widget__stargazers')
    stargazers.textContent = formatStars(count)
    // Имя начинается с видимого текста, чтобы ссылку можно было назвать голосом
    stargazers.setAttribute('aria-label', `${stargazers.textContent}, всего звёзд: ${count}`)
    widget.classList.add(LOADED_CLASS)
  } catch (error) {
    // Без числа остаётся круглая ссылка на репозиторий, этого достаточно
    console.warn('Не получилось узнать число звёзд репозитория контента.', error)
  }
}

init()
