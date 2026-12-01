const fs = require('fs')
const path = require('path')

const robots = fs.readFileSync(path.join(__dirname, '../robots.txt'), 'utf8')

// Группа — подряд идущие строки User-agent и правила после них до пустой строки
const groups = robots
  .split(/\n\s*\n/)
  .map((block) => block.split('\n').filter(Boolean))
  .filter((lines) => /^user-agent:/i.test(lines[0]))
  .map((lines) => ({
    rules: lines.filter((line) => !/^user-agent:/i.test(line)),
  }))

describe('robots.txt', () => {
  it('закрывает поиск в каждой группе: бот с именной группой не читает группу *', () => {
    groups.forEach((group) => expect(group.rules).toContain('Disallow: /search'))
  })
})
