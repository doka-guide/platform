// Подзаголовки статьи: по ним поиск MCP-сервера находит темы, которых нет
// в заголовке. «Замыкание» живёт внутри «Областей видимости». Блоки кода
// выкидываем: в них с решётки начинаются комментарии и примеры markdown.
function getHeadings(text) {
  return text
    .replace(/^ *(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ *\1 *$/gm, '')
    .split('\n')
    .filter((line) => /^#{2,6} /.test(line))
    .map((line) => line.replace(/^#+ /, '').trim())
    .filter((heading) => heading !== 'Кратко')
}

module.exports = {
  pagination: {
    data: 'collections.articleIndexes',
    size: 1,
    alias: 'articleIndex',
  },

  permalink: '/{{ articleIndex.fileSlug }}/index.json',

  eleventyComputed: {
    category: function (data) {
      const { articleIndex } = data
      return articleIndex.fileSlug
    },

    categoryArticles: function (data) {
      const { collections, category } = data
      return collections[category]
    },

    json: function (data) {
      const { category, categoryArticles } = data

      // Раньше здесь читался внутренний API 11ty — template._frontMatterDataCache
      // и template.inputContent. В третьей версии их нет, всё нужное лежит в
      // публичных article.data и article.rawInput. Важное отличие: rawInput
      // отдаёт текст уже без фронтматтера, поэтому пропускать его split'ом
      // по «---» больше не надо.
      //
      // Заодно убраны async-колбэки у filter и reduce. Промис всегда истинный,
      // поэтому filter ничего не отсеивал, а аккумулятор reduce после первой
      // итерации становился промисом — из-за этого в файл попадала ровно одна
      // статья вместо всего раздела.
      // 11ty зондирует вычисляемые поля через Proxy, чтобы понять, какие
      // данные они читают. На этом проходе categoryArticles — не массив,
      // поэтому проверка обязательна.
      if (!Array.isArray(categoryArticles)) {
        return {}
      }

      // Отбора по тегу doka здесь нет намеренно. В коллекции раздела лежат только
      // index.md материалов, и у каждого тег doka или article. Отбор по doka
      // оставлял рецепты пустыми, а из tools — 4 материала из 92.
      //
      // Ключ объекта — заголовок, а в js он повторяется: `.forEach()` есть
      // и у массива, и у Set. Одинаковые ключи затирают друг друга, поэтому
      // к повторам дописываем слаг, иначе статья пропадает из индекса молча.
      const titleCounts = new Map()
      categoryArticles.forEach(({ data: { title } }) => {
        titleCounts.set(title, (titleCounts.get(title) || 0) + 1)
      })

      return categoryArticles.reduce((map, article) => {
        const { title } = article.data
        const key = titleCounts.get(title) > 1 ? `${title} (${article.fileSlug})` : title
        const lines = (article.rawInput ?? '').split('\n')
        const headingIndices = []

        lines.forEach((line, index) => {
          if (line.startsWith('## ')) {
            headingIndices.push(index)
          }
        })

        map[key] = {
          path: `/${category}/${article.fileSlug}/`,
          related: article.data.related,
          summary: lines
            .slice(0, headingIndices[1])
            .filter((line) => line !== '')
            .filter((line) => line !== '## Кратко'),
          headings: getHeadings(article.rawInput ?? ''),
        }

        return map
      }, {})
    },

    // nginx на doka.guide через sub_filter вставляет аналитику после первого
    // `<head>` в любом ответе, включая application/json. В «Кратко» статей
    // HTML этот тег встречается текстом, и индекс раздела переставал быть
    // валидным JSON. Экранированная `<` для JSON та же `<`, но nginx
    // её не узнаёт.
    jsonText: function (data) {
      return JSON.stringify(data.json).replace(/</g, '\\u003c')
    },
  },
}
