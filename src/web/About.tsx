import { useState, type ReactNode } from 'react'
import type { Update } from '../shared/update.ts'
import { bridge } from './engine.ts'
import { Icon } from './icons.tsx'
import icon from './icon.png'
import { Head, Line } from './Panel.tsx'
import { useApp } from './store.ts'
import { Popover } from './ui.tsx'

const act = (label: string, run: () => void) => (
  <button type="button" className="soft-button" onClick={run}>
    {label}
  </button>
)

const STATES: Record<Update['state'], (update: Update) => [string, string, ReactNode?]> = {
  idle: () => ['Updates', 'Checked automatically', act('Check now', bridge.checkUpdate)],
  checking: () => ['Updates', 'Looking for a new version'],
  latest: () => ['Updates', 'You have the newest version', act('Check again', bridge.checkUpdate)],
  loading: ({ next, percent }) => [`Version ${next}`, `Downloading, ${percent}%`],
  ready: ({ next }) => [
    `Version ${next}`,
    'Ready to install',
    <button key="go" type="button" className="primary" onClick={bridge.installUpdate}>
      Restart
    </button>,
  ],
  manual: ({ next }) => [
    `Version ${next}`,
    'Ready to download',
    <button key="go" type="button" className="primary" onClick={bridge.installUpdate}>
      Download
    </button>,
  ],
  failed: () => [
    'Updates',
    'Couldn’t check. Are you online?',
    act('Try again', bridge.checkUpdate),
  ],
  off: () => ['Updates', 'Only in the installed app'],
}

export function AboutPane() {
  const update = useApp((s) => s.update)
  const [label, note, button] = STATES[update.state](update)
  return (
    <>
      <Head title="About" back="main" />
      <div className="panel-part about">
        <img src={icon} alt="" width={44} height={44} />
        <span>
          <strong>
            Keni Mail <i className="beta">Beta</i>
          </strong>
          <small>Version {update.current}</small>
        </span>
      </div>
      <div className="panel-part">
        <Line label={label} {...(button ? { note } : {})}>
          {button ?? <small>{note}</small>}
        </Line>
        <Line label="Built by">
          <button
            type="button"
            className="text-button strong"
            onClick={() => bridge.openExternal('https://luneri.dev')}
          >
            Luneri.dev
          </button>
        </Line>
      </div>
      <div className="panel-part padded">
        <p className="help">This is a beta, so some things may still break.</p>
      </div>
    </>
  )
}

export function UpdateTag() {
  const update = useApp((s) => s.update)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  if (update.state !== 'ready' && update.state !== 'manual') return null
  const byHand = update.state === 'manual'
  const close = () => setAnchor(null)
  return (
    <>
      <button
        type="button"
        className="update-tag"
        aria-expanded={!!anchor}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <Icon name="refresh" size={16} />
        <span>Update</span>
      </button>
      {anchor && (
        <Popover
          anchor={anchor}
          align="end"
          onClose={close}
          tray={
            <div className="update-foot">
              <button type="button" className="text-button" onClick={close}>
                Later
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  close()
                  bridge.installUpdate()
                }}
              >
                {byHand ? 'Download' : 'Restart now'}
              </button>
            </div>
          }
        >
          <div className="update-card">
            <strong>Keni Mail {update.next}</strong>
            {update.notes ? (
              <ul>
                {update.notes.split('\n').map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p>{byHand ? 'A new version is out.' : 'A new version is ready to install.'}</p>
            )}
          </div>
        </Popover>
      )}
    </>
  )
}
