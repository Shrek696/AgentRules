// Build accessible controls and render a small, text-only subset of Markdown.
import { maskSecrets } from './privacy.js'

export function el(tag, text, cls) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (cls) node.className = cls
  return node
}

export function group(cls, ...children) {
  const div = el('div', null, cls)
  div.append(...children)
  return div
}

export function icon(name, sheet = 'icons') {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const use = document.createElementNS(ns, 'use')
  use.setAttribute('href', './assets/' + sheet + '.svg#' + name)
  svg.setAttribute('aria-hidden', 'true')
  svg.append(use)
  return svg
}

export function button(text, handler, cls, symbol) {
  const node = el('button', text, cls)
  node.type = 'button'
  node.onclick = handler
  if (symbol === 'arrow') node.append(icon(symbol))
  else if (symbol) node.prepend(icon(symbol))
  return node
}

export function link(text, href) {
  const node = el('a', text)
  node.href = href
  return node
}

let timer
export function notify(message) {
  const status = document.querySelector('#status')
  status.textContent = message
  clearTimeout(timer)
  timer = setTimeout(() => { status.textContent = '' }, 5500)
}

export function confirmChange(title, explanation, accept) {
  const dialog = document.querySelector('dialog')
  dialog.querySelector('h2').textContent = title
  dialog.querySelector('p').textContent = explanation
  dialog.querySelector('[value=accept]').textContent = accept
  for (const b of dialog.querySelectorAll('button')) b.onclick = () => dialog.close(b.value)
  dialog.returnValue = ''
  dialog.showModal()
  return new Promise(resolve => {
    dialog.onclose = () => resolve(dialog.returnValue === 'accept')
  })
}

export function guardInput(input, onChange) {
  input.autocomplete = 'off'
  input.spellcheck = false
  input.oninput = () => {
    const safe = maskSecrets(input.value)
    if (safe !== input.value) {
      input.value = safe
      notify('Possible secret masked. Remove it before using this text.')
    }
    onChange(safe)
  }
}

export function preview(target, source, known, onRule) {
  target.replaceChildren()
  for (const line of source.split('\n')) {
    if (!line) continue
    const heading = line.match(/^(#{1,3}) /)
    const row = known.has(line)
      ? button('', () => onRule(known.get(line)), 'previewRule')
      : el(heading ? (heading[1].length === 1 ? 'h2' : 'h3') : 'p')
    if (known.has(line)) row.title = 'Why is this rule included?'
    const body = line.slice(heading?.[0].length || 0).replace(/^- /, '• ')
    body.split('`').forEach((part, i) => row.append(i % 2 ? el('code', part) : part))
    target.append(row)
  }
}

export function download(name, data, type) {
  const a = link(name, URL.createObjectURL(new Blob([data], {type})))
  a.download = name.split('/').pop()
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
