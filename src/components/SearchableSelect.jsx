import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

export default function SearchableSelect({ options, value, onChange, placeholder = 'Select...', disabled }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const list = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="relative" ref={ref}>
      <button type="button" disabled={disabled} className="input flex items-center justify-between text-left" onClick={() => { setOpen(!open); setQ(''); }}>
        <span className={value ? 'font-semibold' : 'text-slate-400'}>{value || placeholder}</span>
        <ChevronDown size={16} className="text-slate-400" />
      </button>
      {open && (
        <div className="card absolute z-40 mt-2 w-full p-2 shadow-xl">
          <div className="relative mb-2">
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
            <input autoFocus className="input !pl-8" placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-60 overflow-auto">
            {list.map((o) => (
              <button key={o} type="button" onClick={() => { onChange(o); setOpen(false); }}
                className={`block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 ${o === value ? 'bg-brand-50 font-semibold dark:bg-slate-800' : ''}`}>{o}</button>
            ))}
            {!list.length && <div className="px-3 py-2 text-sm text-slate-400">No match</div>}
          </div>
        </div>
      )}
    </div>
  );
}
