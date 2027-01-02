import { useCallback, useEffect, useState } from 'react'

const FIELDS = [
  ['symbol', 'Stock symbol', { list: 'symbols', required: true }],
  ['entryDate', 'Entry date', { type: 'date', required: true }],
  ['reason', 'Your reason', { required: true }],
  ['entryPrice', 'Entry price', { type: 'number', step: 'any', required: true }],
  ['quantity', 'Quantity', { type: 'number', min: 1, step: 1, required: true }],
  ['target', 'Target', { type: 'number', step: 'any' }],
  ['stopLoss', 'Stop-loss', { type: 'number', step: 'any' }],
  ['estimatedCosts', 'Estimated costs', { type: 'number', min: 0, step: 'any' }],
  ['exitPrice', 'Exit price', { type: 'number', step: 'any' }],
  ['exitDate', 'Exit date', { type: 'date' }],
  ['actualCosts', 'Actual costs', { type: 'number', min: 0, step: 'any' }],
]
const EMPTY = Object.fromEntries(FIELDS.map(([k]) => [k, '']))

const money = v => (v == null ? '—' : '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }))
const signed = v => (v == null ? '—' : (v < 0 ? '−' : '+') + money(Math.abs(v)))
const tone = v => (v == null ? '' : v < 0 ? 'down' : 'up')
const gross = (e, price) => (price == null ? null : (price - e.entryPrice) * e.quantity)

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error((text && JSON.parse(text).message) || `HTTP ${r.status}`)
  return text ? JSON.parse(text) : null
}

export default function Track() {
  const [entries, setEntries] = useState(null)
  const [symbols, setSymbols] = useState([])
  const [capital, setCapital] = useState('')
  const [savedCapital, setSavedCapital] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [history, setHistory] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const fail = e => setError(e.message)
  const load = useCallback(() => Promise.all([api('/api/track'), api('/api/track/symbols'), api('/api/track/capital')])
    .then(([list, names, c]) => {
      setEntries(list)
      setSymbols(names)
      setSavedCapital(c.totalCapital)
      setCapital(c.totalCapital ?? '')
    }).catch(fail), [])
  useEffect(() => { load() }, [load])

  async function run(action) {
    setBusy(true)
    setError('')
    try { await action(); await load() } catch (e) { fail(e) }
    setBusy(false)
  }

  function save(event) {
    event.preventDefault()
    const body = Object.fromEntries(FIELDS.map(([k]) => [k, form[k] === '' ? null : form[k]]))
    body.symbol = form.symbol.trim().toUpperCase()
    run(async () => {
      if (editing) await api(`/api/track/${editing.id}`, 'PUT', { ...body, version: editing.version })
      else await api('/api/track', 'POST', body)
      setForm(EMPTY)
      setEditing(null)
    })
  }

  function edit(entry) {
    setEditing(entry)
    setForm(Object.fromEntries(FIELDS.map(([k]) => [k, entry[k] ?? ''])))
    window.scrollTo(0, 0)
  }

  if (!entries) return <p>{error ? `Could not load: ${error}` : 'Loading…'}</p>

  const closed = entries.filter(e => e.exitPrice != null)
  const totalGross = closed.reduce((sum, e) => sum + gross(e, e.exitPrice), 0)
  const net = closed.reduce((sum, e) => sum + Number(e.result), 0)

  return (
    <>
      <div className="cards">
        <div><small>Gross result, closed</small><b className={tone(totalGross)}>{signed(totalGross)}</b></div>
        <div><small>Net result after costs</small><b className={tone(net)}>{signed(net)}</b></div>
        <div><small>Return on total capital</small><b className={tone(net)}>{savedCapital ? `${((net / savedCapital) * 100).toFixed(2)}%` : 'Set capital'}</b></div>
        <form onSubmit={e => { e.preventDefault(); run(() => api('/api/track/capital', 'PUT', { totalCapital: capital })) }}>
          <small>Total capital (₹)</small>
          <span><input type="number" min="1" step="any" required value={capital} onChange={e => setCapital(e.target.value)} /><button className="active" disabled={busy}>Set</button></span>
        </form>
      </div>
      {error && <p className="warn" role="alert">⚠ {error}</p>}
      <form className="filters" onSubmit={save}>
        {FIELDS.map(([key, label, props]) => (
          <label key={key}><small>{label}</small>
            <input {...props} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} />
          </label>
        ))}
        <datalist id="symbols">{symbols.map(s => <option key={s} value={s} />)}</datalist>
        <button className="active" disabled={busy}>{editing ? 'Save changes' : 'Add entry'}</button>
        {editing && <button type="button" onClick={() => { setEditing(null); setForm(EMPTY) }}>Cancel</button>}
      </form>
      <div className="scroll">
        <table>
          <thead><tr>{['Stock', 'Entry date', 'Qty', 'Entry', 'Target', 'Stop', 'Exit', 'Exit date', 'Net result', 'Actions'].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {entries.map(e => (
              <tr key={e.id}>
                <td title={e.reason}>{e.symbol}</td><td>{e.entryDate}</td><td>{e.quantity}</td><td>{money(e.entryPrice)}</td>
                <td>{money(e.target)}</td><td>{money(e.stopLoss)}</td><td>{money(e.exitPrice)}</td><td>{e.exitDate ?? '—'}</td>
                <td>{e.exitPrice != null
                  ? <span className={tone(e.result)}>{signed(e.result)}</span>
                  : <span className={tone(gross(e, e.currentPrice))}>Open {signed(gross(e, e.currentPrice))} before costs</span>}</td>
                <td>
                  <button onClick={() => edit(e)}>Edit</button>
                  <button onClick={() => api(`/api/track/${e.id}/history`).then(rows => setHistory({ symbol: e.symbol, rows })).catch(fail)}>History</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!entries.length && <p>No entries yet.</p>}
      </div>
      {history && (
        <section>
          <h3>Earlier versions of {history.symbol}</h3>
          {!history.rows.length && <p>No changes yet.</p>}
          {history.rows.map(h => {
            const v = JSON.parse(h.oldValues)
            return <p key={h.version}>Version {h.version}, replaced {new Date(h.changedAt).toLocaleString('en-IN')}: {v.quantity} at {money(v.entry_price)}, exit {money(v.exit_price)}, reason “{v.reason}”</p>
          })}
          <button onClick={() => setHistory(null)}>Close</button>
        </section>
      )}
    </>
  )
}
