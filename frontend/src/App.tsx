// React only renders the UI shell. The real-time engine (camera → detection →
// gestures → canvas → audio) is plain TypeScript in src/engine and arrives in M1.
export function App() {
  return (
    <main className="app">
      <h1>Elastic Guitar</h1>
      <p>Turn your webcam into an air guitar.</p>
    </main>
  );
}
