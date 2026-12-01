const { getPersonLink, shortenUrl, splitForBreaks } = require('../person-link/person-link')

describe('shortenUrl', () => {
  it.each([
    ['https://alena.rocks', 'alena.rocks'],
    ['http://alena.rocks', 'alena.rocks'],
    ['https://www.alena.rocks/', 'alena.rocks'],
    ['HTTPS://alena.rocks//', 'alena.rocks'],
    ['https://www.linkedin.com/in/arudenko-/', 'linkedin.com/in/arudenko-'],
  ])('%s → %s', (url, expected) => {
    expect(shortenUrl(url)).toBe(expected)
  })

  it('не трогает www в середине адреса', () => {
    expect(shortenUrl('https://example.com/www.page')).toBe('example.com/www.page')
  })
})

describe('splitForBreaks', () => {
  it('разрывает перед точкой и слешем', () => {
    expect(splitForBreaks('linkedin.com/in/elvir-bekirov')).toEqual(['linkedin', '.com', '/in', '/elvir-bekirov'])
  })

  it('без невидимых символов: при копировании адрес остаётся адресом', () => {
    expect(splitForBreaks('pavel.mineev.me').join('')).toBe('pavel.mineev.me')
  })

  it('короткий адрес без знаков оставляет целым', () => {
    expect(splitForBreaks('localhost')).toEqual(['localhost'])
  })
})

describe('getPersonLink', () => {
  it('без адреса ничего не возвращает', () => {
    expect(getPersonLink(undefined, 'solarrust')).toBeUndefined()
    expect(getPersonLink('', 'solarrust')).toBeUndefined()
  })

  it('для GitHub подписывает идентификатором участника', () => {
    expect(getPersonLink('https://github.com/solarrust', 'solarrust')).toEqual({
      type: 'github',
      parts: ['solarrust'],
    })
  })

  it.each([
    ['https://twitter.com/doka_guide', 'twitter', 'doka_guide'],
    ['https://www.twitter.com/doka_guide/', 'twitter', 'doka_guide'],
    ['https://x.com/doka_guide', 'twitter', 'doka_guide'],
    ['https://www.behance.net/KiraKusto', 'behance', 'KiraKusto'],
    ['https://t.me/doka_guide', 'telegram', 'doka_guide'],
  ])('%s — %s с ником %s', (url, type, nick) => {
    expect(getPersonLink(url, 'someone')).toEqual({ type, parts: [nick] })
  })

  it.each([
    ['https://pavel.mineev.me', ['pavel', '.mineev', '.me']],
    ['https://dropbox.com/u/someone', ['dropbox', '.com', '/u', '/someone']],
    ['https://example.com/github.com/someone', ['example', '.com', '/github', '.com', '/someone']],
  ])('%s — обычная ссылка, а не соцсеть из середины адреса', (url, parts) => {
    expect(getPersonLink(url, 'someone')).toEqual({ type: 'link', parts })
  })

  it('обычную ссылку подписывает коротким адресом', () => {
    expect(getPersonLink('https://www.linkedin.com/in/kutepoff/', 'someone')).toEqual({
      type: 'link',
      parts: ['linkedin', '.com', '/in', '/kutepoff'],
    })
  })
})
