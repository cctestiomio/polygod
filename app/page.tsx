'use client';

import { useMemo, useState } from 'react';

type Row = {
  proxyWallet: string;
  pseudonym: string | null;
  name: string | null;
  outcome: string | null;
  side: string | null;
  price: number;
  size: number;
  notional: number;
  betText: string;
  profileUrl: string | null;
  timestamp: string | null;
  netPosition: number;
};

export default function Home() {
  const [url, setUrl] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [sortKey, setSortKey] = useState<'notional' | 'netPosition'>('notional');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [status, setStatus] = useState<string>('');

  async function load() {
    setStatus('Loading…');
    setRows([]);
    try {
      const r = await fetch(`/api/top-trades?url=${encodeURIComponent(url)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error ?? 'Request failed');
      setRows(j?.top20 ?? []);
      setStatus('');
    } catch (e: any) {
      setStatus(e?.message ?? 'Error');
    }
  }

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const diff = (a[sortKey] as number) - (b[sortKey] as number);
      return sortDir === 'asc' ? diff : -diff;
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  return (
    <main>
      <h1>Polymarket: Top 20 trades (by notional)</h1>
      <p><small>Paste a Polymarket market/event URL. This ranks individual trades by notional (size × price) and fetches each trader’s current net position in that market.</small></p>

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://polymarket.com/event/... or /market/..."
          style={{ flex: 1, padding: 10 }}
        />
        <button onClick={load} style={{ padding: '10px 14px' }}>Fetch</button>
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 12, alignItems: 'center' }}>
        <label>
          Sort by{' '}
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value as any)}>
            <option value="notional">Notional ($)</option>
            <option value="netPosition">Net position (shares)</option>
          </select>
        </label>
        <label>
          Direction{' '}
          <select value={sortDir} onChange={(e) => setSortDir(e.target.value as any)}>
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </label>
        {status ? <span><small>{status}</small></span> : null}
      </div>

      <table style={{ marginTop: 16 }}>
        <thead>
          <tr>
            <th>Trader</th>
            <th>Bet</th>
            <th style={{ textAlign: 'right' }}>Price</th>
            <th style={{ textAlign: 'right' }}>Trade size</th>
            <th style={{ textAlign: 'right' }}>Notional</th>
            <th style={{ textAlign: 'right' }}>Net position</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={`${r.proxyWallet}-${r.timestamp}-${r.betText}`}>
              <td>
                {r.profileUrl ? (
                  <a href={r.profileUrl} target="_blank" rel="noreferrer">@{r.pseudonym}</a>
                ) : (
                  <span>{r.proxyWallet}</span>
                )}
                <div><small>{r.name ?? ''}</small></div>
              </td>
              <td>
                {r.betText}
                <div><small>{r.timestamp ?? ''}</small></div>
              </td>
              <td style={{ textAlign: 'right' }}>{Number.isFinite(r.price) ? r.price.toFixed(3) : ''}</td>
              <td style={{ textAlign: 'right' }}>{Number.isFinite(r.size) ? r.size.toLocaleString() : ''}</td>
              <td style={{ textAlign: 'right' }}>{Number.isFinite(r.notional) ? r.notional.toLocaleString(undefined, { maximumFractionDigits: 2 }) : ''}</td>
              <td style={{ textAlign: 'right' }}>{Number.isFinite(r.netPosition) ? r.netPosition.toLocaleString() : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
