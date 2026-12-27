import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dress } from '../src/engine/send.ts'
import {
  closing,
  inline,
  lineStart,
  looksMarkdown,
  markdownToHtml,
} from '../src/shared/markdown.ts'

test('marks inside a line become styles', () => {
  const same: [string, string][] = [
    ['a **b** c', 'a <b>b</b> c'],
    ['*a* _b_ __c__ ~~d~~', '<i>a</i> <i>b</i> <b>c</b> <s>d</s>'],
    ['***a***', '<b><i>a</i></b>'],
    ['**a *b***', '<b>a <i>b</i></b>'],
    ['*a **b***', '<i>a <b>b</b></i>'],
    ['*a **b** c*', '<i>a <b>b</b> c</i>'],
    ['use `a < b *c*` now', 'use <code>a &lt; b *c*</code> now'],
    [
      '[Mono Mail](https://monomail.test/a?b=1&c=2)',
      '<a href="https://monomail.test/a?b=1&amp;c=2">Mono Mail</a>',
    ],
    ['[**bold** link](own.test)', '<a href="https://own.test"><b>bold</b> link</a>'],
    [
      'see https://own.test/a_b_c, ok',
      'see <a href="https://own.test/a_b_c">https://own.test/a_b_c</a>, ok',
    ],
    ['\\*not\\*', '*not*'],
  ]
  for (const [from, to] of same) assert.equal(inline(from), to, from)
})

test('ordinary text keeps its signs', () => {
  for (const text of [
    '5 * 3 * 2',
    '2*3*4',
    'snake_case_name and other_name_here',
    'a ** b',
    '**never closed',
    'half `open',
    '~5 to ~7',
    'x [y] (z)',
    '[bad](javascript:alert)',
    '**a *b',
    '********',
  ])
    assert.equal(inline(text), text)
  assert.equal(inline('<img src=x onerror=1>'), '&lt;img src=x onerror=1&gt;')
})

test('lines become headings, lists, quotes and code', () => {
  const page = `# Plan

Hello **you**
second line


- one
- two
  - deep
  1. first
- [x] done

> quoted
> more

\`\`\`ts
const a = 1 < 2
  indented
\`\`\`
---
1. a

2. b
| a | b |
| - | - |`
  assert.equal(
    markdownToHtml(page),
    '<h1>Plan</h1><div>Hello <b>you</b></div><div>second line</div><div><br></div>' +
      '<ul><li>one</li><li>two<ul><li>deep</li></ul><ol><li>first</li></ol></li><li>☑ done</li></ul>' +
      '<div><br></div><blockquote><div>quoted</div><div>more</div></blockquote><div><br></div>' +
      '<pre>const a = 1 &lt; 2\n  indented</pre><hr><ol><li>a</li><li>b</li></ol>' +
      '<pre>| a | b |\n| - | - |</pre>',
  )
  assert.equal(markdownToHtml('```\nnever closed'), '<pre>never closed</pre>')
})

test('only text that is Markdown counts as Markdown', () => {
  for (const text of [
    '# Title\ntext',
    '- a\n- b',
    '1. a\n2. b',
    'so **this**',
    '> hi',
    'run `pnpm i`',
  ])
    assert.equal(looksMarkdown(text), true, text)
  for (const text of [
    'Hello,\nhow are you?',
    'Leon\n-- \nMono Mail',
    '1. January is fine',
    'Costs 5 * 3 * 2',
    '#hashtag',
    'a - b\nc - d',
    'https://own.test/#top',
  ])
    assert.equal(looksMarkdown(text), false, text)
})

test('typing the last sign finishes a style', () => {
  const at = (text: string) => {
    const it = closing(text)
    return it && [it.tag, text.slice(it.from + it.size, text.length - it.end)]
  }
  assert.deepEqual(at('so **bold**'), ['b', 'bold'])
  assert.deepEqual(at('so *thin*'), ['i', 'thin'])
  assert.deepEqual(at('_thin_'), ['i', 'thin'])
  assert.deepEqual(at('~~gone~~'), ['s', 'gone'])
  assert.deepEqual(at('run `pnpm dev`'), ['code', 'pnpm dev'])
  assert.deepEqual(at('see [here](own.test)'), ['a', 'here'])
  assert.equal(closing('see [here](own.test)')?.href, 'https://own.test')
  for (const text of [
    '**bold*',
    '5 * 3 *',
    'snake_case_',
    '*_*',
    '~5 to ~',
    '``',
    '(see)',
    '[a](b c)',
    '* a*',
    '****',
  ])
    assert.equal(closing(text), null, text)
  assert.equal(lineStart('##'), 'h2')
  assert.equal(lineStart('-'), 'ul')
  assert.equal(lineStart('1.'), 'ol')
  assert.equal(lineStart('24.'), '')
})

test('long hostile text is converted in time', () => {
  const size = 1_000_000
  for (const piece of [
    '*',
    '**a ',
    '_a',
    '`',
    '[',
    '[a](',
    '~~',
    '> ',
    '- ',
    '-',
    ' ',
    '\t',
    '|',
    '\\',
    'http://',
    '#',
    '1. a\n',
    '* *a',
    '\n',
    '.',
  ]) {
    const text = piece.repeat(Math.ceil(size / piece.length))
    for (const [name, work] of Object.entries({ looksMarkdown, markdownToHtml, closing, inline })) {
      const from = process.cpuUsage()
      work(text)
      work(`${text}x`)
      const took = process.cpuUsage(from).user / 1000
      assert.ok(took < 3000, `${name} took ${Math.round(took)} ms on ${JSON.stringify(piece)}`)
    }
  }
})

test('sent mail carries its own styles', () => {
  const html = dress('<h1>A</h1><pre>a\n  b</pre>c\nd<ul><li>x</li></ul><hr>')
  assert.match(html, /^<h1 style="[^"]+">A<\/h1><pre style="[^"]+">a<br> {2}b<\/pre>c\nd<ul style=/)
  assert.doesNotMatch(html, /background|[^-]width:/)
})
