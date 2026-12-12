/**
 * Форма слова для числа по правилам русского языка: 1 пулреквест, 2 пулреквеста, 5 пулреквестов.
 * 11–14 берут форму many: 11 пулреквестов, 112 пулреквестов
 * @param {number|string} number
 * @param {string} one форма для 1, 21, 101
 * @param {string} few форма для 2–4, 22–24
 * @param {string} many форма для 0, 5–20, 25–30
 * @returns {string}
 */
function pluralize(number, one, few, many) {
  const n = Math.abs(parseInt(number, 10))
  const lastDigit = n % 10
  const lastTwoDigits = n % 100

  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
    return many
  }
  if (lastDigit === 1) {
    return one
  }
  if (lastDigit >= 2 && lastDigit <= 4) {
    return few
  }
  return many
}

module.exports = { pluralize }
