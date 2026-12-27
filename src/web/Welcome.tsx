import { useEffect, useState } from 'react'
import { AddAccount, KINDS } from './AddAccount.tsx'
import { warm } from './Avatar.tsx'
import { count } from './format.ts'
import icon from './icon.png'
import { Slides } from './motion.tsx'
import { Line } from './Panel.tsx'
import { goAccount, saveSettings, set, useApp } from './store.ts'
import { Choice } from './ui.tsx'

function useEnter(run: () => void) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || (event.target as Element).closest('button, input')) return
      event.preventDefault()
      run()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
}

const finish = (id: number) => {
  set({ welcome: false })
  void goAccount(id)
}

function Hello({ onNext }: { onNext(): void }) {
  const there = useApp((s) => s.accounts[0]?.id)
  useEffect(() => {
    if (there) finish(there)
    else warm(KINDS.map((one) => one.site))
  }, [there])
  useEnter(onNext)
  return (
    <section className="hello">
      <img src={icon} alt="" width={104} height={104} draggable={false} />
      <h1>Welcome to Mono Mail</h1>
      <p>Add your mail account and you’re ready. It takes about a minute.</p>
      <button type="button" className="primary" onClick={onNext}>
        Get started
      </button>
    </section>
  )
}

function Ready({ id }: { id: number }) {
  const settings = useApp((s) => s.settings)
  const mails = useApp((s) => s.counts.inbox)
  const state = useApp((s) => s.accounts.find((one) => one.id === id)?.state)
  const open = () => finish(id)
  useEnter(open)
  if (!settings) return null
  const found = mails ? `${count(mails)} in your inbox` : ''
  return (
    <section className="page">
      <div className="column form">
        <h1>Make it yours</h1>
        <p className="intro">You can change all of this later in Settings.</p>
        <div className="tray">
          <div className="paper looks">
            <Line label="Appearance">
              <Choice
                label="Appearance"
                value={settings.theme}
                options={[
                  ['system', 'System'],
                  ['light', 'Light'],
                  ['dark', 'Dark'],
                ]}
                onChange={(theme) => void saveSettings({ theme })}
              />
            </Line>
            <Line label="Mailboxes">
              <Choice
                label="Mailboxes"
                value={settings.layout}
                options={[
                  ['top', 'On top'],
                  ['side', 'On the left'],
                ]}
                onChange={(layout) => void saveSettings({ layout })}
              />
            </Line>
            <Line label="Notifications">
              <Choice
                label="Notifications"
                value={settings.notify}
                options={[
                  ['important', 'Important'],
                  ['all', 'All'],
                  ['none', 'Off'],
                ]}
                onChange={(notify) => void saveSettings({ notify })}
              />
            </Line>
          </div>
          <div className="tray-foot form-foot">
            {state === 'ready' ? (
              <span>{found}</span>
            ) : (
              <span className="sheen">{found || 'Getting your mail'}</span>
            )}
            <button type="button" className="primary" onClick={open}>
              Open my inbox
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

export function Welcome() {
  const [step, setStep] = useState(0)
  const [id, setId] = useState(0)
  return (
    <main className="welcome">
      <Slides page={String(step)} depth={step} fixed>
        {step === 0 ? (
          <Hello onNext={() => setStep(1)} />
        ) : step === 1 ? (
          <AddAccount
            onBack={() => setStep(0)}
            onAdded={(added) => {
              setId(added)
              setStep(2)
            }}
          />
        ) : (
          <Ready id={id} />
        )}
      </Slides>
      <div className="steps" role="img" aria-label={`Step ${step + 1} of 3`}>
        {[0, 1, 2].map((one) => (
          <i key={one} data-on={one === step || undefined} />
        ))}
      </div>
    </main>
  )
}
