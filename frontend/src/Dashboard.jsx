import { useEffect, useState } from 'react'

const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10', bars: 'M5 20V11M12 20V5M19 20v-6', book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  db: 'M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0', trend: 'M3 17l6-6 4 4 8-8M15 7h6v6', check: 'M4 12l5 5L20 6',
  bank: 'M3 9l9-5 9 5zM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18', funnel: 'M3 4h18l-7 9v7l-4-2v-5z',
  cup: 'M7 4h10v5a5 5 0 01-10 0zM7 6H4a3 3 0 003 5M17 6h3a3 3 0 01-3 5M12 14v5M8 20h8', bag: 'M3 8h18v12H3zM9 8V4h6v4', news: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5',
}

export function Icon({ name }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
}

const IST = { timeZone: 'Asia/Kolkata' }
const time = v => (v ? new Date(v).toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—')
const num = (v, digits = 2) => Number(v).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const money = v => (v == null ? 'not available' : '₹' + num(v))
const signed = v => (v == null ? '—' : (v < 0 ? '−' : '+') + money(Math.abs(v)))
const tone = v => (v == null ? '' : v < 0 ? 'down' : 'up')
const pct = v => (v == null ? '—' : `${v < 0 ? '▼' : '▲'} ${Math.abs(v).toFixed(2)}%`)

export function MarketStatus() {
  const now = new Date(new Date().toLocaleString('en-US', IST))
  const minutes = now.getHours() * 60 + now.getMinutes()
  const open = now.getDay() > 0 && now.getDay() < 6 && minutes >= 555 && minutes < 930
  return <span title="Exchange holidays are not known" className={open ? 'up' : 'muted'}>● Market {open ? 'open' : 'closed'} <span className="muted">· {time(new Date())} IST</span></span>
}

function useApi(url) {
  const [state, setState] = useState({})
  useEffect(() => {
    let current = true
    const load = () => fetch(url)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(data => current && setState({ data }))
      .catch(e => current && setState(old => ({ data: old.data, error: e.message })))
    load()
    const timer = setInterval(load, 60000)
    return () => { current = false; clearInterval(timer) }
  }, [url])
  return state
}

const NAMES = { yahoo_quotes: 'Latest quotes', yahoo_news: 'News', yahoo_daily: 'Daily prices', stock_load: 'Stock list' }

function Jobs({ jobs }) {
  if (!jobs.length) return <p>No job has run yet.</p>
  return jobs.map(j => (
    <p className="line" key={j.source}>
      <span className={j.status === 'SUCCESS' ? 'up' : j.status === 'FAILED' ? 'down' : 'muted'}>
        {j.status === 'SUCCESS' ? '✓' : j.status === 'FAILED' ? '✕' : '…'} {NAMES[j.source] ?? j.source}
        {j.recordsFailed ? ` (${j.recordsFailed} failed)` : ''}
      </span>
      <small>{time(j.finishedAt)}</small>
    </p>
  ))
}

export function Health() {
  const { data, error } = useApi('/api/dashboard')
  return <section>{data ? <Jobs jobs={data.jobs} /> : <p>{error ? `Could not load: ${error}` : 'Loading…'}</p>}</section>
}

function Trend({ values, plain }) {
  const v = (values ?? '').split(',').filter(Boolean).map(Number)
  if (v.length < 2) return '—'
  const low = Math.min(...v)
  const range = Math.max(...v) - low || 1
  const points = v.map((x, i) => `${(i / (v.length - 1)) * 100},${28 - ((x - low) / range) * 26}`).join(' ')
  return <svg className={`spark ${plain ? 'plain' : v.at(-1) < v[0] ? 'down' : 'up'}`} viewBox="0 0 100 30" role="img" aria-label="One month trend"><polyline points={points} /></svg>
}

export default function Dashboard({ go }) {
  const board = useApi('/api/dashboard')
  const track = useApi('/api/track')
  const capital = useApi('/api/track/capital')
  const stocks = useApi('/api/stocks')
  if (!board.data) return <p>{board.error ? `Could not load: ${board.error}` : 'Loading…'}</p>

  const { nifty, news, jobs } = board.data
  const entries = track.data ?? []
  const closed = entries.filter(e => e.exitPrice != null)
  const open = entries.filter(e => e.exitPrice == null)
  const gross = closed.reduce((s, e) => s + (e.exitPrice - e.entryPrice) * e.quantity, 0)
  const net = closed.reduce((s, e) => s + Number(e.result), 0)
  const total = capital.data?.totalCapital
  let running = 0
  const curve = [0, ...[...closed].sort((a, b) => a.exitDate.localeCompare(b.exitDate)).map(e => (running += Number(e.result)))].join(',')
  const failure = board.error || track.error || capital.error || stocks.error

  return (
    <>
      {failure && <p className="warn">⚠ Some data could not be refreshed: {failure}</p>}
      <div className="cards stats">
        <div>
          <span><small><Icon name="trend" />Nifty 50</small><b>{nifty ? num(nifty.value) : 'not available'}</b>
            {nifty && <small><span className={tone(nifty.changePct)}>{pct(nifty.changePct)}</span> · {time(nifty.priceTime)}</small>}</span>
          {nifty?.trend && <Trend values={nifty.trend} plain />}
        </div>
        <div><span><small><Icon name="bank" />Eligible stocks</small><b>{stocks.data?.length ?? '—'}</b><small>of the Nifty 500</small></span></div>
        <div><span><small><Icon name="check" />Closed entries</small><b>{track.data ? closed.length : '—'}</b><small>Track record</small></span></div>
      </div>

      <section className="hero">
        <div>
        <h2><Icon name="cup" />Recorded performance</h2>
        {track.data ? (
          <div className="figures">
            <div><b className={tone(gross)}>{signed(gross)}</b><small>Gross P&amp;L</small></div>
            <div><b className={tone(net)}>{signed(net)}</b><small>Net P&amp;L after costs</small></div>
            <div><b className={tone(net)}>{total ? `${net < 0 ? '−' : '+'}${Math.abs((net / total) * 100).toFixed(2)}%` : '—'}</b><small>{total ? `Return on ${money(total)}` : 'Set total capital in Track record'}</small></div>
          </div>
        ) : <p>{track.error ? 'Track record could not be loaded.' : 'Loading…'}</p>}
        </div>
        {closed.length > 0 && <Trend values={curve} plain />}
      </section>

      <div className="grid">
        <section>
          <h2><Icon name="bag" />Open positions <button onClick={() => go('Track record')}>View all →</button></h2>
          {open.length ? (
            <div className="scroll"><table>
              <thead><tr><th>Symbol</th><th>Qty</th><th>Entry</th><th>Current</th><th>Unrealised P&amp;L</th></tr></thead>
              <tbody>{open.map(e => {
                const gain = e.currentPrice == null ? null : (e.currentPrice - e.entryPrice) * e.quantity
                return <tr key={e.id}><td>{e.symbol}</td><td>{e.quantity}</td><td>{money(e.entryPrice)}</td><td>{money(e.currentPrice)}</td><td className={tone(gain)}>{signed(gain)}</td></tr>
              })}</tbody>
            </table></div>
          ) : <p>{track.data ? 'No open positions.' : '—'}</p>}
        </section>

        <section>
          <h2><Icon name="news" />Latest news</h2>
          {news.length ? news.map(n => (
            <div className="news" key={n.url}>
              <span aria-hidden="true">{n.symbol.slice(0, 2)}</span>
              <p><a href={n.url} target="_blank" rel="noreferrer">{n.headline}</a><small>{n.symbol} · Yahoo Finance · {time(n.publishedAt)}</small></p>
            </div>
          )) : <p>No news yet.</p>}
        </section>

        <section>
          <h2><Icon name="funnel" />Eligible stocks <button onClick={() => go('Stocks')}>View all →</button></h2>
          <div className="scroll"><table>
            <thead><tr><th>Company</th><th>Price</th><th>Change</th><th>Volume</th><th>1 month</th></tr></thead>
            <tbody>{board.data.stocks.slice(0, 3).map(s => {
              const change = s.dayChange == null ? null : (s.dayChange / (s.price - s.dayChange)) * 100
              return <tr key={s.symbol}><td>{s.name}</td><td>{money(s.price)}</td><td className={tone(change)}>{pct(change)}</td><td>{s.volume == null ? '—' : `${num(s.volume / 100000, 1)} L`}</td><td><Trend values={s.trend} /></td></tr>
            })}</tbody>
          </table></div>
        </section>

        <section>
          <h2><Icon name="db" />Data health <button onClick={() => go('Data status')}>View all →</button></h2>
          <Jobs jobs={jobs} />
        </section>
      </div>
    </>
  )
}
