// Input: keyboard and mouse, read by the world step as a plain command set.
// Arrow keys / WASD pitch and bank, Shift/Ctrl throttle, Space airbrake,
// F flaps, M mute, P pause, Enter confirm. Mouse steers toward the cursor.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 0, mouseY: 0, mouseActive: false,
    pressed: new Set(), // keys pressed since last consume (edge-triggered)
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
        if (!keys.has(e.code)) input.pressed.add(e.code);
        keys.add(e.code);
      });
      window.addEventListener('keyup', (e) => keys.delete(e.code));
      window.addEventListener('blur', () => keys.clear());
      canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        input.mouseX = (e.clientX - rect.left) / rect.width - 0.5;
        input.mouseY = (e.clientY - rect.top) / rect.height - 0.5;
        input.mouseActive = true;
      });
      canvas.addEventListener('mousedown', () => { input.pressed.add('MouseClick'); });
      canvas.addEventListener('mouseleave', () => { input.mouseActive = false; });
    },
    consume(code) {
      const had = input.pressed.has(code);
      input.pressed.delete(code);
      return had;
    },
    endFrame() { input.pressed.clear(); },
  };
  return input;
}

/** Read the held keys (plus mouse) into a steering command for one step. */
export function readCommand(input) {
  const k = input.keys;
  let bank = 0;
  let pitch = 0;
  if (k.has('ArrowLeft') || k.has('KeyA')) bank -= 1;
  if (k.has('ArrowRight') || k.has('KeyD')) bank += 1;
  if (k.has('ArrowUp') || k.has('KeyW')) pitch += 1; // up = nose up, climb
  if (k.has('ArrowDown') || k.has('KeyS')) pitch -= 1;
  if (input.mouseActive && Math.abs(input.mouseX) + Math.abs(input.mouseY) > 0.06) {
    bank = Math.max(-1, Math.min(1, input.mouseX * 2.4));
    pitch = Math.max(-1, Math.min(1, -input.mouseY * 2.0));
  }
  let throttleDelta = 0;
  if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal')) throttleDelta += 1;
  if (k.has('ControlLeft') || k.has('ControlRight') || k.has('Minus')) throttleDelta -= 1;
  return {
    bank, pitch, throttleDelta,
    brake: k.has('Space'),
    flaps: k.has('KeyF'),
  };
}
