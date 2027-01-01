import './drafts.css'
import { memo } from 'react'
import { when } from './letter.tsx'
import type { Mail } from './mails.ts'
import { Sign } from './signs.tsx'

/** Whether it only has to be sent. */
export const isReady = ({ who, text, files }: Mail) => !!who && !!(text.trim() || files.length)

/**
 * One draft: a small sheet of paper with what stands on it already, so one knows it again at a glance. What is
 * still missing is said, and what is finished can go out from here.
 */
export const Sketch = memo(function Sketch(props: {
  mail: Mail
  on: boolean
  picked: boolean
  asked: boolean
}) {
  const { mail } = props
  const { files } = mail
  const ready = isReady(mail)
  return (
    <div
      id={`mail-${mail.id}`}
      role="option"
      aria-selected={props.picked}
      className="mail sketch"
      data-id={mail.id}
      data-on={props.on || undefined}
      data-asked={props.asked || undefined}
    >
      <header>
        <span className="mail-mark" data-do="pick">
          <Sign name={mail.answers ? 'reply' : 'drafts'} size={16} />
          <span className="mail-box" />
        </span>
        <span>{mail.who ? <>To {mail.who}</> : <i>Nobody to send it to yet</i>}</span>
        <time>{when(mail.at).replace('Today, ', '')}</time>
      </header>
      <h3 data-none={!mail.subject || undefined}>{mail.subject || 'No subject'}</h3>
      <p>{mail.text || <i>Nothing written yet</i>}</p>
      <footer>
        {files.length > 0 && (
          <span>
            <Sign name="files" size={14} />
            {files.length === 1 ? files[0] : `${files.length} files`}
          </span>
        )}
        <span className="grow" />
        <button
          type="button"
          className="tab only-icon"
          data-do="trash"
          data-tip="Trash"
          aria-label="Trash"
        >
          <Sign name="trash" size={16} />
        </button>
        <button
          type="button"
          className="pill"
          data-do={ready ? 'send' : 'open'}
          data-main={ready || undefined}
        >
          {ready && <Sign name="new" size={14} />}
          {ready ? 'Send' : 'Go on'}
        </button>
      </footer>
    </div>
  )
})
