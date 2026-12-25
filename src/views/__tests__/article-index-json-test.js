const articleIndexJson = require('../article-index-json.11tydata')

// Элемент коллекции 11ty в том виде, в каком его видят вычисляемые поля:
// разобранный фронтматтер в data, исходный текст без фронтматтера в rawInput.
function article({ slug, title, tags = ['doka'], related = [], body = '' }) {
  return {
    fileSlug: slug,
    data: { title, tags, related },
    rawInput: body,
  }
}

function computeJson(categoryArticles, category = 'css') {
  return articleIndexJson.eleventyComputed.json({ category, categoryArticles })
}

describe('article-index-json: сборка индекса раздела', () => {
  it('включает все статьи раздела, а не только первую', () => {
    // Регрессия: filter и reduce вызывались с async-колбэками. Промис всегда
    // истинный, поэтому filter не фильтровал, а аккумулятор reduce после первой
    // итерации становился промисом — в файл попадала ровно одна статья.
    const json = computeJson([
      article({ slug: 'accent-color', title: '`accent-color`' }),
      article({ slug: 'align-items', title: '`align-items`' }),
      article({ slug: 'backdrop-filter', title: '`backdrop-filter`' }),
    ])

    expect(Object.keys(json)).toHaveLength(3)
    expect(Object.keys(json)).toEqual(['`accent-color`', '`align-items`', '`backdrop-filter`'])
  })

  it('включает статьи с тегом article, а не только доки', () => {
    // Регрессия: индекс брал только материалы с тегом doka. В рецептах их нет
    // совсем, поэтому recipes/index.json был пустым, а в tools/index.json
    // оставалось 4 материала из 92.
    const json = computeJson(
      [
        article({ slug: 'ajax-form', title: 'Отправка формы', tags: ['article'] }),
        article({ slug: 'dark-theme', title: 'Тёмная тема', tags: ['article'] }),
      ],
      'recipes',
    )

    expect(Object.keys(json)).toEqual(['Отправка формы', 'Тёмная тема'])
    expect(json['Отправка формы'].path).toBe('/recipes/ajax-form/')
  })

  it('сохраняет статьи с одинаковым заголовком', () => {
    const json = computeJson(
      [
        article({ slug: 'array-foreach', title: '`.forEach()`' }),
        article({ slug: 'set-foreach', title: '`.forEach()`' }),
        article({ slug: 'array-map', title: '`.map()`' }),
      ],
      'js',
    )

    expect(Object.entries(json).map(([key, { path }]) => [key, path])).toEqual([
      ['`.forEach()` (array-foreach)', '/js/array-foreach/'],
      ['`.forEach()` (set-foreach)', '/js/set-foreach/'],
      ['`.map()`', '/js/array-map/'],
    ])
  })

  it('складывает путь из раздела и слага', () => {
    const json = computeJson([article({ slug: 'display', title: '`display`' })], 'css')

    expect(json['`display`'].path).toBe('/css/display/')
  })

  it('переносит связанные материалы как есть', () => {
    const json = computeJson([article({ slug: 'display', title: '`display`', related: ['js/array'] })])

    expect(json['`display`'].related).toEqual(['js/array'])
  })

  it('берёт в краткое описание текст до второго заголовка', () => {
    const body = ['## Кратко', '', 'Первое предложение.', '', '## Подробно', '', 'Много текста.'].join('\n')
    const json = computeJson([article({ slug: 'display', title: '`display`', body })])

    expect(json['`display`'].summary).toEqual(['Первое предложение.'])
  })

  it('собирает подзаголовки и пропускает решётки в блоках кода', () => {
    const body = ['## Кратко', '', '## Как понять', '', '```bash', '## комментарий', '```', '', '### Замыкание'].join(
      '\n',
    )
    const json = computeJson([article({ slug: 'closures', title: 'Области видимости', body })], 'js')

    expect(json['Области видимости'].headings).toEqual(['Как понять', 'Замыкание'])
  })

  it('не падает, когда 11ty зондирует поле через Proxy', () => {
    // Вычисляемые поля вызываются дважды: сначала на прокси, чтобы построить
    // граф зависимостей данных, и только потом на настоящих коллекциях.
    expect(computeJson(undefined)).toEqual({})
    expect(computeJson({ then: () => {} })).toEqual({})
  })
})

describe('article-index-json: текст файла', () => {
  const json = { '`<script>`': { summary: ['Скрипты кладут в [`<head>`](/html/head/).'] } }
  const text = articleIndexJson.eleventyComputed.jsonText({ json })

  it('не содержит угловых скобок', () => {
    // nginx на doka.guide вставляет аналитику после первого `<head>` даже в
    // application/json — и индекс раздела html переставал разбираться.
    expect(text).not.toMatch(/</)
  })

  it('разбирается обратно в тот же объект', () => {
    expect(JSON.parse(text)).toEqual(json)
  })
})
