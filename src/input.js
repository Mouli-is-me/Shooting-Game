import { state, $ } from "./state.js";

export function initInput(canvas, actions) {
  window.addEventListener("keydown", (e) => {
    state.keys[e.code] = true;

    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.repeat) return;

    if (e.code === "Escape") actions.togglePause();
    if (e.code === "Space") actions.dash();
    if (e.code === "KeyR") actions.reload();
    if (e.code === "KeyG") actions.throwGrenade();
    if (e.code === "KeyB") actions.openShop();
    if (e.code === "KeyP") actions.openPowerups();

    if (e.code.startsWith("Digit")) {
      actions.selectWeapon(Number(e.code.slice(5)) - 1);
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) state.mouse.down = true;
  });

  window.addEventListener("mouseup", () => {
    state.mouse.down = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!state.running || state.paused || state.dead) return;
      e.preventDefault();
      const unlocked = state.weapons.map((w, i) => (w.unlocked ? i : -1)).filter((i) => i !== -1);
      if (unlocked.length <= 1) return;
      const pos = unlocked.indexOf(state.selected);
      const dir = e.deltaY > 0 ? 1 : -1;
      actions.selectWeapon(unlocked[(pos + dir + unlocked.length) % unlocked.length]);
    },
    { passive: false }
  );

  /* =========================================
     MULTI-TOUCH MOBILE CONTROLS
  ========================================= */

  const joystick = $("joystick");
  const stick = $("stick");
  const aimJoystick = $("aimJoystick");
  const aimStickEl = $("aimStick");
  const fireButton = $("fireButton");

  let joystickPointerId = null;
  let aimPointerId = null;
  let firePointerId = null;
  let canvasAimPointerId = null;

  function updateJoystick(e) {
    const r = joystick.getBoundingClientRect();
    let x = e.clientX - r.left - r.width / 2;
    let y = e.clientY - r.top - r.height / 2;
    const len = Math.hypot(x, y);
    if (len > 37) {
      x = (x / len) * 37;
      y = (y / len) * 37;
    }
    state.movement.x = x / 37;
    state.movement.y = y / 37;
    stick.style.transform = `translate(${x}px,${y}px)`;
  }

  joystick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (joystickPointerId !== null) return;
    joystickPointerId = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
    updateJoystick(e);
  });

  joystick.addEventListener("pointermove", (e) => {
    if (e.pointerId === joystickPointerId) updateJoystick(e);
  });

  function resetJoystick(e) {
    if (e && joystickPointerId !== null && e.pointerId !== joystickPointerId) return;
    joystickPointerId = null;
    state.movement = { x: 0, y: 0 };
    stick.style.transform = "";
  }

  joystick.addEventListener("pointerup", resetJoystick);
  joystick.addEventListener("pointercancel", resetJoystick);

  /* TWIN-STICK AIM JOYSTICK */
  function updateAimStick(e) {
    const r = aimJoystick.getBoundingClientRect();
    let x = e.clientX - r.left - r.width / 2;
    let y = e.clientY - r.top - r.height / 2;
    const len = Math.hypot(x, y);
    if (len > 37) {
      x = (x / len) * 37;
      y = (y / len) * 37;
    }
    state.aimStick.x = x / 37;
    state.aimStick.y = y / 37;
    state.aimStick.active = len > 8;
    state.mobileFire = len > 12;
    aimStickEl.style.transform = `translate(${x}px,${y}px)`;
  }

  aimJoystick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (aimPointerId !== null) return;
    aimPointerId = e.pointerId;
    aimJoystick.setPointerCapture(e.pointerId);
    updateAimStick(e);
  });

  aimJoystick.addEventListener("pointermove", (e) => {
    if (e.pointerId === aimPointerId) updateAimStick(e);
  });

  function resetAimStick(e) {
    if (e && aimPointerId !== null && e.pointerId !== aimPointerId) return;
    aimPointerId = null;
    state.aimStick = { x: 0, y: 0, active: false };
    state.mobileFire = false;
    aimStickEl.style.transform = "";
  }

  aimJoystick.addEventListener("pointerup", resetAimStick);
  aimJoystick.addEventListener("pointercancel", resetAimStick);

  /* FIRE BUTTON */
  fireButton.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    firePointerId = e.pointerId;
    fireButton.setPointerCapture(e.pointerId);
    state.mobileFire = true;
  });

  fireButton.addEventListener("pointerup", (e) => {
    if (e.pointerId === firePointerId) {
      firePointerId = null;
      state.mobileFire = false;
    }
  });

  fireButton.addEventListener("pointercancel", (e) => {
    if (e.pointerId === firePointerId) {
      firePointerId = null;
      state.mobileFire = false;
    }
  });

  /* CANVAS TOUCH-TO-AIM */
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") {
      canvasAimPointerId = e.pointerId;
      state.canvasAimActive = true;
      state.mouse.x = e.clientX;
      state.mouse.y = e.clientY;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" && e.pointerId === canvasAimPointerId) {
      state.mouse.x = e.clientX;
      state.mouse.y = e.clientY;
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (e.pointerId === canvasAimPointerId) {
      canvasAimPointerId = null;
      state.canvasAimActive = false;
    }
  });

  canvas.addEventListener("pointercancel", (e) => {
    if (e.pointerId === canvasAimPointerId) {
      canvasAimPointerId = null;
      state.canvasAimActive = false;
    }
  });
}
