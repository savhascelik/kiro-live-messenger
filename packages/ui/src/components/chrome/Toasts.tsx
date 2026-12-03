import { useEffect } from 'react';
import { useApp } from '../../app/context';
import type { Toast } from '../../state/types';
import { CloseIcon } from '../../svg/icons';

const TOAST_MS = 4000;

function ToastItem({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDone(toast.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDone]);
  return (
    <div className="klm-toast" role="status">
      <span>{toast.text}</span>
      <button type="button" className="klm-icon-btn" aria-label="Dismiss" onClick={() => onDone(toast.id)}>
        <CloseIcon />
      </button>
    </div>
  );
}

export function Toasts() {
  const { state, dispatch } = useApp();
  const done = (id: number): void => dispatch({ type: 'dismissToast', id });
  return (
    <div className="klm-toasts">
      {state.toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDone={done} />
      ))}
    </div>
  );
}
