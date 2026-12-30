// On-screen controls for touch screens: a joystick to walk and a Use button
// for the desk you are standing at. Mouse and keyboard players never see them.
// The joystick writes into the same `keys` map the keyboard uses, so walking,
// running and collisions work exactly as they do with W A S D.

const R = 46; // how far the knob can travel from the centre, in px

export function initTouch(keys, onUse) {
  if (!window.matchMedia || !matchMedia('(pointer:coarse)').matches) return;
  const hud = document.getElementById('hud');
  const pad = document.createElement('div');
  pad.id = 'stick';
  pad.setAttribute('aria-label', 'Walk: drag the circle');
  pad.innerHTML = '<i></i>';
  const use = document.createElement('button');
  use.id = 'usebtn';
  use.type = 'button';
  use.textContent = 'Use';
  use.title = 'Open the desk you are standing at';
  hud.append(pad, use);

  // The bottom bar wraps onto more rows on narrow screens, so the CSS places
  // these controls above its measured height (--dock) instead of a fixed offset.
  const dock = document.getElementById('dock');
  new ResizeObserver(() => {
    if (dock.offsetHeight) hud.style.setProperty('--dock', dock.offsetHeight + 'px');
  }).observe(dock);

  const knob = pad.firstChild;
  let id = null, cx = 0, cy = 0;
  const set = (dx, dy) => {
    const d = Math.hypot(dx, dy), k = d > R ? R / d : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const t = R * 0.35; // dead zone, so a light touch does not drift
    keys.KeyW = dy < -t; keys.KeyS = dy > t;
    keys.KeyA = dx < -t; keys.KeyD = dx > t;
    keys.ShiftLeft = d >= R * 1.15; // push past the edge to run
  };
  const stop = () => { id = null; set(0, 0); knob.style.transform = ''; };

  pad.addEventListener('pointerdown', (e) => {
    id = e.pointerId; pad.setPointerCapture(id);
    const r = pad.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    set(e.clientX - cx, e.clientY - cy); e.preventDefault();
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); });
  pad.addEventListener('pointerup', (e) => { if (e.pointerId === id) stop(); });
  pad.addEventListener('pointercancel', (e) => { if (e.pointerId === id) stop(); });
  window.addEventListener('blur', stop);
  use.addEventListener('click', () => { stop(); onUse(); });
}
