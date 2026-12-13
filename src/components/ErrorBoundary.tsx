import {Component, ReactNode} from 'react'
export class ErrorBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false}
  static getDerivedStateFromError() { return {failed: true} }
  componentDidCatch(e: unknown) { console.error('EDURA UI error', e) }
  render() {
    if (!this.state.failed) return this.props.children
    return <main className="page"><b className="logo">EDURA</b><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p><button className="btn" onClick={() => location.assign('/')}>Try again</button></main>
  }
}
