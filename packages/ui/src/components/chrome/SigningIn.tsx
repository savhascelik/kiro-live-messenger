import { TwinOrbit } from '../../svg/TwinOrbit';

/** The classic sign-in screen: two Kiro twins circling while the buddy list loads. */
export function SigningIn({ name, onSkip }: { name: string; onSkip: () => void }) {
  return (
    <div className="klm-signin" role="status" aria-live="polite">
      <TwinOrbit />
      <div className="klm-signin-text">
        Signing in<span className="klm-dot">.</span>
        <span className="klm-dot">.</span>
        <span className="klm-dot">.</span>
      </div>
      <div className="klm-signin-name">{name}</div>
      <button type="button" className="klm-btn" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}
