import { useEffect, useRef, useState } from 'react';
import { config } from './config';
import { Engine, type EngineStatus } from './engine/Engine';
import { StartOverlay } from './ui/StartOverlay';

// React only renders the UI around the canvas. The real-time loop lives in
// Engine (plain TypeScript), which React creates once and disposes on unmount.
export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [status, setStatus] = useState<EngineStatus>({ state: 'idle' });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine(canvas, {
      debug: config.debug,
      onStatus: setStatus,
      onNotice: setNotice,
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Auto-hide notices after a few seconds.
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  return (
    <main className="app">
      <canvas ref={canvasRef} className="stage" />
      <StartOverlay status={status} onStart={() => void engineRef.current?.start()} />
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </main>
  );
}
