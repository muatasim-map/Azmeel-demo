/**
 * Split-flap departures board. Each cell is a span; a change cycles a few random
 * characters before landing, staggered by column so rows "ripple" like the real thing.
 * Decorative only (aria-hidden): the filmstrip carries the same content as real text.
 */
const GLYPHS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export interface BoardData {
  title: string;
  rows: string[][];
}

export function createBoard(el: HTMLElement, motion: boolean) {
  const fields = [...el.querySelectorAll<HTMLElement>("[data-flap]")].map((f) => {
    const n = Number(f.dataset.flap);
    const cells = Array.from({ length: n }, () => {
      const c = document.createElement("span");
      c.className = "flap";
      c.textContent = " ";
      f.append(c);
      return c;
    });
    return cells;
  });

  let frame = 0;

  return {
    show(data: BoardData) {
      cancelAnimationFrame(frame);
      const pending: { cell: HTMLSpanElement; final: string; delay: number; step: number }[] = [];
      const queueField = (field: number, text: string, delay: number) => {
        const cells = fields[field];
        const target = text.toUpperCase().padEnd(cells.length, " ");
        cells.forEach((cell, i) => {
          cell.classList.remove("is-flipping");
          if (cell.textContent === target[i]) return;
          if (motion) pending.push({ cell, final: target[i], delay: delay + i * 22, step: -1 });
          else cell.textContent = target[i];
        });
      };
      queueField(0, data.title, 0);
      data.rows.forEach((row, r) => row.forEach((text, c) => queueField(1 + r * 3 + c, text, 100 + r * 110 + c * 45)));
      if (!pending.length) return;

      const start = performance.now();
      const tick = (now: number) => {
        let active = false;
        for (const flap of pending) {
          if (flap.step === 4) continue;
          const step = Math.min(4, Math.floor((now - start - flap.delay) / 60));
          if (step >= 0 && step !== flap.step) {
            flap.step = step;
            const spinning = step < 4;
            flap.cell.classList.toggle("is-flipping", spinning);
            flap.cell.textContent = spinning ? GLYPHS[1 + Math.floor(Math.random() * (GLYPHS.length - 1))] : flap.final;
          }
          if (flap.step < 4) active = true;
        }
        if (active) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    },
  };
}
