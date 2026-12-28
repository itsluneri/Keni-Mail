import { useState } from 'react'
import { blankRule, doesSomething, hasCondition, wordsOf, type Rule } from '../shared/rules.ts'
import type { Address, Category } from '../shared/types.ts'
import { Field } from './AddAccount.tsx'
import { engine } from './engine.ts'
import { TITLES } from './format.ts'
import { titleOf } from './groups.ts'
import { Icon } from './icons.tsx'
import { Grow, Shift } from './motion.tsx'
import { done, Head, Line, open } from './Panel.tsx'
import { CATEGORIES, fail, get, openPanel, toast, useApp } from './store.ts'
import { IconButton, Pick, Switch, type Choose } from './ui.tsx'

let start: Partial<Rule> = {}

/** Opens a new rule that already knows who it’s about. */
export function ruleFor(who: Address, accountId: number) {
  start = { from: who.address, accountId: get().accounts.length > 1 ? accountId : 0 }
  openPanel('rule')
}

const list = (words: string[]) =>
  words.length > 2 ? `${words[0]} or ${words.length - 1} others` : words.join(' or ')

export function about(rule: Rule) {
  const parts = [
    rule.from.trim() && `from ${list(wordsOf(rule.from))}`,
    rule.to.trim() && `to ${list(wordsOf(rule.to))}`,
    rule.subject.trim() && `with “${list(wordsOf(rule.subject))}”`,
    rule.files && 'with a file',
  ].filter(Boolean)
  return `Mail ${parts.join(', ')}`
}

function does(rule: Rule) {
  const { accounts, labels } = get()
  const folder = accounts
    .flatMap((one) => one.folders)
    .find((one) => rule.move === `folder:${one.id}`)
  const label = labels.find((one) => one.id === rule.label)
  const gone = (rule.move.startsWith('folder:') && !folder) || (!!rule.label && !label)
  const parts = [
    folder && `to ${folder.name}`,
    rule.move === 'archive' && 'to Archive',
    rule.move === 'trash' && 'to Trash',
    rule.category && `in ${titleOf(rule.category)}`,
    label && `labeled ${label.name}`,
    rule.star && 'starred',
    rule.read && 'marked as read',
    rule.quiet && 'no notification',
    gone && 'something here is gone',
  ].filter(Boolean)
  const text = parts.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function RulesPane() {
  const rules = useApp((s) => s.rules)
  const accounts = useApp((s) => s.accounts)
  const blocked = accounts.flatMap((one) =>
    one.blocked.map((who) => ({ ...who, accountId: one.id, email: one.email })),
  )
  const keys = [...rules.map((one) => one.id), ...blocked.map((one) => one.address)].join()
  return (
    <>
      <Head title="Rules and blocked" back="main">
        <button
          type="button"
          className="text-button end"
          onClick={() => {
            start = {}
            open('rule')
          }}
        >
          <Icon name="plus" size={14} />
          New rule
        </button>
      </Head>
      <Shift className="box-lists" now={keys}>
        {rules.length ? (
          <div className="panel-part box-list">
            {rules.map((rule) => (
              <div key={rule.id} className="setting box-row label-row rule-row">
                <button
                  type="button"
                  className="label-open"
                  onClick={() => open(`rule:${rule.id}`)}
                >
                  <span data-off={!rule.on || undefined}>
                    {about(rule)}
                    <em>{does(rule)}</em>
                  </span>
                </button>
                <span>
                  <IconButton
                    icon="pencil"
                    label="Edit"
                    aria-label={`Edit: ${about(rule)}`}
                    onClick={() => open(`rule:${rule.id}`)}
                  />
                  <Switch
                    label={about(rule)}
                    on={rule.on}
                    onChange={(on) => void engine.saveRule({ ...rule, on }).catch(fail)}
                  />
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="panel-part padded">
            <p className="help">
              Rules sort new mail for you. Every invoice into one folder, for example.
            </p>
          </div>
        )}
        {blocked.length > 0 ? (
          <div className="panel-part box-list">
            <p className="menu-title">Blocked senders, their mail goes to Spam</p>
            {blocked.map((who) => (
              <div key={`${who.accountId} ${who.address}`} className="setting box-row">
                <span data-tip={accounts.length > 1 ? `In ${who.email}` : undefined}>
                  {who.address}
                </span>
                <button
                  type="button"
                  className="text-button"
                  aria-label={`Unblock ${who.address}`}
                  onClick={() =>
                    void Promise.resolve(engine.block(who.accountId, who.address, false)).catch(
                      fail,
                    )
                  }
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="panel-part padded">
            <p className="help">
              Blocked senders show up here. To block someone, click their name in a mail.
            </p>
          </div>
        )}
      </Shift>
    </>
  )
}

export function RulePane({ rule: kept }: { rule: Rule | undefined }) {
  const accounts = useApp((s) => s.accounts)
  const labels = useApp((s) => s.labels)
  const [rule, setRule] = useState(() => kept ?? blankRule(start))
  const [now, setNow] = useState(!kept)
  const [busy, setBusy] = useState(false)
  const change = (patch: Partial<Rule>) => setRule((old) => ({ ...old, ...patch }))
  const ready = hasCondition(rule) && doesSomething(rule)

  const inside = accounts.filter((one) => !rule.accountId || one.id === rule.accountId)
  const many = inside.length > 1
  const moves: Choose<Rule['move']>[] = [
    { value: '', label: 'Leave it there' },
    { value: 'archive', label: 'Archive', icon: 'archive' },
    { value: 'trash', label: 'Trash', icon: 'trash' },
    ...inside.flatMap((account) =>
      account.folders
        .filter((one) => !one.role)
        .map((folder) => ({
          value: `folder:${folder.id}` as const,
          label: folder.name,
          icon: 'folder' as const,
          color: folder.color,
          ...(many ? { hint: account.email } : {}),
        })),
    ),
  ]
  const categories: Choose<Category | ''>[] = [
    { value: '', label: 'As usual' },
    ...CATEGORIES.map((one) => ({ value: one, label: TITLES[one] })),
    ...inside.flatMap((account) =>
      account.groups.map((group) => ({
        value: `own:${group.id}` as const,
        label: group.name,
        ...(many ? { hint: account.email } : {}),
      })),
    ),
  ]
  const ownerOf = (value: string) =>
    accounts.find(
      (one) =>
        one.folders.some((folder) => `folder:${folder.id}` === value) ||
        one.groups.some((group) => `own:${group.id}` === value),
    )?.id
  /** Folders and own categories belong to one account, so the rule does then too. */
  const bind = (value: string) => {
    const owner = ownerOf(value)
    return owner && accounts.length > 1 ? { accountId: owner } : {}
  }
  const swap = (accountId: number) => {
    const fits = (value: string) => !ownerOf(value) || ownerOf(value) === accountId
    change({
      accountId,
      ...(fits(rule.move) ? {} : { move: '' as const }),
      ...(fits(rule.category) ? {} : { category: '' as const }),
    })
  }

  const save = async () => {
    if (!ready || busy) return
    setBusy(true)
    try {
      const id = await engine.saveRule({ ...rule, on: true })
      const did = now ? await engine.runRule(id) : 0
      if (!did) toast('Saved', undefined, 2500)
      done('rules')
    } catch (error) {
      fail(error)
      setBusy(false)
    }
  }
  return (
    <>
      <Head title={kept ? 'Rule' : 'New rule'} back="rules" />
      <form
        className="panel-part padded"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <Field label="From">
          <input
            autoFocus={!kept && !rule.from}
            spellCheck={false}
            value={rule.from}
            placeholder="ida@example.com, @shop.com"
            onChange={(event) => change({ from: event.target.value })}
          />
        </Field>
        <Field label="To">
          <input
            spellCheck={false}
            value={rule.to}
            placeholder="Anyone"
            onChange={(event) => change({ to: event.target.value })}
          />
        </Field>
        <Field label="Subject has">
          <input
            autoFocus={!kept && !!rule.from}
            value={rule.subject}
            placeholder="invoice, receipt"
            onChange={(event) => change({ subject: event.target.value })}
          />
        </Field>
        <p className="help">Everything you fill in has to fit. A comma means “or”.</p>
      </form>
      <div className="panel-part">
        <Line label="Only with a file">
          <Switch
            label="Only with a file"
            on={rule.files}
            onChange={(files) => change({ files })}
          />
        </Line>
        {accounts.length > 1 && (
          <Line label="Account">
            <Pick
              label="Account"
              value={rule.accountId}
              options={[
                { value: 0, label: 'All accounts' },
                ...accounts.map((one) => ({ value: one.id, label: one.email })),
              ]}
              onChange={swap}
            />
          </Line>
        )}
      </div>
      <div className="panel-part">
        <Line label="Move to">
          <Pick
            label="Move to"
            value={rule.move}
            options={moves}
            onChange={(move) => change({ move, ...bind(move) })}
          />
        </Line>
        <Line label="Category">
          <Pick
            label="Category"
            value={rule.category}
            options={categories}
            onChange={(category) => change({ category, ...bind(category) })}
          />
        </Line>
        <Line label="Label">
          <Pick
            label="Label"
            value={rule.label}
            options={[
              { value: 0, label: 'As usual' },
              ...labels
                .filter((one) => one.on)
                .map((one) => ({
                  value: one.id,
                  label: one.name,
                  icon: 'tag' as const,
                  color: one.color,
                })),
            ]}
            onChange={(label) => change({ label })}
          />
        </Line>
        <Line label="Star it">
          <Switch label="Star it" on={rule.star} onChange={(star) => change({ star })} />
        </Line>
        <Line label="Mark as read">
          <Switch label="Mark as read" on={rule.read} onChange={(read) => change({ read })} />
        </Line>
        <Line label="No notification">
          <Switch label="No notification" on={rule.quiet} onChange={(quiet) => change({ quiet })} />
        </Line>
      </div>
      <div className="panel-part">
        <Line label="Also sort the inbox now">
          <Switch label="Also sort the inbox now" on={now} onChange={setNow} />
        </Line>
      </div>
      <Grow>
        <div className="panel-foot">
          {kept && (
            <button
              type="button"
              className="text-button danger"
              onClick={() => {
                done('rules')
                void Promise.resolve(engine.removeRule(kept.id)).catch(fail)
              }}
            >
              Delete rule
            </button>
          )}
          <button
            type="button"
            className="primary end"
            disabled={!ready || busy}
            onClick={() => void save()}
          >
            {kept ? 'Save' : 'Create'}
          </button>
        </div>
      </Grow>
    </>
  )
}
