import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/context';
import type { Toast } from '../../state/types';
import { Avatar } from '../../svg/Avatar';
import { CloseIcon } from '../../svg/icons';
import { KiroGhost } from '../../svg/KiroGhost';

export const TOAST_MS = 4500;
export const TOAST_LEAVE_MS = 260;

/** A slide-up system alert in the bottom corner, with a Luna title bar and a framed avatar. */
function ToastCard({ toast, onDone, onOpen }: { toast: Toast; onDone: (id: number) => void; onOpen: (t: Toast) => void }) {
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const leave = setTimeout(() => setLeaving(true), TOAST_MS - TOAST_LEAVE_MS);
    const done = setTimeout(() => doneRef.current(toast.id), TOAST_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, [toast.id]);
  return (
    <div className={`klm-toast klm-toast-${toast.kind}${leaving ? ' is-leaving' : ''}`} role="status">
      <div className="klm-toast-title">
        <KiroGhost size={12} />
        <span>Kiro Live Messenger</span>
        <button type="button" className="klm-icon-btn" aria-label="Dismiss" onClick={() => onDone(toast.id)}>
          <CloseIcon />
        </button>
      </div>
      <div
        className={toast.open ? 'klm-toast-body is-link' : 'klm-toast-body'}
        role={toast.open ? 'button' : undefined}
        tabIndex={toast.open ? 0 : undefined}
        onClick={toast.open ? () => onOpen(toast) : undefined}
        onKeyDown={toast.open ? (e) => (e.key === 'Enter' || e.key === ' ') && onOpen(toast) : undefined}
      >
        <span className="klm-toast-frame">
          <Avatar seed={toast.seed} size={36} />
        </span>
        <span className="klm-toast-text">
          <b>{toast.name}</b>
          <span>{toast.text}</span>
        </span>
      </div>
    </div>
  );
}

export function Toasts() {
  const { state, dispatch } = useApp();
  const done = (id: number): void => dispatch({ type: 'dismissToast', id });
  const open = (toast: Toast): void => {
    if (toast.open) dispatch({ type: 'openContact', handle: toast.open.handle, view: toast.open.view });
    done(toast.id);
  };
  return (
    <div className="klm-toasts" aria-live="polite">
      {state.toasts.map((t) => (
        <ToastCard key={t.id} toast={t} onDone={done} onOpen={open} />
      ))}
    </div>
  );
}
