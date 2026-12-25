import { useEffect, useRef, useState } from 'react';
import { createPetEngine, type PetEngine, type Snapshot } from './engine/PetEngine.ts';
import { Hud } from './hud/Hud.tsx';

declare global {
  interface Window {
    /** Present only inside the Electron shell. */
    desktop?: {
      setClickThrough(on: boolean): void;
      quit(): void;
      /** Cursor position in window coordinates, also when outside. Returns an unsubscribe. */
      onCursor(listener: (x: number, y: number) => void): () => void;
    };
  }
}

export function App() {
  const container = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<PetEngine | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [companion, setCompanion] = useState(false);
  const [skeleton, setSkeleton] = useState(false);
  const [fps, setFps] = useState(false);

  useEffect(() => {
    const next = createPetEngine(container.current!, setSnapshot);
    setEngine(next);
    return () => next.dispose();
  }, []);

  useEffect(() => engine?.setSkeleton(skeleton), [engine, skeleton]);
  useEffect(() => {
    engine?.setCompanion(companion);
    document.body.classList.toggle('companion', companion);
  }, [engine, companion]);

  // In companion mode, clicks fall through to the desktop except over the pet and the HUD.
  useEffect(() => {
    const desktop = window.desktop;
    if (!desktop || !engine) return;
    if (!companion) return desktop.setClickThrough(false);
    const move = (e: PointerEvent) => {
      const onHud = (e.target as Element).closest('[data-solid]') !== null;
      desktop.setClickThrough(!onHud && !engine.wantsMouse);
    };
    window.addEventListener('pointermove', move);
    return () => {
      window.removeEventListener('pointermove', move);
      desktop.setClickThrough(false);
    };
  }, [engine, companion]);

  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file) void engine?.openFile(file);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [engine]);

  return (
    <>
      <div ref={container} className="stage" />
      {engine && snapshot && (
        <Hud
          snapshot={snapshot} companion={companion} skeleton={skeleton} fps={fps}
          onCommand={(c) => engine.command(c)}
          onFile={(f) => void engine.openFile(f)}
          onCompanion={() => setCompanion((v) => !v)}
          onSkeleton={() => setSkeleton((v) => !v)}
          onFps={() => setFps((v) => !v)}
        />
      )}
    </>
  );
}
