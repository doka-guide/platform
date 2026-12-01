/**
 * @jest-environment jsdom
 */

import path from 'node:path'
import nunjucks from 'nunjucks'
import { formatStars, init, loadStars } from '../github-widget.js'

const REPO = 'https://github.com/doka-guide/content'
const API = 'https://api.github.com/repos/doka-guide/content'
const KEY = 'github-widget-stars'
const NOW = Date.UTC(2026, 11, 1, 12)
const HOUR = 60 * 60 * 1000

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(path.join(__dirname, '../../../includes')))

function renderWidget() {
  document.body.innerHTML = env.render('blocks/github-widget.njk', { constants: { contentRepLink: REPO } })
  return document.querySelector('.github-widget')
}

function response(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name] ?? null },
    json: async () => body,
  }
}

const rateLimited = (resetAt) =>
  response(
    { message: 'API rate limit exceeded' },
    { status: 403, headers: resetAt ? { 'x-ratelimit-reset': String(resetAt / 1000) } : {} },
  )

function memoryStorage(cache) {
  const data = cache === undefined ? {} : { [KEY]: typeof cache === 'string' ? cache : JSON.stringify(cache) }
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value
    },
    saved: () => JSON.parse(data[KEY] ?? 'null'),
  }
}

const brokenStorage = {
  getItem() {
    throw new Error('SecurityError')
  },
  setItem() {
    throw new Error('SecurityError')
  },
}

async function load(storage, request) {
  const onCount = jest.fn()
  const result = loadStars(API, onCount, { request, storage, now: NOW })
  return { onCount, result }
}

describe('formatStars', () => {
  test.each([
    [0, '0'],
    [7, '7'],
    [999, '999'],
    [1000, '1к'],
    [1049, '1к'],
    [1050, '1,1к'],
    [1234, '1,2к'],
    [9960, '10к'],
    [12345, '12,3к'],
  ])('%i → %s', (count, expected) => {
    expect(formatStars(count)).toBe(expected)
  })
})

describe('loadStars', () => {
  test('без кеша берёт число из GitHub и запоминает его со временем', async () => {
    const request = jest.fn(async () => response({ stargazers_count: 1234 }))
    const storage = memoryStorage()
    const { onCount, result } = await load(storage, request)

    await result
    expect(request).toHaveBeenCalledWith(API)
    expect(onCount.mock.calls).toEqual([[1234]])
    expect(storage.saved()).toEqual({ count: 1234, savedAt: NOW })
  })

  test('свежий кеш показывает сразу и в GitHub не ходит', async () => {
    const request = jest.fn()
    const { onCount, result } = await load(memoryStorage({ count: 1234, savedAt: NOW - HOUR + 1 }), request)

    await result
    expect(onCount.mock.calls).toEqual([[1234]])
    expect(request).not.toHaveBeenCalled()
  })

  test('ноль звёзд в кеше — это число, а не пустой кеш', async () => {
    const request = jest.fn()
    const { onCount, result } = await load(memoryStorage({ count: 0, savedAt: NOW }), request)

    await result
    expect(onCount.mock.calls).toEqual([[0]])
    expect(request).not.toHaveBeenCalled()
  })

  test('старый кеш показывает до ответа GitHub, потом обновляет число', async () => {
    let answer
    const request = jest.fn(() => new Promise((resolve) => (answer = resolve)))
    const storage = memoryStorage({ count: 1234, savedAt: NOW - HOUR })
    const { onCount, result } = await load(storage, request)

    expect(onCount.mock.calls).toEqual([[1234]])
    answer(response({ stargazers_count: 1300 }))
    await result
    expect(onCount.mock.calls).toEqual([[1234], [1300]])
    expect(storage.saved()).toEqual({ count: 1300, savedAt: NOW })
  })

  test('без сети оставляет старое число и кеш как был', async () => {
    const cache = { count: 1234, savedAt: NOW - 2 * HOUR }
    const storage = memoryStorage(cache)
    const { onCount, result } = await load(storage, async () => Promise.reject(new TypeError('Failed to fetch')))

    await expect(result).rejects.toThrow('Failed to fetch')
    expect(onCount.mock.calls).toEqual([[1234]])
    expect(storage.saved()).toEqual(cache)
  })

  test('при лимите не ходит в GitHub до сброса лимита и держит старое число', async () => {
    const resetAt = NOW + 20 * 60 * 1000
    const storage = memoryStorage({ count: 1234, savedAt: NOW - 2 * HOUR })
    const first = await load(storage, async () => rateLimited(resetAt))

    await expect(first.result).rejects.toThrow('403')
    expect(first.onCount.mock.calls).toEqual([[1234]])
    expect(storage.saved()).toEqual({ count: 1234, savedAt: NOW - 2 * HOUR, retryAt: resetAt })

    const request = jest.fn()
    const second = await load(storage, request)
    await second.result
    expect(request).not.toHaveBeenCalled()
    expect(second.onCount.mock.calls).toEqual([[1234]])
  })

  test('после сброса лимита снова спрашивает GitHub', async () => {
    const request = jest.fn(async () => response({ stargazers_count: 1300 }))
    const storage = memoryStorage({ count: 1234, savedAt: NOW - 2 * HOUR, retryAt: NOW })
    const { result } = await load(storage, request)

    await result
    expect(request).toHaveBeenCalledTimes(1)
    expect(storage.saved()).toEqual({ count: 1300, savedAt: NOW })
  })

  test('без времени сброса в ответе ждёт час', async () => {
    const storage = memoryStorage()
    const { onCount, result } = await load(storage, async () => rateLimited())

    await expect(result).rejects.toThrow('403')
    expect(onCount).not.toHaveBeenCalled()
    expect(storage.saved()).toEqual({ retryAt: NOW + HOUR })
  })

  test.each([
    ['не JSON', 'NaN'],
    ['не объект', '42'],
    ['без числа', { count: '1234', savedAt: NOW }],
  ])('кеш %s не выдаёт за число и идёт в GitHub', async (_, cache) => {
    const request = jest.fn(async () => response({ stargazers_count: 5 }))
    const { onCount, result } = await load(memoryStorage(cache), request)

    await result
    expect(request).toHaveBeenCalledTimes(1)
    expect(onCount.mock.calls).toEqual([[5]])
  })

  test('кеш без времени считается старым', async () => {
    const request = jest.fn(async () => response({ stargazers_count: 5 }))
    const { onCount, result } = await load(memoryStorage({ count: 1234 }), request)

    await result
    expect(onCount.mock.calls).toEqual([[1234], [5]])
  })

  test('без доступа к localStorage всё равно отдаёт число', async () => {
    const { onCount, result } = await load(brokenStorage, async () => response({ stargazers_count: 5 }))

    await result
    expect(onCount.mock.calls).toEqual([[5]])
  })

  test('ответ без числа звёзд — ошибка', async () => {
    const { onCount, result } = await load(memoryStorage(), async () => response({ stargazers_count: '1234' }))

    await expect(result).rejects.toThrow('нет числа звёзд')
    expect(onCount).not.toHaveBeenCalled()
  })
})

describe('виджет на странице', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('шаблон ведёт на репозиторий и берёт адрес API из него же', () => {
    const widget = renderWidget()

    expect(widget.dataset.apiUrl).toBe(API)
    expect(widget.querySelector('.github-widget__repository').getAttribute('href')).toBe(REPO)
    expect(widget.querySelector('.github-widget__stargazers').getAttribute('href')).toBe(`${REPO}/stargazers`)
  })

  test('до ответа GitHub виджет не в состоянии с числом, а у ссылки на репозиторий есть имя', () => {
    const widget = renderWidget()
    const repository = widget.querySelector('.github-widget__repository')

    expect(widget.classList.contains('github-widget--loaded')).toBe(false)
    expect(repository.querySelector('.visually-hidden').textContent).toBe('Репозиторий контента Доки на GitHub')
  })

  test('видимая подпись «Звёзд» входит в имя ссылки на репозиторий', () => {
    const label = renderWidget().querySelector('.github-widget__label')

    expect(label.textContent).toBe('Звёзд')
    expect(label.hasAttribute('aria-hidden')).toBe(false)
  })

  test('показывает число звёзд, а имя ссылки начинает с видимого текста', async () => {
    const widget = renderWidget()
    const request = jest.fn(async () => response({ stargazers_count: 1234 }))

    await init(document, { request, storage: memoryStorage(), now: NOW })

    const stargazers = widget.querySelector('.github-widget__stargazers')
    expect(request).toHaveBeenCalledWith(API)
    expect(stargazers.textContent).toBe('1,2к')
    expect(stargazers.getAttribute('aria-label')).toBe('1,2к, всего звёзд: 1234')
    expect(widget.classList.contains('github-widget--loaded')).toBe(true)
  })

  test('при ошибке GitHub показывает последнее известное число', async () => {
    const widget = renderWidget()
    const storage = memoryStorage({ count: 1234, savedAt: NOW - 2 * HOUR })

    await init(document, { request: async () => rateLimited(NOW + HOUR), storage, now: NOW })

    expect(widget.querySelector('.github-widget__stargazers').textContent).toBe('1,2к')
    expect(widget.classList.contains('github-widget--loaded')).toBe(true)
    expect(console.warn).toHaveBeenCalled()
  })

  test.each([
    ['без сети', async () => Promise.reject(new TypeError('Failed to fetch'))],
    ['при лимите GitHub', async () => rateLimited(NOW + HOUR)],
  ])('%s без кеша остаётся ссылкой на репозиторий без числа', async (_, request) => {
    const widget = renderWidget()

    await init(document, { request, storage: memoryStorage(), now: NOW })

    const stargazers = widget.querySelector('.github-widget__stargazers')
    expect(stargazers.textContent).toBe('')
    expect(stargazers.hasAttribute('aria-label')).toBe(false)
    expect(widget.classList.contains('github-widget--loaded')).toBe(false)
    expect(console.warn).toHaveBeenCalled()
  })

  test('без виджета на странице ничего не запрашивает', async () => {
    document.body.innerHTML = ''
    const request = jest.fn()

    await init(document, { request, storage: memoryStorage(), now: NOW })

    expect(request).not.toHaveBeenCalled()
  })
})
