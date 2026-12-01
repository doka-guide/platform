const { pluralize } = require('../pluralize/pluralize')

describe('pluralize', () => {
  it.each([
    [21, 'пулреквест'],
    [3, 'пулреквеста'],
    [5, 'пулреквестов'],
    [112, 'пулреквестов'],
  ])('%i — %s', (n, expected) => {
    expect(pluralize(n, 'пулреквест', 'пулреквеста', 'пулреквестов')).toBe(expected)
  })
})
