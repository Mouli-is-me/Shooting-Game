import { state, $, distance, resetWeapons, saveGame, resetProgress } from "./state.js";
import { playSound, toggleMute } from "./audio.js";
import { initInput } from "./input.js";
import { drawTerrain, drawMinimap, resolveObstacleCollision, pointHitsObstacle, damageObstacle, clearWorld } from "./world.js";
import {
  createPlayer,
  dash,
  spawnEnemy,
  damageEnemy,
  killEnemy,
  updateEnemies,
  spawnBoss,
  updateBoss,
  updateTelegraphs,
  updateHazards,
  shoot,
  throwGrenade,
  explosion,
  spawnPickup,
  collectPickup,
  damagePlayer,
  newMission,
  spawnFloatingText,
  drawEntities,
} from "./entities.js";
import * as ui from "./ui.js";

const canvas = $("canvas");
const ctx = canvas.getContext("2d");
const mapCanvas = $("map");
const mctx = mapCanvas.getContext("2d");

function updateTouchMode() {
  state.isTouchMode = navigator.maxTouchPoints > 0 || "ontouchstart" in window || window.innerWidth <= 900;
  document.body.classList.toggle("touch-mode", state.isTouchMode);
  document.body.classList.toggle("twin-stick", state.twinStick);
  const btn = $("aimModeBtn");
  if (btn) btn.textContent = `MOBILE AIM: ${state.twinStick ? "TWIN-STICK" : "AUTO"}`;
}

function resize() {
  state.W = window.innerWidth;
  state.H = window.innerHeight;
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = state.W * state.dpr;
  canvas.height = state.H * state.dpr;
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  updateTouchMode();
}

window.addEventListener("resize", resize);
resize();

function selectWeapon(i) {
  if (!state.weapons[i] || !state.weapons[i].unlocked) return;
  state.selected = i;
  state.reloadTimer = 0;
  ui.updateHUD();
}

function cycleWeapon() {
  const unlocked = state.weapons.map((w, i) => (w.unlocked ? i : -1)).filter((i) => i !== -1);
  if (unlocked.length <= 1) return;
  const pos = unlocked.indexOf(state.selected);
  selectWeapon(unlocked[(pos + 1) % unlocked.length]);
}

function reload() {
  const w = state.weapons[state.selected];
  if (!w || state.reloadTimer > 0 || w.ammo === w.mag || w.reserve <= 0) return;
  state.reloadTimer = w.reload;
  playSound("reload");
  ui.notify("RELOADING...");
}

function startGame() {
  $("startScreen").classList.add("hidden");
  $("gameOver").classList.add("hidden");

  createPlayer();
  resetWeapons();
  clearWorld();

  state.enemies = [];
  state.bullets = [];
  state.enemyBullets = [];
  state.grenadesList = [];
  state.particles = [];
  state.pickups = [];
  state.floatingTexts = [];
  state.telegraphs = [];
  state.damageIndicators = [];
  state.recoilOffset = 0;
  state.runStats = { shotsFired: 0, shotsHit: 0, crits: 0, damageDealt: 0 };
  state.boss = null;

  state.wave = 1;
  state.kills = 0;
  state.waveTarget = 8;
  state.waveKills = 0;
  state.grenades = 3;
  state.elapsed = 0;
  state.selected = 0;
  state.powers = { rapid: 0, double: 0, speed: 0 };

  state.running = true;
  state.paused = false;
  state.dead = false;

  newMission(ui);
  ui.announceWave(1);
  ui.updateHUD();
}

function nextWave() {
  state.wave++;
  if (state.wave > state.bestWave) state.bestWave = state.wave;
  state.waveKills = 0;
  state.waveTarget = 8 + state.wave * 3;
  ui.announceWave(state.wave);
  if (state.wave % 5 === 0) spawnBoss(ui);
  saveGame();
}

function update(dt) {
  if (!state.running || state.paused || state.dead) return;

  state.elapsed += dt;
  state.saveTimer += dt;
  if (state.saveTimer > 15) {
    saveGame();
    state.saveTimer = 0;
  }

  state.shootTimer = Math.max(0, state.shootTimer - dt);
  if (state.reloadTimer > 0) {
    state.reloadTimer -= dt;
    if (state.reloadTimer <= 0) {
      const w = state.weapons[state.selected];
      const amount = Math.min(w.mag - w.ammo, w.reserve);
      w.ammo += amount;
      w.reserve -= amount;
    }
  }

  const p = state.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);

  for (const key in state.powers) {
    state.powers[key] = Math.max(0, state.powers[key] - dt);
  }
  if (state.powers.rapid <= 0 && state.powers.double <= 0 && state.powers.speed <= 0) {
    $("powerHUD").classList.remove("show");
  }

  state.hitMarkerTimer = Math.max(0, state.hitMarkerTimer - dt);
  state.recoilOffset = Math.max(0, state.recoilOffset - dt * 32);
  for (let i = state.damageIndicators.length - 1; i >= 0; i--) {
    state.damageIndicators[i].life -= dt;
    if (state.damageIndicators[i].life <= 0) state.damageIndicators.splice(i, 1);
  }
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  // Movement & Dash
  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
    p.x += p.dashVx * dt;
    p.y += p.dashVy * dt;
  } else {
    let dx = 0;
    let dy = 0;
    if (state.keys.KeyW || state.keys.ArrowUp) dy--;
    if (state.keys.KeyS || state.keys.ArrowDown) dy++;
    if (state.keys.KeyA || state.keys.ArrowLeft) dx--;
    if (state.keys.KeyD || state.keys.ArrowRight) dx++;
    dx += state.movement.x;
    dy += state.movement.y;

    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const spd = p.speed * (state.powers.speed > 0 ? 1.45 : 1);
      p.x += (dx / len) * spd * dt;
      p.y += (dy / len) * spd * dt;
    }
  }
  resolveObstacleCollision(p, p.radius);

  // Aiming (PC mouse, Mobile Twin-Stick, Canvas Touch-Aim, or Auto-Aim)
  if (!state.isTouchMode || state.canvasAimActive) {
    p.angle = Math.atan2(state.mouse.y - state.H / 2, state.mouse.x - state.W / 2);
  } else if (state.twinStick && state.aimStick.active) {
    p.angle = Math.atan2(state.aimStick.y, state.aimStick.x);
  } else {
    const threats = state.boss ? [...state.enemies, state.boss] : state.enemies;
    const target = threats.reduce((best, e) => {
      const d = distance(p, e);
      return d < (best?.d ?? Infinity) ? { e, d } : best;
    }, null);

    if (target) {
      p.angle = Math.atan2(target.e.y - p.y, target.e.x - p.x);
    } else if (Math.hypot(state.movement.x, state.movement.y) > 0.15) {
      p.angle = Math.atan2(state.movement.y, state.movement.x);
    }
  }

  if (state.mouse.down || state.mobileFire) {
    shoot(ui, reload);
  }

  // Spawning
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && state.enemies.length < 18 + state.wave * 2) {
    spawnEnemy();
    state.spawnTimer = Math.max(0.35, 1.4 - state.wave * 0.08);
  }

  const obstacleCallbacks = {
    onBarrelExplode: (cx, cy) => explosion(cx, cy, "#ff713d", ui, true),
    onSupplyDrop: (cx, cy) => {
      const drops = ["health", "armor", "ammo", "coins"];
      spawnPickup(cx, cy, drops[Math.floor(Math.random() * drops.length)]);
      ui.notify("SUPPLY CRATE OPENED");
    },
    onCrateBreak: (cx, cy) => {
      for (let k = 0; k < 8; k++) {
        state.particles.push({
          x: cx,
          y: cy,
          vx: (Math.random() - 0.5) * 160,
          vy: (Math.random() - 0.5) * 160,
          life: 0.3,
          max: 0.3,
          color: "#8a9a9e",
          size: 4,
        });
      }
    },
  };

  // Bullets
  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const b = state.bullets[i];
    b.prevX = b.x;
    b.prevY = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    const hitObs = pointHitsObstacle(b.x, b.y);
    if (b.life <= 0 || hitObs) {
      if (hitObs) {
        damageObstacle(hitObs, b.damage, obstacleCallbacks);
        state.particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.12, max: 0.12, color: "#ffd27d", size: 5 });
      }
      state.bullets.splice(i, 1);
      continue;
    }

    let hit = false;
    for (let j = state.enemies.length - 1; j >= 0; j--) {
      const e = state.enemies[j];
      if (distance(b, e) < e.radius + 4) {
        damageEnemy(e, b.damage, b.angle ?? null, ui, b.isCrit);
        state.runStats.shotsHit++;
        state.hitMarkerTimer = 0.12;
        hit = true;
        if (e.hp <= 0) {
          killEnemy(e, ui);
          state.enemies.splice(j, 1);
        }
        break;
      }
    }

    if (!hit && state.boss && distance(b, state.boss) < state.boss.radius + 4) {
      const dmg = b.isCrit ? b.damage * 1.75 : b.damage;
      if (b.isCrit) state.runStats.crits++;
      state.runStats.shotsHit++;
      state.runStats.damageDealt += dmg;
      state.boss.hp -= dmg;
      spawnFloatingText(state.boss.x, state.boss.y - state.boss.radius - 8, b.isCrit ? `CRIT ${Math.round(dmg)}!` : String(Math.round(dmg)), "#ffcf4d");
      state.hitMarkerTimer = 0.12;
      hit = true;
      if (state.boss.hp <= 0) {
        explosion(state.boss.x, state.boss.y, "#ffcf4d", ui);
        state.coins += state.boss.reward || 200;
        state.boss = null;
        ui.notify("COMMANDER DEFEATED! +220 CREDITS");
      }
    }

    if (hit) state.bullets.splice(i, 1);
  }

  // Enemy Bullets
  for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
    const b = state.enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    const hitObs = pointHitsObstacle(b.x, b.y);
    if (b.life <= 0 || hitObs) {
      if (hitObs) damageObstacle(hitObs, b.damage * 0.5, obstacleCallbacks);
      state.enemyBullets.splice(i, 1);
      continue;
    }
    if (distance(b, p) < p.radius + 4) {
      damagePlayer(b.damage, ui, b.x, b.y);
      state.enemyBullets.splice(i, 1);
    }
  }

  updateEnemies(dt, ui);
  if (state.boss) updateBoss(dt, ui);
  updateTelegraphs(dt, ui);
  updateHazards(dt, ui);

  // Grenades (bounce/stop on obstacle hit)
  for (let i = state.grenadesList.length - 1; i >= 0; i--) {
    const g = state.grenadesList[i];
    const nx = g.x + g.vx * dt;
    const ny = g.y + g.vy * dt;
    if (pointHitsObstacle(nx, ny)) {
      g.vx *= -0.4;
      g.vy *= -0.4;
    } else {
      g.x = nx;
      g.y = ny;
    }
    g.vx *= 0.94;
    g.vy *= 0.94;
    g.fuse -= dt;
    if (g.fuse <= 0) {
      explosion(g.x, g.y, "#ff713d", ui);
      state.grenadesList.splice(i, 1);
    }
  }

  // Pickups
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    pk.life -= dt;
    if (pk.life <= 0) {
      state.pickups.splice(i, 1);
      continue;
    }
    if (distance(pk, p) < p.radius + 14) {
      collectPickup(pk, ui);
      state.pickups.splice(i, 1);
    }
  }

  // Particles & Floating Texts
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.y -= 28 * dt;
    ft.life -= dt;
    if (ft.life <= 0) state.floatingTexts.splice(i, 1);
  }

  if (state.waveKills >= state.waveTarget && !state.boss) {
    nextWave();
  }

  state.shake = Math.max(0, state.shake - dt * 25);
  ui.updateHUD();
}

function draw() {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawTerrain(ctx);
  drawEntities(ctx);
  ctx.restore();
  drawMinimap(mctx);
}

function loop(time) {
  const dt = Math.min((time - state.lastTime) / 1000 || 0, 0.033);
  state.lastTime = time;
  update(dt);
  if (state.player) draw();
  requestAnimationFrame(loop);
}

// Initialize input & expose global handlers for HTML onclicks
initInput(canvas, {
  togglePause: ui.togglePause,
  dash: () => dash(ui),
  reload,
  throwGrenade: () => throwGrenade(ui),
  openShop: ui.openShop,
  openPowerups: ui.openPowerups,
  selectWeapon,
});

Object.assign(window, {
  startGame,
  resetProgress,
  saveGame,
  openShop: ui.openShop,
  closeShop: ui.closeShop,
  buyItem: ui.buyItem,
  buyHQItem: ui.buyHQItem,
  switchHQTab: ui.switchHQTab,
  returnToHQ: ui.returnToHQ,
  openPowerups: ui.openPowerups,
  closePowerups: ui.closePowerups,
  throwGrenade: () => throwGrenade(ui),
  togglePause: ui.togglePause,
  toggleMute,
  toggleAimMode: ui.toggleAimMode,
  reload,
  cycleWeapon,
  dash: () => dash(ui),
});

createPlayer();
resetWeapons();
ui.refreshHQ();
ui.updateHUD();
requestAnimationFrame(loop);
