import { createContext, useCallback, useContext, useEffect, useRef, useState, type DependencyList, type ReactNode } from 'react';
import { ApiError } from './api';

export function Button({ variant = 'default', busy, small, className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'danger' | 'ok'; busy?: boolean; small?: boolean }) {
  return <button {...p} disabled={p.disabled || busy} className={`btn ${variant === 'default' ? '' : variant} ${small ? 'small' : ''} ${className}`}>{busy ? 'Đang xử lý…' : p.children}</button>;
}
export const Chip = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`chip ${tone}`}>{children}</span>;

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span>{label}{hint && <span className="hint"> ({hint})</span>}</span>{children}</label>;
}
export const ErrorBox = ({ error }: { error: unknown }) => {
  const e = error as ApiError;
  const issues = Array.isArray(e?.details) ? (e.details as { path: string; message: string }[]) : [];
  return (
    <div className="notice bad" role="alert">
      <b>{e?.message ?? 'Có lỗi xảy ra.'}</b>
      {issues.length > 0 && <ul>{issues.slice(0, 12).map((i, k) => <li key={k}><code>{i.path}</code>: {i.message}</li>)}</ul>}
    </div>
  );
};
export const Loading = () => <p className="muted" role="status">Đang tải…</p>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="muted">{children}</p>;

/** Loads data and exposes reload(); deps re-run the loader. */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true });
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    let live = true;
    fn().then((data) => live && setState({ data, loading: false })).catch((error) => live && setState({ error, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => run(), [run]);
  return { ...state, reload: run };
}

// ---------------------------------------------------------------- toasts
interface Toast { id: number; msg: string; tone?: 'ok' | 'bad' }
const ToastCtx = createContext<(msg: string, tone?: 'ok' | 'bad') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((msg: string, tone?: 'ok' | 'bad') => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l, { id, msg, tone }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return <ToastCtx.Provider value={push}>{children}<div className="toasts" role="status" aria-live="polite">{items.map((t) => <div key={t.id} className={`toast ${t.tone ?? ''}`}>{t.msg}</div>)}</div></ToastCtx.Provider>;
}

// ---------------------------------------------------------------- approval seal
const SealCtx = createContext<(title: string) => void>(() => {});
export const useSeal = () => useContext(SealCtx);
export function SealProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState<string | null>(null);
  const show = useCallback((t: string) => { setText(t); setTimeout(() => setText(null), 2600); }, []);
  return <SealCtx.Provider value={show}>{children}{text && <div className="seal-wrap" aria-hidden="true"><div className="seal"><span>ĐÃ DUYỆT<small>{text}</small></span></div></div>}</SealCtx.Provider>;
}

// ---------------------------------------------------------------- dialog asking for a reason
export function AskDialog(p: {
  open: boolean; title: string; description?: ReactNode; label?: string; required?: boolean; minLength?: number;
  confirmLabel: string; tone?: 'primary' | 'danger' | 'ok'; onClose: () => void; onConfirm: (text: string) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (p.open && !d.open) { setText(''); setErr(null); d.showModal(); }
    if (!p.open && d.open) d.close();
  }, [p.open]);
  const min = p.minLength ?? (p.required ? 5 : 0);
  return (
    <dialog ref={ref} onClose={p.onClose} aria-labelledby="dlg-title">
      <form method="dialog" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr(null);
        try { await p.onConfirm(text.trim()); } catch (x) { setErr(x); } finally { setBusy(false); }
      }}>
        <h2 id="dlg-title">{p.title}</h2>
        {p.description && <div className="muted">{p.description}</div>}
        {p.label !== undefined && <Field label={p.label} hint={min ? `ít nhất ${min} ký tự` : 'không bắt buộc'}><textarea value={text} onChange={(e) => setText(e.target.value)} required={min > 0} minLength={min} /></Field>}
        {!!err && <ErrorBox error={err} />}
        <div className="bar"><Button type="button" onClick={p.onClose}>Hủy</Button><Button type="submit" variant={p.tone ?? 'primary'} busy={busy}>{p.confirmLabel}</Button></div>
      </form>
    </dialog>
  );
}
