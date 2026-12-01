const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not(.practices__toggler)',
  'input',
  'select',
  'textarea',
  'summary',
  'iframe',
  '[tabindex]',
].join(', ')

const SAVED_TABINDEX_ATTRIBUTE = 'data-practices-tabindex'

function getFocusableElements(container) {
  const elements = [...container.querySelectorAll(FOCUSABLE_SELECTOR)]
  for (const iframe of container.querySelectorAll('iframe')) {
    // contentDocument недоступен для iframe с другого домена
    const iframeDocument = iframe.contentDocument
    if (iframeDocument) {
      elements.push(...iframeDocument.querySelectorAll(FOCUSABLE_SELECTOR))
    }
  }
  return elements
}

function disableFocus(element) {
  if (element.hasAttribute(SAVED_TABINDEX_ATTRIBUTE)) {
    return
  }
  element.setAttribute(SAVED_TABINDEX_ATTRIBUTE, element.getAttribute('tabindex') ?? '')
  element.setAttribute('tabindex', '-1')
}

function restoreFocus(element) {
  if (!element.hasAttribute(SAVED_TABINDEX_ATTRIBUTE)) {
    return
  }
  const savedTabIndex = element.getAttribute(SAVED_TABINDEX_ATTRIBUTE)
  if (savedTabIndex === '') {
    element.removeAttribute('tabindex')
  } else {
    element.setAttribute('tabindex', savedTabIndex)
  }
  element.removeAttribute(SAVED_TABINDEX_ATTRIBUTE)
}

export function setFocusable(container, isFocusable) {
  const action = isFocusable ? restoreFocus : disableFocus
  getFocusableElements(container).forEach(action)
}

export function setPracticeOpen(toggler, isOpen) {
  const summaryContainer = toggler.parentNode
  const contentContainer = summaryContainer.parentNode
  toggler.toggleAttribute('data-collapsed', !isOpen)
  toggler.innerHTML = isOpen ? '– Свернуть' : '+ Развернуть'
  contentContainer.classList.toggle('practices__content--open', isOpen)
  setFocusable(summaryContainer, isOpen)
  return contentContainer
}

export function togglePractice(event) {
  const toggler = event.currentTarget
  const isOpen = toggler.hasAttribute('data-collapsed')
  const contentContainer = setPracticeOpen(toggler, isOpen)
  if (isOpen) {
    contentContainer.focus({ preventScroll: true })
  } else {
    window.scrollTo(0, contentContainer.offsetTop - 150)
  }
}

export function openPracticeFromHash(hash) {
  const anchor = decodeURIComponent(hash.slice(1))
  const header = anchor ? document.getElementById(anchor) : null
  const summary = header?.closest('.practices__summary')
  const toggler = summary?.querySelector('.practices__toggler')
  if (toggler) {
    const contentContainer = setPracticeOpen(toggler, true)
    window.scrollTo(0, contentContainer.offsetTop + header.offsetTop - 150)
  }
}

export function init() {
  for (const toggler of document.getElementsByClassName('practices__toggler')) {
    toggler.addEventListener('click', togglePractice)
    setFocusable(toggler.parentNode, false)
  }
  openPracticeFromHash(window.location.hash)
}

window.addEventListener('load', init)
