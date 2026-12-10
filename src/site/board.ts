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

  let token = 0;

  const setField = (cells: HTMLSpanElement[], text: string, run: number, delayBase: number) => {
    const target = text.toUpperCase().padEnd(cells.length, " ").slice(0, cells.length);
    cells.forEach((cell, i) => {
      const final = target[i];
      if (cell.textContent === final) return;
      if (!motion) {
        cell.textContent = final;
        return;
      }
      let steps = 3 + Math.floor(Math.random() * 5);
      const tick = () => {
        if (run !== token) return;
        cell.classList.remove("is-flipping");
        void cell.offsetWidth; // restart the flap animation
        cell.classList.add("is-flipping");
        if (steps-- > 0) {
          cell.textContent = GLYPHS[1 + Math.floor(Math.random() * (GLYPHS.length - 1))];
          window.setTimeout(tick, 55);
        } else {
          cell.textContent = final;
        }
      };
      window.setTimeout(tick, delayBase + i * 28);
    });
  };

  return {
    show(data: BoardData) {
      const run = ++token;
      setField(fields[0], data.title, run, 0);
      data.rows.forEach((row, r) => row.forEach((text, c) => setField(fields[1 + r * 3 + c], text, run, 120 + r * 140 + c * 60)));
    },
  };
}
