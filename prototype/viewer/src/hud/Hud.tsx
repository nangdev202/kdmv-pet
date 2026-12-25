import type { Command, Snapshot } from '../engine/PetEngine.ts';

interface Props {
  snapshot: Snapshot;
  companion: boolean;
  skeleton: boolean;
  fps: boolean;
  onCommand(command: Command): void;
  onFile(file: File): void;
  onCompanion(): void;
  onSkeleton(): void;
  onFps(): void;
}

const ACTIONS: [Command, string][] = [['feed', '🍖 Feed'], ['pet', '✋ Pet'], ['play', '🎾 Play'], ['sleep', '💤 Sleep']];

export function Hud({ snapshot, companion, skeleton, fps, onCommand, onFile, onCompanion, onSkeleton, onFps }: Props) {
  const { needs } = snapshot;
  const bars = [['Food', 1 - needs.hunger], ['Energy', needs.energy], ['Affection', needs.affection]] as const;

  const actions = (
    <nav className="panel actions" data-solid>
      {ACTIONS.map(([id, label]) => <button key={id} onClick={() => onCommand(id)}>{label}</button>)}
      {companion && <button onClick={onCompanion} title="Leave companion mode">⤢</button>}
      {companion && window.desktop && <button onClick={() => window.desktop!.quit()} title="Quit">✕</button>}
    </nav>
  );
  if (companion) {
    return (
      <>
        {window.desktop && <div className="drag-handle" data-solid title="Drag to move">⠿</div>}
        {actions}
      </>
    );
  }

  return (
    <>
      <section className="panel status" data-solid>
        <strong>{snapshot.mood}</strong> <small>{snapshot.action}</small>
        {bars.map(([name, value]) => (
          <label key={name}>{name}<meter min={0} max={1} value={value} /></label>
        ))}
        <p aria-live="polite">{snapshot.message}</p>
      </section>

      <section className="panel tools" data-solid>
        <button aria-pressed={companion} onClick={onCompanion}>Desktop companion mode</button>
        <button aria-pressed={skeleton} onClick={onSkeleton}>Debug skeleton</button>
        <button aria-pressed={fps} onClick={onFps}>Show FPS</button>
        {fps && <output>{snapshot.stats}</output>}
        <button onClick={() => onCommand('hungry')}>Make hungry</button>
        <label>Model or HDRI
          <input type="file" accept=".glb,.gltf,.fbx,.hdr"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
        </label>
      </section>
      {actions}
    </>
  );
}
