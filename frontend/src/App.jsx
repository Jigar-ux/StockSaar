import { useEffect, useState } from 'react'

const PAGES = ['Stocks', 'Stock detail', 'My track record', 'Data status']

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

function Stocks() {
  const { data: stocks, error } = useJson('/api/stocks')
  const [search, setSearch] = useState('')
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
            <h3>Latest news</h3>
            <News key={selected.symbol} symbol={selected.symbol} />
          </section>
        ) : <section>No stocks match your search.</section>}
      </div>
    </>
  )
}

export default function App() {
  const [page, setPage] = useState(PAGES[0])
  return (
    <div className="app">
      <nav>
        <strong>StockSaar</strong>
        {PAGES.map(p => (
          <button key={p} className={p === page ? 'active' : ''} onClick={() => setPage(p)}>{p}</button>
        ))}
      </nav>
      <main>
        <h1>{page}</h1>
        {page === 'Stocks' ? <Stocks /> : <p>Not built yet.</p>}
      </main>
    </div>
  )
}
