const { getPersonLink } = require('../person-link/person-link')

describe('getPersonLink', () => {
  it('без адреса ничего не возвращает', () => {
    expect(getPersonLink(undefined, 'solarrust')).toBeUndefined()
  })

  it('для GitHub подписывает идентификатором участника', () => {
    expect(getPersonLink('https://github.com/AgarkovRoman', 'agarkov')).toEqual({ type: 'github', parts: ['agarkov'] })
  })

  it.each([
    ['https://twitter.com/doka_guide', 'twitter'],
    ['https://x.com/doka_guide', 'twitter'],
    ['https://www.behance.net/doka_guide/', 'behance'],
    ['https://t.me/doka_guide', 'telegram'],
  ])('%s — %s с ником', (url, type) => {
    expect(getPersonLink(url, 'someone')).toEqual({ type, parts: ['doka_guide'] })
  })

  it('обычную ссылку обрезает и разрешает перенос перед точкой и слешем', () => {
    expect(getPersonLink('https://www.linkedin.com/in/kutepoff/', 'someone')).toEqual({
      type: 'link',
      parts: ['linkedin', '.com', '/in', '/kutepoff'],
    })
  })

  it('не находит соцсеть в середине адреса', () => {
    expect(getPersonLink('https://dropbox.com/u/someone', 'someone').type).toBe('link')
  })
})
