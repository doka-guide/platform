/**
 * @jest-environment jsdom
 */

import { init, openPracticeFromHash, setFocusable } from '../practices'

function renderPractice() {
  document.body.innerHTML = `
    <article>
      <div class="practices__content content" tabindex="-1">
        <div class="practices__summary content">
          <div class="article-heading" id="na-praktike" tabindex="-1">
            <h3>Заголовок</h3>
            <button class="article-heading__copy-button">Скопировать ссылку</button>
          </div>
          <p><a href="/css/">ссылка</a></p>
          <span class="block-code__inner" tabindex="0">код</span>
          <details><summary>Подробнее</summary>текст</details>
          <button class="practices__toggler" type="button" data-collapsed>+ Развернуть</button>
        </div>
      </div>
    </article>
  `
  return {
    content: document.querySelector('.practices__content'),
    summary: document.querySelector('.practices__summary'),
    toggler: document.querySelector('.practices__toggler'),
    headingWrapper: document.querySelector('.article-heading'),
    headingButton: document.querySelector('.article-heading__copy-button'),
    link: document.querySelector('a'),
    code: document.querySelector('.block-code__inner'),
    details: document.querySelector('summary'),
  }
}

beforeEach(() => {
  window.scrollTo = jest.fn()
})

describe('setFocusable', () => {
  test('в свёрнутой карточке убирает из таба всё интерактивное, кроме кнопки раскрытия', () => {
    const { summary, toggler, headingButton, link, code, details } = renderPractice()

    setFocusable(summary, false)

    for (const element of [headingButton, link, code, details]) {
      expect(element.getAttribute('tabindex')).toBe('-1')
    }
    expect(toggler.hasAttribute('tabindex')).toBe(false)
  })

  test('при раскрытии возвращает исходный tabindex, а не обнуляет его', () => {
    const { summary, headingWrapper, link, code, details } = renderPractice()

    setFocusable(summary, false)
    setFocusable(summary, true)

    expect(code.getAttribute('tabindex')).toBe('0')
    expect(headingWrapper.getAttribute('tabindex')).toBe('-1')
    expect(link.hasAttribute('tabindex')).toBe(false)
    expect(details.hasAttribute('tabindex')).toBe(false)
  })

  test('прячет из таба ссылки внутри демки и возвращает их при раскрытии', () => {
    const { summary } = renderPractice()
    const iframe = document.createElement('iframe')
    summary.append(iframe)
    iframe.contentDocument.body.innerHTML = '<a href="/">ссылка в демке</a>'
    const iframeLink = iframe.contentDocument.querySelector('a')

    setFocusable(summary, false)
    expect(iframe.getAttribute('tabindex')).toBe('-1')
    expect(iframeLink.getAttribute('tabindex')).toBe('-1')

    setFocusable(summary, true)
    expect(iframe.hasAttribute('tabindex')).toBe(false)
    expect(iframeLink.hasAttribute('tabindex')).toBe(false)
  })

  test('не падает на демке с другого домена', () => {
    const { summary } = renderPractice()
    const iframe = document.createElement('iframe')
    Object.defineProperty(iframe, 'contentDocument', { get: () => null })
    summary.append(iframe)

    expect(() => setFocusable(summary, false)).not.toThrow()
    expect(iframe.getAttribute('tabindex')).toBe('-1')
  })

  test('повторное сворачивание не затирает сохранённое значение', () => {
    const { summary, code } = renderPractice()

    setFocusable(summary, false)
    setFocusable(summary, false)
    setFocusable(summary, true)

    expect(code.getAttribute('tabindex')).toBe('0')
  })
})

describe('кнопка раскрытия', () => {
  test('раскрывает карточку и ставит фокус в её начало', () => {
    const { content, toggler, code } = renderPractice()
    init()

    toggler.click()

    expect(content.classList.contains('practices__content--open')).toBe(true)
    expect(toggler.hasAttribute('data-collapsed')).toBe(false)
    expect(toggler.textContent).toBe('– Свернуть')
    expect(document.activeElement).toBe(content)
    expect(code.getAttribute('tabindex')).toBe('0')
  })

  test('при раскрытии не прокручивает страницу', () => {
    const { content, toggler } = renderPractice()
    const focus = jest.spyOn(content, 'focus')
    init()

    toggler.click()

    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  test('второе нажатие сворачивает карточку обратно', () => {
    const { content, toggler, code } = renderPractice()
    init()

    toggler.click()
    toggler.click()

    expect(content.classList.contains('practices__content--open')).toBe(false)
    expect(toggler.hasAttribute('data-collapsed')).toBe(true)
    expect(toggler.textContent).toBe('+ Развернуть')
    expect(code.getAttribute('tabindex')).toBe('-1')
  })
})

describe('openPracticeFromHash', () => {
  test('раскрывает карточку по якорю, и первое нажатие на кнопку её сворачивает', () => {
    const { content, toggler } = renderPractice()
    init()

    openPracticeFromHash('#na-praktike')

    expect(content.classList.contains('practices__content--open')).toBe(true)
    expect(toggler.textContent).toBe('– Свернуть')

    toggler.click()

    expect(content.classList.contains('practices__content--open')).toBe(false)
    expect(toggler.textContent).toBe('+ Развернуть')
  })

  test('не падает, если якоря нет на странице', () => {
    renderPractice()

    expect(() => openPracticeFromHash('#net-takogo')).not.toThrow()
  })
})
