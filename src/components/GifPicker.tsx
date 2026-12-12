import { useState } from 'react';

const KEY = import.meta.env.VITE_GIPHY_KEY as string | undefined;

interface GiphyResult { id: string; images: { fixed_height_small: { url: string } } }

export function GifPicker({ value, onChange, seed }: { value: string | null; onChange: (url: string | null) => void; seed: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(seed);
  const [results, setResults] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState('');

  const search = async () => {
    if (!KEY) return;
    setBusy(true);
    try {
      const r = await fetch(`https://api.giphy.com/v1/gifs/search?api_key=${KEY}&q=${encodeURIComponent(q)}&limit=12&rating=pg-13`);
      const j = (await r.json()) as { data: GiphyResult[] };
      setResults(j.data.map((g) => g.images.fixed_height_small.url));
    } catch {
      setResults([]);
    } finally {
      setBusy(false);
    }
  };

  if (!open)
    return (
      <button type="button" className="chip" style={{ marginTop: '.3rem' }} onClick={() => { setOpen(true); if (KEY) void search(); }}>
        🎞️ {value ? 'GIF attached — change' : 'Add a GIF'}
      </button>
    );

  return (
    <div style={{ marginTop: '.3rem' }}>
      {KEY ? (
        <>
          <div className="row">
            <input className="input" style={{ flex: 1, fontSize: '1.1rem' }} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search(); } }} aria-label="Search GIFs" />
            <button type="button" className="btn" onClick={search} disabled={busy}>{busy ? '…' : 'Search'}</button>
          </div>
          <div className="gif-results">
            {results.map((u) => (
              <img key={u} src={u} alt="" className={value === u ? 'on' : ''} onClick={() => onChange(value === u ? null : u)} referrerPolicy="no-referrer" />
            ))}
          </div>
          <small className="muted">Powered by GIPHY</small>
        </>
      ) : (
        <div className="row">
          <input
            className="input"
            style={{ flex: 1, fontSize: '1.1rem' }}
            placeholder="Paste a GIF link (https://…gif)"
            value={paste}
            onChange={(e) => {
              setPaste(e.target.value);
              onChange(/^https:\/\/\S+$/.test(e.target.value.trim()) ? e.target.value.trim() : null);
            }}
          />
        </div>
      )}
      {value && <img src={value} alt="Selected GIF" style={{ maxHeight: 90, borderRadius: 4, marginTop: '.3rem' }} referrerPolicy="no-referrer" />}
      <button type="button" className="btn ghost" onClick={() => { setOpen(false); onChange(null); setPaste(''); }}>Remove GIF</button>
    </div>
  );
}
