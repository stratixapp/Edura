import {ReactNode} from 'react'
export function Section<T>({title, state, render, empty}: {title: string; state: {data: T[] | null; error: boolean; reload: () => void}; render: (d: T[]) => ReactNode; empty?: string}) {
  return <section aria-label={title}><h2 className="h2">{title}</h2>
    {state.error ? <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" style={{marginTop: 8}} onClick={state.reload}>Try again</button></div>
      : !state.data ? <div className="sk" style={{height: 80}}/> : state.data.length === 0 ? <p className="mut">{empty ?? 'Nothing here yet.'}</p> : render(state.data)}</section>
}
