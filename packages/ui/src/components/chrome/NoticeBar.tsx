import { useEffect } from 'react';
import { useApp } from '../../app/context';
import { NOTICE_MS } from '../../state/notices';

export function NoticeBar() {
  const { state, dispatch } = useApp();
  const notice = state.notice;
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => dispatch({ type: 'clearNotice' }), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, dispatch]);
  if (!notice) return null;
  return (
    <div className={notice.level === 'error' ? 'klm-notice klm-notice-error' : 'klm-notice'} role="status">
      {notice.text}
    </div>
  );
}
