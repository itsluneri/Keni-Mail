import { useEffect, type RefObject } from 'react'
import { escapeHtml } from '../shared/escape.ts'
import {
  closing,
  lineStart,
  looksMarkdown,
  markdownToHtml,
  type Inline,
} from '../shared/markdown.ts'
import { cleanSimple } from './html.ts'

const BLOCKS = 'div, p, li, h1, h2, h3, h4, blockquote, pre, td'
const TITLES = 'h1, h2, h3, h4'
const RICH = /<(b|strong|em|i|a|ul|ol|table|blockquote|h[1-6])\b/i
const KEEP = '.lm-signature'
const STYLES: Record<string, string> = { b: 'bold', i: 'italic', s: 'strikeThrough' }
const OUT = '\u200b'

type Part = { node: Text; from: number }
type Change = { editor: HTMLElement; html: string; steps: number; plain?: string }

let last: Change | null = null
let busy = false

const run = (command: string, value?: string) => document.execCommand(command, false, value)
const caret = () => {
  const selection = getSelection()
  return selection?.isCollapsed ? selection : null
}
export const near = (name: string) => {
  const node = getSelection()?.anchorNode
  return (node instanceof Element ? node : node?.parentElement)?.closest(name) ?? null
}
const INLINE = 'a|b|i|u|s|code|span|strike|strong|em'
const GLUE = new RegExp(`([^\\s>;]|</(?:${INLINE})>)&nbsp;(?=[^\\s&<]|</?(?:${INLINE})\\b)`, 'g')

const MERGED = /<(b|i|u|s|strike) style="(font-weight: bold|font-style: italic);">([^<]*)<\/\1>/g

export const tidy = (html: string) =>
  html
    .replaceAll(`</code>${OUT}`, '</code>')
    .replace(MERGED, (_, tag: string, style: string, inner: string) => {
      const extra = style.endsWith('bold') ? 'b' : 'i'
      return `<${tag}><${extra}>${inner}</${extra}></${tag}>`
    })
    .replace(GLUE, '$1 ')

function plainStyles(editor: HTMLElement) {
  for (const one of editor.querySelectorAll<HTMLElement>('[style]')) {
    if (one.closest(KEEP)) continue
    const { fontWeight, fontStyle } = one.style
    one.removeAttribute('style')
    if (fontWeight === 'bold') one.style.fontWeight = 'bold'
    if (fontStyle === 'italic') one.style.fontStyle = 'italic'
  }
}

function change(editor: HTMLElement, make: () => number, plain?: string) {
  busy = true
  const steps = make()
  busy = false
  plainStyles(editor)
  last = { editor, html: editor.innerHTML, steps, ...(plain === undefined ? {} : { plain }) }
}

function revert(editor: HTMLElement) {
  if (last?.editor !== editor || last.html !== editor.innerHTML || !caret()) return false
  const { steps, plain } = last
  last = null
  busy = true
  for (let n = 0; n < steps; n++) run('undo')
  if (plain !== undefined) insertPlain(plain)
  busy = false
  return true
}

export function insertPlain(text: string) {
  const html = text
    .split('\n')
    .map((line) => `<div>${escapeHtml(line) || '<br>'}</div>`)
    .join('')
  if (text.includes('\n')) run('insertHTML', html)
  else run('insertText', text)
}

function lineBefore(editor: HTMLElement) {
  const at = caret()
  const node = at?.anchorNode
  if (!at || !(node instanceof Text) || !editor.contains(node)) return null
  const parts: Part[] = []
  let text = node.data.slice(0, at.anchorOffset)
  const nodes: Text[] = [node]
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  walker.currentNode = node
  for (let one = walker.previousNode(); one && text.length < 2000; one = walker.previousNode()) {
    if (one instanceof Text) {
      nodes.unshift(one)
      text = one.data + text
    } else if ((one as Element).matches(`br, img, hr, ${BLOCKS}`)) break
  }
  let from = 0
  for (const one of nodes) {
    parts.push({ node: one, from })
    from += one.data.length
  }
  return { text: text.replaceAll('\u00a0', ' '), parts, node, offset: at.anchorOffset }
}

type Line = NonNullable<ReturnType<typeof lineBefore>>

function spot(line: Line, at: number): [Node, number] {
  const part = line.parts.findLast((one) => one.from <= at) ?? line.parts[0]
  return part ? [part.node, at - part.from] : [line.node, line.offset]
}

function pick(line: Line, from: number, to = line.text.length) {
  const range = document.createRange()
  range.setStart(...spot(line, from))
  if (to === line.text.length) range.setEnd(line.node, line.offset)
  else range.setEnd(...spot(line, to))
  choose(range)
  return range
}

function choose(range: Range) {
  const selection = getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
}

function trim(box: HTMLElement, start: number, end: number) {
  const texts = () => {
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
    const list: Text[] = []
    while (walker.nextNode()) list.push(walker.currentNode as Text)
    return list
  }
  for (const one of texts()) {
    const cut = Math.min(start, one.data.length)
    one.data = one.data.slice(cut)
    start -= cut
  }
  for (const one of texts().reverse()) {
    const cut = Math.min(end, one.data.length)
    one.data = one.data.slice(0, one.data.length - cut)
    end -= cut
  }
}

const states = () => Object.values(STYLES).map((one) => document.queryCommandState(one))

function dressUp(editor: HTMLElement, line: Line, found: Inline, command: string) {
  getSelection()?.collapse(...spot(line, found.from))
  const before = states()
  const already = document.queryCommandState(command)
  pick(line, line.text.length - found.end)
  run('delete')
  const rest = lineBefore(editor)
  if (!rest) return 1
  const range = pick(rest, found.from + found.size)
  let steps = 2
  if (!already) {
    run(command)
    steps++
  }
  const end = getSelection()?.getRangeAt(0).cloneRange() ?? range
  end.collapse(false)
  choose(end)
  const whole = lineBefore(editor)
  if (whole) {
    pick(whole, found.from, found.from + found.size)
    run('delete')
  }
  choose(end)
  states().forEach((on, index) => {
    const name = Object.values(STYLES)[index]
    if (name && on !== before[index]) run(name)
  })
  return steps
}

function finishInline(editor: HTMLElement) {
  const line = lineBefore(editor)
  const found = line && closing(line.text)
  if (!line || !found || near('code, pre')) return false
  if (found.tag === 'a' && near('a')) return false
  change(editor, () => {
    const command = STYLES[found.tag]
    if (command) return dressUp(editor, line, found, command)
    const range = pick(line, found.from)
    const box = document.createElement(found.tag)
    if (found.href) box.setAttribute('href', found.href)
    box.append(range.cloneContents())
    trim(box, found.size, found.end)
    if (found.tag === 'code') box.textContent = box.textContent ?? ''
    run('insertHTML', box.outerHTML + (found.tag === 'code' ? OUT : ''))
    return 1
  })
  return true
}

function startBlock(editor: HTMLElement) {
  const line = lineBefore(editor)
  const typed = line?.text.endsWith(' ') ? line.text.slice(0, -1) : ''
  const numbered = near('li')?.parentElement?.localName === 'ol' && /^\d{1,3}[.)]$/.test(typed)
  const kind = numbered ? 'ol' : lineStart(typed)
  if (!line || !kind || near(`pre, ${TITLES}`)) return false
  const item = near('li')
  const same = item?.parentElement?.localName === kind
  if (item && !same) return false
  change(editor, () => {
    pick(line, 0)
    run('delete')
    if (same) return 1
    if (kind === 'ul') run('insertUnorderedList')
    else if (kind === 'ol') run('insertOrderedList')
    else run('formatBlock', kind)
    return 2
  })
  return true
}

const atStart = (block: Element) => {
  const at = caret()
  if (!at?.anchorNode) return false
  const range = document.createRange()
  range.setStart(block, 0)
  range.setEnd(at.anchorNode, at.anchorOffset)
  return !range.toString()
}

function blankLines(block: Element) {
  const at = caret()
  if (!at?.anchorNode) return 0
  const range = document.createRange()
  range.setStart(at.anchorNode, at.anchorOffset)
  range.setEnd(block, block.childNodes.length)
  if (range.toString().trim()) return 0
  range.setStart(block, 0)
  range.setEnd(at.anchorNode, at.anchorOffset)
  const box = document.createElement('div')
  box.append(range.cloneContents())
  box.querySelectorAll('br').forEach((one) => one.replaceWith('\n'))
  const text = box.textContent ?? ''
  return text.trim() ? text.length - text.trimEnd().length : 0
}

function leave(box: Element, blank: number) {
  if (near(BLOCKS) !== box) run('outdent')
  else for (let n = 0; n < blank; n++) run('delete')
  if (box.localName !== 'pre') {
    if (near(BLOCKS) === box) run('insertParagraph')
    run('formatBlock', 'div')
    return
  }
  const after = document.createElement('div')
  after.append(document.createElement('br'))
  box.after(after)
  getSelection()?.collapse(after, 0)
}

function enter(editor: HTMLElement) {
  const line = lineBefore(editor)
  const code = near('pre')
  const box = code ?? near('blockquote')
  if (box && editor.contains(box) && !near('li')) {
    const own = near(BLOCKS) === box
    if (!own && near(BLOCKS)?.textContent?.trim()) return false
    const blank = blankLines(box)
    if (!own || blank >= (code ? 2 : 1)) leave(box, blank)
    else run('insertLineBreak')
    return true
  }
  if (!line || near('li')) return false
  const fence = /^```[\w+-]{0,20}$/.test(line.text)
  if (!fence && !/^([-*_])\1\1$/.test(line.text)) return false
  change(editor, () => {
    pick(line, 0)
    run('delete')
    if (fence) run('formatBlock', 'pre')
    else run('insertHorizontalRule')
    return 2
  })
  return true
}

function indent(editor: HTMLElement, back: boolean) {
  const item = near('li')
  if (!item || !editor.contains(item)) return false
  if (
    back ? !item.parentElement?.closest('ul ul, ol ol, ul ol, ol ul') : !item.previousElementSibling
  )
    return true
  run(back ? 'outdent' : 'indent')
  return true
}

function backspace(editor: HTMLElement) {
  const block = near(`${TITLES}, pre`)
  if (!block || !editor.contains(block) || !atStart(block)) return false
  run('formatBlock', 'div')
  return true
}

export function pasteText(editor: HTMLElement, text: string, html: string) {
  const plain = text.replace(/\r\n?/g, '\n')
  if ((html && RICH.test(html)) || near('pre, code') || !looksMarkdown(plain)) return false
  change(
    editor,
    () => {
      run('insertHTML', cleanSimple(markdownToHtml(plain)))
      return 1
    },
    plain,
  )
  return true
}

export function useMarks(box: RefObject<HTMLElement | null>, onChange: () => void) {
  useEffect(() => {
    const editor = box.current
    if (!editor) return
    const input = (event: Event) => {
      const { inputType, data, isComposing } = event as InputEvent
      if (busy || isComposing) return
      if (inputType !== 'insertText') plainStyles(editor)
      if (inputType !== 'insertText' || !data) return
      const did = data === ' ' || data === '\u00a0' ? startBlock(editor) : finishInline(editor)
      if (did) onChange()
    }
    const undo = (event: Event) => {
      if (busy || (event as InputEvent).inputType !== 'historyUndo') return
      if (!revert(editor)) return
      event.preventDefault()
      onChange()
    }
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
      const did =
        event.key === 'Enter' && !event.shiftKey
          ? enter(editor)
          : event.key === 'Backspace' && caret()
            ? revert(editor) || backspace(editor)
            : event.key === 'Tab'
              ? indent(editor, event.shiftKey)
              : false
      if (!did) return
      event.preventDefault()
      onChange()
    }
    editor.addEventListener('input', input)
    editor.addEventListener('beforeinput', undo)
    editor.addEventListener('keydown', key)
    return () => {
      editor.removeEventListener('input', input)
      editor.removeEventListener('beforeinput', undo)
      editor.removeEventListener('keydown', key)
    }
  }, [box])
}
