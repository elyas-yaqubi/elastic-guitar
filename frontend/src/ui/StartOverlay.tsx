import type { EngineStatus } from '../engine/Engine';

interface Props {
  status: EngineStatus;
  onStart: () => void;
}

/** Covers the canvas until the engine is running. */
export function StartOverlay({ status, onStart }: Props) {
  if (status.state === 'running') return null;

  return (
    <div className="overlay">
      <div className="overlay-card">
        <h1>Elastic Guitar</h1>
        <p className="tagline">Turn your webcam into an air guitar.</p>

        {status.state === 'loading' ? (
          <p className="status" role="status">
            {status.message}
          </p>
        ) : (
          <button className="primary" onClick={onStart} autoFocus>
            {status.state === 'error' ? 'Try again' : 'Start'}
          </button>
        )}

        {status.state === 'error' && (
          <p className="error" role="alert">
            {status.message}
          </p>
        )}
        <p className="hint">Needs camera access. Sound starts when you press Start.</p>
      </div>
    </div>
  );
}
