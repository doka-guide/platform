/**
 * @jest-environment jsdom
 */

import path from 'node:path'
import nunjucks from 'nunjucks'
import { formatStars, getStarsCount, init } from '../github-widget.js'

const REPO = 'https://github.com/doka-guide/content'
const API = 'https://api.github.com/repos/doka-guide/content'

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(path.join(__dirname, '../../../includes')))

function renderWidget() {
  document.body.innerHTML = env.render('blocks/github-widget.njk', { constants: { contentRepLink: REPO } })
  return document.querySelector('.github-widget')
}

function response(body, { status = 200 } = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function memoryStorage(initial = {}) {
  const data = { ...initial }
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value
    },
    data,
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

const NOW = Date.UTC(2026, 11, 1, 12)
const HOUR = 60 * 60 * 1000

function cached(count, savedAt) {
  return memoryStorage({ 'github-widget-stars': JSON.stringify({ count, savedAt }) })
}

describe('getStarsCount', () => {
  test('берёт число из ответа GitHub и запоминает его со временем', async () => {
    const request = jest.fn(async () => response({ stargazers_count: 1234 }))
    const storage = memoryStorage()

    await expect(getStarsCount(API, { request, storage, now: NOW })).resolves.toBe(1234)
    expect(request).toHaveBeenCalledWith(API)
    expect(JSON.parse(storage.data['github-widget-stars'])).toEqual({ count: 1234, savedAt: NOW })
  })

  test('в течение часа не ходит в GitHub повторно', async () => {
    const request = jest.fn()

    await expect(getStarsCount(API, { request, storage: cached(1234, NOW - HOUR + 1), now: NOW })).resolves.toBe(1234)
    expect(request).not.toHaveBeenCalled()
  })

  test('через час запрашивает число заново', async () => {
    const request = jest.fn(async () => response({ stargazers_count: 1300 }))
    const storage = cached(1234, NOW - HOUR)

    await expect(getStarsCount(API, { request, storage, now: NOW })).resolves.toBe(1300)
    expect(request).toHaveBeenCalledTimes(1)
  })

  test('ноль звёзд в кеше — это число, а не пустой кеш', async () => {
    const request = jest.fn()

    await expect(getStarsCount(API, { request, storage: cached(0, NOW), now: NOW })).resolves.toBe(0)
    expect(request).not.toHaveBeenCalled()
  })

  test.each([
    ['не JSON', 'NaN'],
    ['без числа', JSON.stringify({ count: '1234', savedAt: NOW })],
    ['без времени', JSON.stringify({ count: 1234 })],
  ])('кеш %s не выдаёт за число и идёт в GitHub', async (_, saved) => {
    const request = jest.fn(async () => response({ stargazers_count: 5 }))
    const storage = memoryStorage({ 'github-widget-stars': saved })

    await expect(getStarsCount(API, { request, storage, now: NOW })).resolves.toBe(5)
    expect(request).toHaveBeenCalledTimes(1)
  })

  test('без доступа к localStorage всё равно отдаёт число', async () => {
    const request = jest.fn(async () => response({ stargazers_count: 5 }))

    await expect(getStarsCount(API, { request, storage: brokenStorage })).resolves.toBe(5)
  })

  test('лимит запросов GitHub — ошибка, а не NaN', async () => {
    const request = async () => response({ message: 'API rate limit exceeded' }, { status: 403 })
    const storage = memoryStorage()

    await expect(getStarsCount(API, { request, storage })).rejects.toThrow('403')
    expect(storage.data).toEqual({})
  })

  test('ответ без числа звёзд — ошибка', async () => {
    const request = async () => response({ stargazers_count: '1234' })

    await expect(getStarsCount(API, { request, storage: memoryStorage() })).rejects.toThrow('нет числа звёзд')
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

    await init(document, { request, storage: memoryStorage() })

    const stargazers = widget.querySelector('.github-widget__stargazers')
    expect(request).toHaveBeenCalledWith(API)
    expect(stargazers.textContent).toBe('1,2к')
    expect(stargazers.getAttribute('aria-label')).toBe('1,2к, всего звёзд: 1234')
    expect(widget.classList.contains('github-widget--loaded')).toBe(true)
  })

  test.each([
    ['без сети', async () => Promise.reject(new TypeError('Failed to fetch'))],
    ['при лимите GitHub', async () => response({ message: 'API rate limit exceeded' }, { status: 403 })],
  ])('%s остаётся ссылкой на репозиторий без числа', async (_, request) => {
    const widget = renderWidget()

    await init(document, { request, storage: memoryStorage() })

    const stargazers = widget.querySelector('.github-widget__stargazers')
    expect(stargazers.textContent).toBe('')
    expect(stargazers.hasAttribute('aria-label')).toBe(false)
    expect(widget.classList.contains('github-widget--loaded')).toBe(false)
    expect(console.warn).toHaveBeenCalled()
  })

  test('без виджета на странице ничего не запрашивает', async () => {
    document.body.innerHTML = ''
    const request = jest.fn()

    await init(document, { request, storage: memoryStorage() })

    expect(request).not.toHaveBeenCalled()
  })
})
