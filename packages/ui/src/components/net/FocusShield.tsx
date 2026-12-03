export function FocusShield({ mode }: { mode: 'offline' | 'connecting' }) {
  const text = mode === 'offline' ? 'You appear offline. Pick Online or Auto from the status menu to chat.' : 'Connecting...';
  return (
    <div className="klm-card klm-shield" role="status">
      {text}
    </div>
  );
}
