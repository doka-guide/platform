const { getBaseline } = require('../baseline/baseline')

const ALL = { chrome: '57', edge: '16', firefox: '52', safari: '10.1' }

function key(baseline, support, dates = {}) {
  return { baseline, support, ...dates }
}

const webFeatures = {
  grid: {
    kind: 'feature',
    status: {
      baseline: 'high',
      baseline_low_date: '2017-10-17',
      baseline_high_date: '2020-04-17',
      support: ALL,
      by_compat_key: {
        'css.properties.grid': key('high', ALL, {
          baseline_low_date: '2017-10-17',
          baseline_high_date: '2020-04-17',
        }),
        'css.properties.grid-gap': key(
          'high',
          { chrome: '66', edge: '16', firefox: '61', safari: '12' },
          { baseline_low_date: '2018-09-17', baseline_high_date: '2021-03-17' },
        ),
        'css.properties.grid.masonry': key(false, { firefox: '77' }),
      },
    },
  },
  kbd: {
    kind: 'feature',
    status: {
      baseline: 'high',
      support: ALL,
      by_compat_key: {
        'html.elements.kbd': key(
          'high',
          { chrome: '1', edge: '12', firefox: '1', safari: '≤4' },
          { baseline_low_date: '≤2015-07-29', baseline_high_date: '≤2018-01-29' },
        ),
      },
    },
  },
  'light-dark': {
    kind: 'feature',
    status: {
      baseline: 'low',
      by_compat_key: {
        'css.types.color.light-dark': key(
          'low',
          { chrome: '123', edge: '123', firefox: '120', safari: '17.5' },
          { baseline_low_date: '2024-05-13' },
        ),
      },
    },
  },
  'old-grid': { kind: 'moved', redirect_target: 'grid' },
  gradients: {
    kind: 'split',
    redirect_targets: ['light-dark', 'kbd'],
  },
}

describe('getBaseline', () => {
  it('берёт версии и даты по ключам из статьи', () => {
    const result = getBaseline(
      [{ group: 'grid', features: ['css.properties.grid', 'css.properties.grid-gap'] }],
      webFeatures,
    )

    expect(result).toEqual({
      status: 'widely',
      date: '2021-03-17',
      versions: { chrome: '66', edge: '16', firefox: '61', safari: '12' },
    })
  })

  it('понижает статус, если хотя бы один ключ не базовый, и убирает неподдерживающие браузеры', () => {
    const result = getBaseline(
      [{ group: 'grid', features: ['css.properties.grid', 'css.properties.grid.masonry'] }],
      webFeatures,
    )

    expect(result).toEqual({ status: 'limited', date: null, versions: { firefox: '77' } })
  })

  it('берёт худший статус среди нескольких групп и дату по нему', () => {
    const result = getBaseline(
      [
        { group: 'grid', features: ['css.properties.grid'] },
        { group: 'light-dark', features: ['css.types.color.light-dark'] },
      ],
      webFeatures,
    )

    expect(result.status).toBe('newly')
    expect(result.date).toBe('2024-05-13')
    expect(result.versions).toEqual({ chrome: '123', edge: '123', firefox: '120', safari: '17.5' })
  })

  it('убирает «≤» из версий и дат', () => {
    const result = getBaseline([{ group: 'kbd', features: ['html.elements.kbd'] }], webFeatures)

    expect(result).toEqual({
      status: 'widely',
      date: '2018-01-29',
      versions: { chrome: '1', edge: '12', firefox: '1', safari: '4' },
    })
  })

  it('берёт данные группы, если ключей из статьи в ней нет', () => {
    const result = getBaseline([{ group: 'grid', features: ['css.properties.unknown'] }], webFeatures)

    expect(result).toEqual({ status: 'widely', date: '2020-04-17', versions: ALL })
  })

  it('следует за переехавшей группой', () => {
    const result = getBaseline([{ group: 'old-grid', features: ['css.properties.grid'] }], webFeatures)

    expect(result.versions).toEqual(ALL)
  })

  it('у распавшейся группы выбирает часть, где есть ключи статьи', () => {
    const result = getBaseline([{ group: 'gradients', features: ['html.elements.kbd'] }], webFeatures)

    expect(result.status).toBe('widely')
    expect(result.versions.safari).toBe('4')
  })

  it('сравнивает версии по числам, а не как строки', () => {
    const versions = {
      kind: 'feature',
      status: {
        baseline: 'low',
        by_compat_key: {
          a: key('low', { chrome: '9', edge: '9', firefox: '9', safari: '15.10' }),
          b: key('low', { chrome: '10', edge: '10', firefox: '10', safari: '15.4' }),
        },
      },
    }

    const result = getBaseline([{ group: 'versions', features: ['a', 'b'] }], { versions })

    expect(result.versions).toEqual({ chrome: '10', edge: '10', firefox: '10', safari: '15.10' })
  })

  it('возвращает null, если группы нет в web-features', () => {
    expect(getBaseline([{ group: 'nope', features: ['x'] }], webFeatures)).toBeNull()
  })
})
