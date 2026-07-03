// ポインタ入力 (マウス / タッチ共通): キャンバス横位置を下辺パドル位置 0..1 に写像する。

export interface PointerInput {
  /** 前回取得以降に動きがあれば最新位置 (0..1)、なければ null */
  takeMoved(): number | null;
  /** タップ/クリックが発生していれば true を返して消費する */
  takeTap(): boolean;
}

export function createPointerInput(canvas: HTMLCanvasElement): PointerInput {
  let moved: number | null = null;
  let tapped = false;

  const update = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    moved = Math.min(1, Math.max(0, frac));
  };

  // タッチはドラッグ中しか pointermove が来ないため、pointerdown でも位置を拾う
  canvas.addEventListener('pointerdown', (e) => {
    tapped = true;
    update(e);
  });
  canvas.addEventListener('pointermove', update);

  return {
    takeMoved() {
      const value = moved;
      moved = null;
      return value;
    },
    takeTap() {
      const value = tapped;
      tapped = false;
      return value;
    },
  };
}
