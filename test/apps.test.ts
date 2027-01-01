import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createApps } from '../src/engine/apps.ts'

const RUN = {
  command: 'powershell.exe',
  args: ['-File', 'C:\\Users\\Leni S\\ai\\keni-mail-mcp.ps1'],
}

async function computer() {
  const dir = await mkdtemp(join(tmpdir(), 'keni-apps-'))
  const bases = {
    home: join(dir, 'home'),
    roaming: join(dir, 'roaming'),
    local: join(dir, 'local'),
  }
  const put = async (path: string, text = '') => {
    await mkdir(join(path, '..'), { recursive: true })
    await writeFile(path, text)
    return path
  }
  return { bases, put, stop: () => rm(dir, { recursive: true, force: true }) }
}

test('only apps that are there can be connected', async () => {
  const it = await computer()
  try {
    const apps = createApps(it.bases, RUN)
    assert.ok((await apps.list()).every(({ state }) => state === 'missing'))
    await assert.rejects(apps.connect('cursor', true), /isn’t on this computer/)
  } finally {
    await it.stop()
  }
})

test('both places where Claude may look get it, and everything else in there stays', async () => {
  const it = await computer()
  try {
    const usual = await it.put(
      join(it.bases.roaming, 'Claude', 'claude_desktop_config.json'),
      '{"preferences":{"a":1},"mcpServers":{"other":{"command":"x","args":[]}}}',
    )
    const store = await it.put(
      join(
        it.bases.local,
        'Packages/Claude_abc/LocalCache/Roaming/Claude/claude_desktop_config.json',
      ),
    )
    const apps = createApps(it.bases, RUN)
    const state = async () => (await apps.list()).find(({ id }) => id === 'claude')!.state
    assert.equal(await state(), 'no')
    await apps.connect('claude', true)
    assert.equal(await state(), 'yes')
    for (const file of [usual, store])
      assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).mcpServers['keni-mail'], RUN)
    assert.deepEqual(JSON.parse(await readFile(usual, 'utf8')).preferences, { a: 1 })
    await apps.connect('claude', false)
    assert.equal(await state(), 'no')
    assert.deepEqual(Object.keys(JSON.parse(await readFile(usual, 'utf8')).mcpServers), ['other'])
  } finally {
    await it.stop()
  }
})

test('Codex and VS Code have their own ways of writing it down', async () => {
  const it = await computer()
  try {
    const toml = await it.put(
      join(it.bases.home, '.codex', 'config.toml'),
      'model = "x"\n\n[mcp_servers.other]\ncommand = "y"\n',
    )
    const json = await it.put(join(it.bases.roaming, 'Code', 'User', 'mcp.json'))
    const apps = createApps(it.bases, RUN)
    for (const id of ['codex', 'codex', 'vscode']) await apps.connect(id, true)
    const text = await readFile(toml, 'utf8')
    assert.equal(text.split('[mcp_servers.keni-mail]').length, 2, 'only once')
    assert.match(text, /^model = "x"/)
    assert.match(text, /\[mcp_servers\.other\]\ncommand = "y"/)
    assert.ok(text.includes('args = ["-File","C:\\\\Users\\\\Leni S\\\\ai\\\\keni-mail-mcp.ps1"]'))
    assert.deepEqual(JSON.parse(await readFile(json, 'utf8')).servers['keni-mail'], {
      type: 'stdio',
      ...RUN,
    })
    const states = Object.fromEntries((await apps.list()).map(({ id, state }) => [id, state]))
    assert.deepEqual([states.codex, states.vscode, states.cursor], ['yes', 'yes', 'missing'])
    await apps.connect('codex', false)
    assert.equal(
      await readFile(toml, 'utf8'),
      'model = "x"\n\n[mcp_servers.other]\ncommand = "y"\n',
    )
  } finally {
    await it.stop()
  }
})

test('a settings file with a mistake in it is left alone', async () => {
  const it = await computer()
  try {
    const file = await it.put(join(it.bases.home, '.cursor', 'mcp.json'), '{ "a": ')
    await assert.rejects(createApps(it.bases, RUN).connect('cursor', true), /left it alone/)
    assert.equal(await readFile(file, 'utf8'), '{ "a": ')
  } finally {
    await it.stop()
  }
})
