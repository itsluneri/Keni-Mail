import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { BEFORE, bringAlong } from '../src/main/move.ts'

const NOW = 'Keni Mail'

function apps(run: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'keni-mail-move-'))
  try {
    run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function fill(dir: string, name: string, text: string) {
  mkdirSync(join(dir, name, 'mail'), { recursive: true })
  writeFileSync(join(dir, name, 'mail', 'mail.db'), text)
  writeFileSync(join(dir, name, 'Local State'), `key of ${text}`)
}

const read = (dir: string, name: string, file: string) =>
  readFileSync(join(dir, name, file), 'utf8')

test('mail and the key to its passwords come along to the new name', () =>
  apps((dir) => {
    fill(dir, BEFORE, 'old mail')
    assert.equal(bringAlong(dir, NOW), join(dir, NOW))
    assert.equal(read(dir, NOW, 'mail/mail.db'), 'old mail')
    assert.equal(read(dir, NOW, 'Local State'), 'key of old mail')
    assert.equal(existsSync(join(dir, BEFORE)), false)
    assert.equal(bringAlong(dir, NOW), join(dir, NOW))
    assert.equal(read(dir, NOW, 'mail/mail.db'), 'old mail')
  }))

test('an empty new folder is no reason to leave the mail behind', () =>
  apps((dir) => {
    fill(dir, BEFORE, 'old mail')
    mkdirSync(join(dir, NOW))
    assert.equal(bringAlong(dir, NOW), join(dir, NOW))
    assert.equal(read(dir, NOW, 'mail/mail.db'), 'old mail')
  }))

test('mail under the new name is never replaced', () =>
  apps((dir) => {
    fill(dir, BEFORE, 'old mail')
    fill(dir, NOW, 'new mail')
    assert.equal(bringAlong(dir, NOW), join(dir, NOW))
    assert.equal(read(dir, NOW, 'mail/mail.db'), 'new mail')
    assert.equal(read(dir, BEFORE, 'mail/mail.db'), 'old mail')
  }))

test('when the folder can’t move, the app stays with the old one', () =>
  apps((dir) => {
    fill(dir, BEFORE, 'old mail')
    mkdirSync(join(dir, NOW))
    writeFileSync(join(dir, NOW, 'something'), 'in the way')
    assert.equal(bringAlong(dir, NOW), join(dir, BEFORE))
    assert.equal(read(dir, BEFORE, 'mail/mail.db'), 'old mail')
    assert.equal(read(dir, NOW, 'something'), 'in the way')
  }))

test('somebody new starts with a folder of the new name', () =>
  apps((dir) => {
    assert.equal(bringAlong(dir, NOW), join(dir, NOW))
    assert.equal(existsSync(join(dir, BEFORE)), false)
  }))
