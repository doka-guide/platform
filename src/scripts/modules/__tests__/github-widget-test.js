/**
 * @jest-environment jsdom
 */

import path from 'node:path'
import nunjucks from 'nunjucks'
import { response } from '../../../../test/helpers/fetch-response.js'
import { formatStars, init, loadStars } from '../github-widget.js'

const API = 'https://api.github.com/repos/doka-guide/content'
const KEY = 'github-widget-stars'
const NOW = Date.UTC(2026, 11, 1, 12)
const HOUR = 60 * 60 * 1000

const rateLimited = (headers = {}) => response({ message: 'API rate limit exceeded' }, { status: 403, headers })

function memoryStorage(cache) {
  const data = cache ? { [KEY]: JSON.stringify(cache) } : {}
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value
    },
    saved: () => JSON.parse(data[KEY] ?? 'null'),
  }
}

// Собирает числа, которые виджет показал бы по очереди
async function load(storage, request) {
  const shown = []
  const result = loadStars(API, (count) => shown.push(count), { request, storage, now: NOW })
  return { shown, result }
}

describe('formatStars', () => {
  test.each([
    [999, '999'],
    [1000, '1к'],
    [1234, '1,2к'],
  ])('%i → %s', (count, expected) => {
    expect(formatStars(count)).toBe(expected)
  })
})

describe('loadStars', () => {
  test('без кеша берёт число из GitHub и запоминает его со временем', async () => {
    const storage = memoryStorage()
    const { shown, result } = await load(storage, async () => response({ stargazers_count: 1234 }))

    await result
    expect(shown).toEqual([1234])
    expect(storage.saved()).toEqual({ count: 1234, savedAt: NOW })
  })

  test('со свежим кешем не ходит в GitHub', async () => {
    const request = jest.fn()
    const { shown, result } = await load(memoryStorage({ count: 1234, savedAt: NOW - HOUR + 1 }), request)

    await result
    expect(shown).toEqual([1234])
    expect(request).not.toHaveBeenCalled()
  })

  test('старое число показывает сразу, а после ответа GitHub меняет на новое', async () => {
    let answer
    const request = () => new Promise((resolve) => (answer = resolve))
    const { shown, result } = await load(memoryStorage({ count: 1234, savedAt: NOW - HOUR }), request)

    expect(shown).toEqual([1234])
    answer(response({ stargazers_count: 1300 }))
    await result
    expect(shown).toEqual([1234, 1300])
  })

  test('без сети оставляет старое число и не трогает кеш', async () => {
    const cache = { count: 1234, savedAt: NOW - 2 * HOUR }
    const storage = memoryStorage(cache)
    const { shown, result } = await load(storage, async () => Promise.reject(new TypeError('Failed to fetch')))

    await expect(result).rejects.toThrow('Failed to fetch')
    expect(shown).toEqual([1234])
    expect(storage.saved()).toEqual(cache)
  })

  test('после отказа по лимиту не ходит в GitHub до сброса лимита', async () => {
    const resetAt = NOW + 20 * 60 * 1000
    const storage = memoryStorage({ count: 1234, savedAt: NOW - 2 * HOUR })
    const first = await load(storage, async () => rateLimited({ 'x-ratelimit-reset': String(resetAt / 1000) }))
    await expect(first.result).rejects.toThrow('403')

    const request = jest.fn()
    const second = await load(storage, request)
    await second.result
    expect(request).not.toHaveBeenCalled()
    expect(second.shown).toEqual([1234])
    expect(storage.saved().retryAt).toBe(resetAt)
  })

  test('без времени сброса в ответе GitHub ждёт час', async () => {
    const storage = memoryStorage()
    const { result } = await load(storage, async () => rateLimited())

    await expect(result).rejects.toThrow('403')
    expect(storage.saved()).toEqual({ retryAt: NOW + HOUR })
  })

  test('без доступа к localStorage всё равно показывает число', async () => {
    const brokenStorage = {
      getItem() {
        throw new Error('SecurityError')
      },
      setItem() {
        throw new Error('SecurityError')
      },
    }
    const { shown, result } = await load(brokenStorage, async () => response({ stargazers_count: 5 }))

    await result
    expect(shown).toEqual([5])
  })

  test('ответ без числа звёзд не показывает и не запоминает', async () => {
    const storage = memoryStorage()
    const { shown, result } = await load(storage, async () => response({ stargazers_count: '1234' }))

    await expect(result).rejects.toThrow('нет числа звёзд')
    expect(shown).toEqual([])
    expect(storage.saved()).toBeNull()
  })
})

describe('виджет на странице', () => {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(path.join(__dirname, '../../../includes')))
  let widget

  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    document.body.innerHTML = env.render('blocks/github-widget.njk', {
      constants: { contentRepLink: 'https://github.com/doka-guide/content' },
    })
    widget = document.querySelector('.github-widget')
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('показывает число, а имя ссылки для скринридера начинает с видимого текста', async () => {
    const request = async (url) => response({ stargazers_count: url === API ? 1234 : null })

    await init(document, { request, storage: memoryStorage(), now: NOW })

    const stargazers = widget.querySelector('.github-widget__stargazers')
    expect(stargazers.textContent).toBe('1,2к')
    expect(stargazers.getAttribute('aria-label')).toBe('1,2к, всего звёзд: 1234')
    expect(widget.classList.contains('github-widget--loaded')).toBe(true)
  })

  test('без числа остаётся ссылкой на репозиторий', async () => {
    await init(document, { request: async () => rateLimited(), storage: memoryStorage(), now: NOW })

    expect(widget.querySelector('.github-widget__stargazers').textContent).toBe('')
    expect(widget.classList.contains('github-widget--loaded')).toBe(false)
  })
})
