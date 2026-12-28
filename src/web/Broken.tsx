import { Component, type ReactNode } from 'react'
import { bridge } from './engine.ts'
import { Icon } from './icons.tsx'
import { WindowButtons } from './WindowButtons.tsx'

/** Shown when a part of the page breaks, so you never sit in front of an empty window. */
export class Broken extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  override render() {
    if (!this.state.broken) return this.props.children
    return (
      <>
        <div className="empty broken" role="alert">
          <Icon name="alert-circle" size={24} />
          <strong>This page broke</strong>
          <p>Your mail and drafts are safe.</p>
          <button type="button" className="soft-button" onClick={() => bridge.windowDo('reload')}>
            Open it again
          </button>
        </div>
        <WindowButtons />
      </>
    )
  }
}
