const { pluralize } = require('../pluralize/pluralize')

const forms = ['пулреквест', 'пулреквеста', 'пулреквестов']

describe('pluralize', () => {
  it.each([1, 21, 101, 1001])('%i — пулреквест', (n) => {
    expect(pluralize(n, ...forms)).toBe('пулреквест')
  })

  it.each([2, 3, 4, 22, 34, 102])('%i — пулреквеста', (n) => {
    expect(pluralize(n, ...forms)).toBe('пулреквеста')
  })

  it.each([0, 5, 9, 10, 20, 25, 100])('%i — пулреквестов', (n) => {
    expect(pluralize(n, ...forms)).toBe('пулреквестов')
  })

  it.each([11, 12, 13, 14, 111, 112, 214])('%i — пулреквестов, а не пулреквест или пулреквеста', (n) => {
    expect(pluralize(n, ...forms)).toBe('пулреквестов')
  })

  it('понимает число строкой', () => {
    expect(pluralize('3', ...forms)).toBe('пулреквеста')
  })
})
