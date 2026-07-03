// キーボード入力: ←/→ (A/D) でパドル移動、R でリスタート。

export interface KeyboardInput {
  /** -1 (左) / 0 / +1 (右) */
  dir(): number;
}

export function createKeyboardInput(onRestart: () => void): KeyboardInput {
  const held = new Set<string>();

  window.addEventListener('keydown', (e) => {
    if (e.key === 'r' || e.key === 'R') {
      onRestart();
      return;
    }
    held.add(e.key);
    if (e.key.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.key);
  });

  return {
    dir() {
      const left = held.has('ArrowLeft') || held.has('a') || held.has('A');
      const right = held.has('ArrowRight') || held.has('d') || held.has('D');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
  };
}
