// Число звёзд берётся из открытого API GitHub. Без токена оно отвечает
// 60 раз в час на один IP, поэтому число запоминается до конца сессии:
// иначе запрос уходил бы с каждой открытой статьёй, и при активном чтении
// или за общим офисным IP виджет быстро остался бы без числа.
const STORAGE_KEY = 'github-widget-stars'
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
    const saved = storage.getItem(STORAGE_KEY)
    // Number(null) — это 0, а пустой кеш не должен выглядеть как ноль звёзд
    return saved !== null && isStarsCount(Number(saved)) ? Number(saved) : null
  } catch {
    // sessionStorage недоступен в части приватных режимов
    return null
  }
}

function writeCache(storage, value) {
  try {
    storage.setItem(STORAGE_KEY, String(value))
  } catch {
    // Без кеша виджет тоже работает, просто запросит число снова
  }
}

export async function getStarsCount(apiUrl, { request = fetch, storage = sessionStorage } = {}) {
  const cached = readCache(storage)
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

  writeCache(storage, count)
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
    stargazers.setAttribute('aria-label', `Звёзд у репозитория на GitHub: ${count}`)
    stargazers.hidden = false
    widget.classList.add(LOADED_CLASS)
  } catch (error) {
    // Без числа остаётся круглая ссылка на репозиторий, этого достаточно
    console.warn('Не получилось узнать число звёзд репозитория контента.', error)
  }
}

init()
