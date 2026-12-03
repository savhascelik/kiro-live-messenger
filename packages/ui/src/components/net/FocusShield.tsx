export function FocusShield({ mode }: { mode: 'busy' | 'offline' | 'connecting' }) {
  const text =
    mode === 'busy'
      ? 'Focus shield is on. The Lounge opens while Kiro works.'
      : mode === 'offline'
        ? 'You appear offline. Pick Online or Auto from the status menu to chat.'
        : 'Connecting...';
  return (
    <div className="klm-card klm-shield" role="status">
      {text}
    </div>
  );
}
