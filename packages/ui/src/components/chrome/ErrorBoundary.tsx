import { Component } from 'react';
import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
}
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="klm-card" role="alert">
        <p>Something went wrong in this tab.</p>
        <button type="button" className="klm-btn" onClick={() => this.setState({ failed: false })}>
          Retry
        </button>
      </div>
    );
  }
}
