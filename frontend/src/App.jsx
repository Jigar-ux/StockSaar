import { useEffect, useState } from 'react'

const PAGES = ['Stocks', 'Stock detail', 'My track record', 'Data status']

function Stocks() {
  const [stocks, setStocks] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    fetch('/api/stocks')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setStocks)
      .catch(e => setError(e.message))
  }, [])

  if (error) return <p>Could not load stocks: {error}</p>
  if (!stocks) return <p>Loading…</p>
  if (!stocks.length) return <p>No stocks yet. The data job has not loaded any.</p>

  return (
    <div className="split">
      <div className="list">
        {stocks.map(s => (
          <button key={s.symbol} onClick={() => setSelected(s)}>
            <b>{s.name}</b><span>{s.price ?? 'not available'}</span>
          </button>
        ))}
      </div>
      <section>{selected ? <><h2>{selected.name}</h2><p>Chart and news come next.</p></> : 'Select a stock.'}</section>
    </div>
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
