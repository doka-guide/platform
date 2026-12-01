// Ответ fetch для тестов: только то, что читают модули сайта.

'use strict'

function response(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name] ?? null },
    json: async () => body,
    text: async () => body,
  }
}

module.exports = { response }
