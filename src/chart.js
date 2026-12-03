// Epoch chart: the line is the best score so far; dots are every board that was tried.
const W = 300, H = 130, L = 30, B = 20, T = 8;
export function drawChart(el, pts, epochs) {
  const vals = pts.flatMap(p => [p.score, p.best]);
  const lo = Math.max(0, Math.floor(Math.min(...vals) / 5) * 5), hi = Math.max(lo + 10, Math.ceil(Math.max(...vals) / 5) * 5);
  const x = e => L + (e / epochs) * (W - L - 12), y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [lo, (lo + hi) / 2, hi];
  let path = '';
  pts.forEach((p, i) => { path += i ? `H${x(p.epoch)}V${y(p.best)}` : `M${x(0)} ${y(p.best)}`; });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Best score by epoch">`
    + ticks.map(v => `<line x1="${L}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="#7a533033"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')
    + `<text x="${L}" y="${H - 4}">0</text><text x="${W - 8}" y="${H - 4}" text-anchor="end">epoch ${epochs}</text>`
    + pts.filter(p => !p.kept).map(p => `<circle cx="${x(p.epoch)}" cy="${y(p.score)}" r="2.5" fill="none" stroke="#7a5330"/>`).join('')
    + `<path d="${path}" fill="none" stroke="#8c3b22" stroke-width="2"/>`
    + pts.filter(p => p.kept).map(p => `<circle cx="${x(p.epoch)}" cy="${y(p.score)}" r="4" fill="#8c3b22" stroke="#f6eacb" stroke-width="2"/>`).join('')
    + pts.map(p => `<circle cx="${x(p.epoch)}" cy="${y(p.score)}" r="9" fill="transparent"><title>Epoch ${p.epoch}: ${p.change}, score ${p.score.toFixed(1)}${p.kept ? ', kept' : ', dropped'}</title></circle>`).join('')
    + '</svg><p class="key"><b></b> kept <i></i> dropped</p>';
}
