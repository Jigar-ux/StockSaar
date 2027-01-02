import { useEffect, useState } from 'react'
import Track from './Track.jsx'
import Dashboard, { Health, Icon, MarketStatus } from './Dashboard.jsx'

const PAGES = [['Dashboard', 'home'], ['Stocks', 'bars'], ['Track record', 'book'], ['Data status', 'db']]

const money = v => (v == null ? 'not available' : '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

const time = v => new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// Stale: over 30 minutes old in market hours, or older than the last weekday close. Holidays are not known.
function isStale(priceTime) {
  const ist = 330 * 60000
  const now = new Date(Date.now() + ist) // read with getUTC* to get IST
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes()
  const weekday = d => d.getUTCDay() > 0 && d.getUTCDay() < 6
  const then = new Date(priceTime).getTime()
  if (weekday(now) && minutes >= 585 && minutes <= 930) return Date.now() - then > 30 * 60000
  const close = new Date(now)
  if (minutes < 930) close.setUTCDate(close.getUTCDate() - 1)
  while (!weekday(close)) close.setUTCDate(close.getUTCDate() - 1)
  close.setUTCHours(15, 0, 0, 0)
  return then < close.getTime() - ist
}

function Change({ stock }) {
  if (stock.dayChange == null) return <small>not available</small>
  const change = Number(stock.dayChange)
  const percent = (change / (Number(stock.price) - change)) * 100
  return <small className={change < 0 ? 'down' : 'up'}>{change < 0 ? '▼' : '▲'} {Math.abs(percent).toFixed(2)}%</small>
}

function useJson(url) {
  const [state, setState] = useState({})
  useEffect(() => {
    if (!url) return
    let current = true
    const load = () => fetch(url)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(data => current && setState({ url, data }))
      .catch(e => current && setState(old => ({ url, data: old.url === url ? old.data : undefined, error: e.message })))
    load()
    const timer = setInterval(load, 60000)
    return () => { current = false; clearInterval(timer) }
  }, [url])
  return state.url === url ? state : {}
}

function Chart({ symbol }) {
  const { data, error } = useJson(`/api/stocks/${encodeURIComponent(symbol)}/prices`)
  if (!data) return <p>{error ? `Could not load prices: ${error}` : 'Loading chart…'}</p>
  const points = data.filter(p => p.close != null)
  if (points.length < 2) return <p>Price history not available.</p>
  const values = points.map(p => Number(p.close))
  const low = Math.min(...values)
  const range = Math.max(...values) - low || 1
  const line = values.map((v, i) => `${(i / (values.length - 1)) * 700},${240 - ((v - low) / range) * 230}`).join(' ')
  return (
    <figure>
      <svg role="img" aria-label={`${symbol} closing price, last year`} viewBox="0 0 700 250" preserveAspectRatio="none">
        <polyline fill="none" stroke="#a78bfa" strokeWidth="2" vectorEffect="non-scaling-stroke" points={line} />
      </svg>
      <figcaption>Daily close, last year · low {money(low)} · high {money(low + range)}</figcaption>
    </figure>
  )
}

function News({ symbol }) {
  const { data, error } = useJson(`/api/stocks/${encodeURIComponent(symbol)}/news`)
  return (
    <>
      {!data && <p>{error ? `Could not load news: ${error}` : 'Loading news…'}</p>}
      {data && !data.length && <p>No news for this stock.</p>}
      {data?.map(n => (
        <p key={n.url}><a href={n.url} target="_blank" rel="noreferrer">{n.headline}</a><br /><small>Yahoo Finance · {time(n.publishedAt)} IST</small></p>
      ))}
    </>
  )
}

const number = (v, suffix = '') => (v == null ? 'not available' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + suffix)
const crore = v => (v == null ? 'not available' : `₹${number(v / 1e7)} crore`)

function Details({ symbol }) {
  const [tab, setTab] = useState('News')
  const { data, error } = useJson(`/api/stocks/${encodeURIComponent(symbol)}/details`)
  const periods = Object.fromEntries((data?.financials ?? []).map(f => [f.period, JSON.parse(f.data)]))
  const value = periods.valuation ?? {}
  const events = periods.events ?? {}
  const years = Object.keys(periods).filter(p => p.startsWith('FY'))
  const risk = data?.risk ?? {}
  const today = new Date().toISOString().slice(0, 10)
  const ahead = d => (d && d >= today ? d : 'not available')

  return (
    <>
      <div className="filters">
        {['News', 'Financials', 'Events', 'Risks', 'About'].map(t => <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      {tab === 'News' && <News symbol={symbol} />}
      {tab !== 'News' && !data && <p>{error ? `Could not load details: ${error}` : 'Loading…'}</p>}
      {data && tab === 'Financials' && (
        <>
          <p>Market value: {crore(value.marketCap)}<br />Price to earnings: {number(value.trailingPE)}<br />Price to book: {number(value.priceToBook)}<br />
            Return on equity: {number(value.returnOnEquity == null ? null : value.returnOnEquity * 100, '%')}<br />Debt to equity: {number(value.debtToEquity, '%')}</p>
          <div className="scroll"><table>
            <thead><tr><th>Year ending</th><th>Revenue</th><th>Net profit</th></tr></thead>
            <tbody>{years.map(y => <tr key={y}><td>{y.slice(2)}</td><td>{crore(periods[y].revenue)}</td><td>{crore(periods[y].netIncome)}</td></tr>)}</tbody>
          </table></div>
          {!years.length && <p>Annual results not available.</p>}
          <small>Source: Yahoo Finance. Check figures against company filings.</small>
        </>
      )}
      {data && tab === 'Events' && (
        <>
          <p>Next results date: {ahead(events.earningsDate)}<br />Next ex-dividend date: {ahead(events.exDividendDate)}</p>
          <h3>Recent dividends and splits</h3>
          {data.actions.map(a => <p key={a.actionType + a.exDate}>{a.exDate} · {a.actionType === 'SPLIT' ? `Split or bonus, ratio ${number(a.value)}` : `Dividend ${money(a.value)}`}</p>)}
          {!data.actions.length && <p>None recorded.</p>}
        </>
      )}
      {data && tab === 'Risks' && (
        <>
          <p>Average daily price move, last 20 sessions: {number(risk.averageMove, '%')}<br />
            Below one-year high: {risk.yearHigh && risk.lastClose ? number((1 - risk.lastClose / risk.yearHigh) * 100, '%') : 'not available'}<br />
            Price data problems recorded: {risk.dataIssues}</p>
          <small>These are facts from past prices, not a full risk assessment.</small>
        </>
      )}
      {data && tab === 'About' && <p>{data.summary || 'Business summary not available.'}</p>}
    </>
  )
}

function Stocks({ initialSearch }) {
  const { data: stocks, error } = useJson('/api/stocks')
  const [search, setSearch] = useState(initialSearch)
  const [sector, setSector] = useState('')
  const [symbol, setSymbol] = useState('')

  if (!stocks) return <p>{error ? `Could not load stocks: ${error}` : 'Loading…'}</p>
  if (!stocks.length) return <p>No stocks yet. The data job has not loaded any.</p>

  const sectors = [...new Set(stocks.map(s => s.sector).filter(Boolean))].sort()
  const query = search.trim().toLowerCase()
  const shown = stocks.filter(s => (!sector || s.sector === sector) && `${s.name} ${s.symbol}`.toLowerCase().includes(query))
  const selected = shown.find(s => s.symbol === symbol) ?? shown[0]

  return (
    <>
      {error && <p className="warn">⚠ Refresh failed: {error}. Showing earlier data.</p>}
      <div className="filters">
        <input aria-label="Search company or symbol" placeholder="Search company or symbol" value={search} onChange={e => setSearch(e.target.value)} />
        <select aria-label="Sector" value={sector} onChange={e => setSector(e.target.value)}>
          <option value="">All sectors</option>
          {sectors.map(s => <option key={s}>{s}</option>)}
        </select>
        <span>{shown.length} stocks</span>
      </div>
      <div className="split">
        <div className="list">
          {shown.map(s => (
            <button key={s.symbol} className={s === selected ? 'active' : ''} onClick={() => setSymbol(s.symbol)}>
              <span><b>{s.name}</b><small>{s.symbol}{s.priceTime && isStale(s.priceTime) ? ' · ⚠ stale' : ''}</small></span>
              <span className="right">{money(s.price)}<Change stock={s} /></span>
            </button>
          ))}
        </div>
        {selected ? (
          <section>
            <h2>{selected.name}</h2>
            <p className="price">{money(selected.price)} <Change stock={selected} /></p>
            <p>{selected.sector} · Yahoo Finance · {selected.priceTime ? `${time(selected.priceTime)} IST` : 'time not available'}
              {selected.priceTime && isStale(selected.priceTime) && <span className="warn"> · ⚠ stale</span>}</p>
            <Chart symbol={selected.symbol} />
            <Details key={selected.symbol} symbol={selected.symbol} />
          </section>
        ) : <section>No stocks match your search.</section>}
      </div>
    </>
  )
}

export default function App() {
  const [page, setPage] = useState('Dashboard')
  const [query, setQuery] = useState('')
  return (
    <div className="app">
      <nav>
        <div className="brand">
          <svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#7c3aed" /><path d="M8 27 L15 19 L20 22 L28 11 M21 10 H29 V18" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <div><strong>StockSaar</strong><small>Investment research</small></div>
        </div>
        {PAGES.map(([name, icon]) => (
          <button key={name} className={name === page ? 'active' : ''} onClick={() => { setQuery(''); setPage(name) }}><Icon name={icon} />{name}</button>
        ))}
      </nav>
      <main>
        <header>
          <MarketStatus />
          <form onSubmit={e => { e.preventDefault(); setQuery(new FormData(e.target).get('q')); setPage('Stocks') }}>
            <input name="q" aria-label="Search company or symbol" placeholder="Search company or symbol, then Enter" />
          </form>
        </header>
        <h1>{page}</h1>
        {page === 'Dashboard' && <Dashboard go={setPage} />}
        {page === 'Stocks' && <Stocks key={query} initialSearch={query} />}
        {page === 'Track record' && <Track />}
        {page === 'Data status' && <Health />}
      </main>
    </div>
  )
}
