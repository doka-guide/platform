const { findBreaks } = require('../../transforms/code-breakify-transform')

// Домен сверяем от начала адреса: иначе t.me находится внутри pavel.mineev.me,
// а x.com — внутри dropbox.com
const SERVICES = [
  { type: 'twitter', pattern: /^https?:\/\/(www\.)?(twitter|x)\.com\//i },
  { type: 'github', pattern: /^https?:\/\/(www\.)?github\.com\//i },
  { type: 'behance', pattern: /^https?:\/\/(www\.)?behance\.net\//i },
  { type: 'telegram', pattern: /^https?:\/\/(www\.)?t\.me\//i },
]

/**
 * Адрес без протокола, www. и слешей в конце: https://www.alena.rocks/ → alena.rocks
 * @param {string} url
 * @returns {string}
 */
function shortenUrl(url) {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')
}

/**
 * Режет адрес на куски, между которыми можно перенести строку.
 * Места разрыва те же, что в коде: перед точкой и слешем, чтобы знак в начале строки
 * показывал продолжение адреса. Без них длинный адрес переносится по одной букве
 * @param {string} text
 * @returns {string[]}
 */
function splitForBreaks(text) {
  const parts = []
  let start = 0

  for (const i of findBreaks(text)) {
    parts.push(text.slice(start, i))
    start = i
  }
  parts.push(text.slice(start))

  return parts
}

/**
 * Ссылка участника для страницы профиля: какой сервис и что написать в подписи.
 * Для соцсетей подпись — ник, для GitHub — идентификатор участника, для остальных — короткий адрес
 * @param {string|undefined} url
 * @param {string} personId
 * @returns {{type: string, parts: string[]} | undefined}
 */
function getPersonLink(url, personId) {
  if (!url) {
    return undefined
  }

  const service = SERVICES.find(({ pattern }) => pattern.test(url))

  if (!service) {
    return { type: 'link', parts: splitForBreaks(shortenUrl(url)) }
  }

  if (service.type === 'github') {
    return { type: 'github', parts: [personId] }
  }

  return { type: service.type, parts: [url.replace(service.pattern, '').replace(/\/+$/, '')] }
}

module.exports = { getPersonLink, shortenUrl, splitForBreaks }
