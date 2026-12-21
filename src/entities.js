import { state, rand, distance, $ } from "./state.js";
import { playSound, vibrate } from "./audio.js";
import { screenPos } from "./world.js";

export function createPlayer() {
  state.player = {
    x: 0,
    y: 0,
    radius: 17,
    speed: 250,
    health: 100,
    maxHealth: 100,
    armor: 100,
    maxArmor: 100,
    angle: 0,
    invulnerable: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashVx: 0,
    dashVy: 0,
  };
}

export function dash(ui) {
  if (!state.running || state.paused || state.dead) return;
  const p = state.player;
  if (p.dashCooldown > 0 || p.dashTimer > 0) return;

  let dx = 0;
  let dy = 0;
  if (state.keys.KeyW || state.keys.ArrowUp) dy--;
  if (state.keys.KeyS || state.keys.ArrowDown) dy++;
  if (state.keys.KeyA || state.keys.ArrowLeft) dx--;
  if (state.keys.KeyD || state.keys.ArrowRight) dx++;
  dx += state.movement.x;
  dy += state.movement.y;

  const len = Math.hypot(dx, dy);
  const angle = len > 0.1 ? Math.atan2(dy, dx) : p.angle;

  p.dashVx = Math.cos(angle) * 680;
  p.dashVy = Math.sin(angle) * 680;
  p.dashTimer = 0.16;
  p.dashCooldown = 1.4;
  p.invulnerable = Math.max(p.invulnerable, 0.22);

  playSound("dash");
  vibrate(15);

  for (let i = 0; i < 8; i++) {
    state.particles.push({
      x: p.x,
      y: p.y,
      vx: rand(-80, 80),
      vy: rand(-80, 80),
      life: 0.25,
      max: 0.25,
      color: "#65c9ff",
      size: 6,
    });
  }

  const dashBtn = $("mobileDash");
  if (dashBtn) dashBtn.classList.add("cooldown");
  if (ui) ui.updateHUD();
}

export function spawnFloatingText(x, y, text, color = "#fff") {
  state.floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 0.65,
    max: 0.65,
  });
}

export function spawnEnemy() {
  const angle = rand(0, Math.PI * 2);
  const dist = Math.max(state.W, state.H) * 0.6 + 100;
  const r = Math.random();
  let type = "soldier";
  if (r > 0.78) type = "heavy";
  else if (r > 0.56) type = "scout";
  else if (r > 0.42 && state.wave >= 2) type = "sniper";

  const hpScale = 1 + state.wave * 0.14;
  state.enemies.push({
    x: state.player.x + Math.cos(angle) * dist,
    y: state.player.y + Math.sin(angle) * dist,
    type,
    radius: type === "heavy" ? 22 : 16,
    hp: (type === "heavy" ? 130 : type === "scout" ? 42 : type === "sniper" ? 50 : 65) * hpScale,
    maxHp: (type === "heavy" ? 130 : type === "scout" ? 42 : type === "sniper" ? 50 : 65) * hpScale,
    speed: type === "heavy" ? 85 : type === "scout" ? 165 : type === "sniper" ? 105 : 120,
    damage: type === "heavy" ? 18 : 10,
    shootTimer: rand(0.8, 2.2),
  });
}

export function killEnemy(e, ui) {
  state.kills++;
  state.totalKills++;
  state.waveKills++;
  state.combo++;
  state.comboTimer = 3.5;
  const bonus = state.combo >= 3 ? Math.min(state.combo * 2, 20) : 0;
  state.coins += (e.type === "heavy" ? 25 : 12) + bonus;
  gainXP(e.type === "heavy" ? 35 : 18, ui);
  updateMission("kills", 1, ui);

  if (state.combo >= 5 && ui && state.combo % 5 === 0) {
    ui.notify(`${state.combo}x KILLSTREAK! +${bonus} CR`);
  }

  if (Math.random() < 0.25) spawnPickup(e.x, e.y);

  for (let i = 0; i < 10; i++) {
    state.particles.push({
      x: e.x,
      y: e.y,
      vx: rand(-150, 150),
      vy: rand(-150, 150),
      life: 0.4,
      max: 0.4,
      color: "#ff642e",
      size: rand(3, 7),
    });
  }
}

export function spawnBoss(ui) {
  const angle = rand(0, Math.PI * 2);
  state.boss = {
    x: state.player.x + Math.cos(angle) * 520,
    y: state.player.y + Math.sin(angle) * 520,
    radius: 36,
    hp: 900 + state.wave * 180,
    maxHp: 900 + state.wave * 180,
    speed: 90,
    shootTimer: 1.5,
  };
  $("bossUI").style.display = "block";
  playSound("boss");
  if (ui) ui.notify("ARMORED COMMANDER INBOUND!");
}

export function updateBoss(dt, ui) {
  const b = state.boss;
  if (!b) return;

  const phase2 = b.hp < b.maxHp * 0.5;
  const a = Math.atan2(state.player.y - b.y, state.player.x - b.x);
  b.x += Math.cos(a) * b.speed * (phase2 ? 1.35 : 1) * dt;
  b.y += Math.sin(a) * b.speed * (phase2 ? 1.35 : 1) * dt;

  b.shootTimer -= dt;
  if (b.shootTimer <= 0) {
    b.shootTimer = phase2 ? 0.95 : 1.4;
    const spreadCount = phase2 ? 3 : 2;
    for (let i = -spreadCount; i <= spreadCount; i++) {
      const ang = a + i * 0.16;
      state.enemyBullets.push({
        x: b.x,
        y: b.y,
        vx: Math.cos(ang) * (phase2 ? 480 : 420),
        vy: Math.sin(ang) * (phase2 ? 480 : 420),
        damage: phase2 ? 18 : 14,
        life: 2.5,
      });
    }
  }

  if (distance(b, state.player) < b.radius + state.player.radius) {
    damagePlayer(20, ui);
  }
}

export function shoot(ui, reloadFn) {
  if (!state.running || state.paused || state.dead) return;
  if (state.shootTimer > 0 || state.reloadTimer > 0) return;

  const w = state.weapons[state.selected];
  if (w.ammo <= 0) {
    reloadFn();
    return;
  }

  w.ammo--;
  let rate = w.rate;
  let damage = w.damage;
  if (state.powers.rapid > 0) rate *= 0.4;
  if (state.powers.double > 0) damage *= 2;
  state.shootTimer = rate;

  let spread = w.spread;
  if (state.attachments.scope) spread *= 0.65;

  for (let i = 0; i < w.pellets; i++) {
    const a = state.player.angle + rand(-spread, spread);
    state.bullets.push({
      x: state.player.x + Math.cos(a) * 30,
      y: state.player.y + Math.sin(a) * 30,
      vx: Math.cos(a) * w.speed,
      vy: Math.sin(a) * w.speed,
      damage,
      life: 1.7,
    });
  }

  state.particles.push({
    x: state.player.x + Math.cos(state.player.angle) * 40,
    y: state.player.y + Math.sin(state.player.angle) * 40,
    vx: 0,
    vy: 0,
    life: 0.09,
    max: 0.09,
    color: "#ffd28b",
    size: 16,
  });

  state.shake = Math.max(state.shake, state.attachments.silencer ? 1 : 2);
  playSound(w.sfx || "shoot");
  if (ui) ui.updateHUD();
}

export function throwGrenade(ui) {
  if (!state.running || state.paused || state.dead) return;
  if (state.grenades <= 0) {
    if (ui) ui.notify("NO GRENADES LEFT");
    return;
  }
  state.grenades--;
  const a = state.player.angle;
  state.grenadesList.push({
    x: state.player.x,
    y: state.player.y,
    vx: Math.cos(a) * 420,
    vy: Math.sin(a) * 420,
    fuse: 1.1,
  });
  if (ui) ui.updateHUD();
}

export function explosion(x, y, color = "#ff713d", ui) {
  state.shake = Math.max(state.shake, 11);
  playSound("explosion");
  vibrate(40);

  for (let i = 0; i < 24; i++) {
    const a = rand(0, Math.PI * 2);
    const sp = rand(80, 290);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.45,
      max: 0.45,
      color,
      size: rand(4, 10),
    });
  }

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (distance({ x, y }, e) < 150) {
      e.hp -= 120;
      spawnFloatingText(e.x, e.y - 18, "120", "#ff9e5e");
      if (e.hp <= 0) {
        killEnemy(e, ui);
        state.enemies.splice(i, 1);
      }
    }
  }

  if (state.boss && distance({ x, y }, state.boss) < 170) {
    state.boss.hp -= 120;
    spawnFloatingText(state.boss.x, state.boss.y - 30, "120", "#ff9e5e");
  }
}

export function spawnPickup(x, y) {
  const types = ["health", "armor", "ammo", "coins", "rapid", "double", "speed"];
  const type = types[Math.floor(Math.random() * types.length)];
  state.pickups.push({ x, y, type, life: 18 });
}

export function collectPickup(p, ui) {
  playSound("pickup");
  if (p.type === "health") {
    state.player.health = Math.min(state.player.maxHealth, state.player.health + 30);
    if (ui) ui.notify("+30 HEALTH");
  } else if (p.type === "armor") {
    state.player.armor = Math.min(state.player.maxArmor, state.player.armor + 35);
    if (ui) ui.notify("+35 ARMOR");
  } else if (p.type === "ammo") {
    state.weapons[state.selected].reserve += state.weapons[state.selected].mag;
    if (ui) ui.notify("AMMO RESUPPLY");
  } else if (p.type === "coins") {
    state.coins += 35;
    if (ui) ui.notify("+35 CREDITS");
  } else if (p.type === "rapid") {
    state.powers.rapid = 10;
    if (ui) ui.showPower("RAPID FIRE ACTIVE");
  } else if (p.type === "double") {
    state.powers.double = 10;
    if (ui) ui.showPower("DOUBLE DAMAGE ACTIVE");
  } else if (p.type === "speed") {
    state.powers.speed = 10;
    if (ui) ui.showPower("SPEED BOOST ACTIVE");
  }
  updateMission("pickups", 1, ui);
}

export function gainXP(amount, ui) {
  state.xp += amount;
  const need = state.level * 120;
  if (state.xp >= need) {
    state.xp -= need;
    state.level++;
    state.coins += 50;
    playSound("levelup");
    if (ui) ui.notify(`LEVEL ${state.level} REACHED! +50 CREDITS`);
  }
}

export function damagePlayer(amount, ui) {
  const p = state.player;
  if (p.invulnerable > 0 || state.dead) return;
  p.invulnerable = 0.35;
  state.shake = Math.max(state.shake, 7);
  playSound("hit");
  vibrate(25);

  if (p.armor > 0) {
    const absorb = Math.min(p.armor, amount * 0.7);
    p.armor -= absorb;
    amount -= absorb;
  }

  p.health -= amount;
  if (p.health <= 0) {
    p.health = 0;
    if (ui) ui.endGame();
  }
  if (ui) ui.updateHUD();
}

export function newMission(ui) {
  const list = [
    { type: "kills", target: 10 + state.wave * 2, reward: 60, text: "ELIMINATE HOSTILES" },
    { type: "pickups", target: 4, reward: 50, text: "COLLECT SUPPLIES" },
  ];
  const m = list[Math.floor(Math.random() * list.length)];
  state.mission = { ...m, progress: 0 };
  if (ui) ui.updateHUD();
}

export function updateMission(type, amount, ui) {
  if (state.mission.type !== type) return;
  state.mission.progress += amount;
  if (state.mission.progress >= state.mission.target) {
    state.coins += state.mission.reward;
    if (ui) ui.notify(`CONTRACT COMPLETE! +${state.mission.reward} CREDITS`);
    newMission(ui);
  }
}

export function drawEntities(ctx) {
  // Pickups with glowing aura & icon badge
  const pickupMeta = {
    health: { color: "#82d875", icon: "+" },
    armor: { color: "#63b9e7", icon: "🛡" },
    ammo: { color: "#e9bd65", icon: "●" },
    coins: { color: "#ffd24d", icon: "$" },
    rapid: { color: "#ff9e5e", icon: "⚡" },
    double: { color: "#ff5b40", icon: "2×" },
    speed: { color: "#65c9ff", icon: "»" },
  };
  const pulse = Math.sin(state.elapsed * 6) * 2;
  for (const p of state.pickups) {
    const pos = screenPos(p.x, p.y);
    const meta = pickupMeta[p.type] || { color: "#d4a8ff", icon: "★" };
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 15 + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#08100f";
    ctx.font = "700 10px Orbitron";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(meta.icon, pos.x, pos.y + 0.5);
  }
  ctx.textBaseline = "alphabetic";

  // Enemies (distinct tactical silhouettes per archetype)
  for (const e of state.enemies) {
    const pos = screenPos(e.x, e.y);
    const ea = Math.atan2(state.player.y - e.y, state.player.x - e.x);

    // Sniper laser-sight telegraph
    if (e.type === "sniper" && e.shootTimer < 0.7 && distance(e, state.player) < 520) {
      const pPos = screenPos(state.player.x, state.player.y);
      ctx.strokeStyle = `rgba(255,77,77,${0.35 + Math.abs(Math.sin(state.elapsed * 18)) * 0.4})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(pPos.x, pPos.y);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ea);

    // Ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(-2, 4, e.radius, e.radius * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    if (e.type === "scout") {
      // Sleek fast chevron
      ctx.fillStyle = "#e39b3b";
      ctx.beginPath();
      ctx.moveTo(e.radius + 3, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.45, 0);
      ctx.lineTo(-e.radius, e.radius * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ffd98a";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (e.type === "heavy") {
      // Broad-shouldered juggernaut with shield trim
      ctx.fillStyle = "#5a221d";
      ctx.fillRect(-e.radius * 0.7, -e.radius, e.radius * 1.4, e.radius * 2);
      ctx.fillStyle = "#b94a3e";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ff9e5e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 1, -0.8, 0.8);
      ctx.stroke();
      ctx.fillStyle = "#222";
      ctx.fillRect(6, -5, 16, 10);
    } else if (e.type === "sniper") {
      // Hooded/scoped marksman
      ctx.fillStyle = "#4d2f85";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9d6bff";
      ctx.beginPath();
      ctx.arc(2, 0, e.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1b1b1f";
      ctx.fillRect(6, -2.5, 22, 5);
      ctx.fillStyle = "#ff4d4d";
      ctx.fillRect(24, -1.5, 3, 3);
    } else {
      // Standard armored soldier
      ctx.fillStyle = "#6e2a23";
      ctx.fillRect(-7, -e.radius + 1, 14, (e.radius - 1) * 2);
      ctx.fillStyle = "#d65242";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#222";
      ctx.fillRect(6, -3, 14, 6);
    }
    ctx.restore();

    ctx.fillStyle = "#00000099";
    ctx.fillRect(pos.x - 18, pos.y - e.radius - 12, 36, 4);
    ctx.fillStyle = e.type === "sniper" ? "#b78cff" : e.type === "scout" ? "#ffbe55" : "#ff5b40";
    ctx.fillRect(pos.x - 18, pos.y - e.radius - 12, 36 * Math.max(0, e.hp / e.maxHp), 4);
  }

  // Boss (multi-layered Armored Commander with rotating shield ring)
  if (state.boss) {
    const b = state.boss;
    const pos = screenPos(b.x, b.y);
    const ba = Math.atan2(state.player.y - b.y, state.player.x - b.x);
    const phase2 = b.hp < b.maxHp * 0.5;

    ctx.save();
    ctx.translate(pos.x, pos.y);

    if (phase2) {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = "#ff3b30";
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 14 + pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Rotating outer shield ring
    ctx.save();
    ctx.rotate(state.elapsed * (phase2 ? 2.2 : 1.1));
    ctx.strokeStyle = phase2 ? "#ff4d4d" : "#ffcf4d";
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, b.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Hull & turret
    ctx.rotate(ba);
    ctx.fillStyle = phase2 ? "#7a1010" : "#5e1818";
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = phase2 ? "#ff642e" : "#ffcf4d";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#1c1c20";
    ctx.fillRect(8, -12, 28, 7);
    ctx.fillRect(8, 5, 28, 7);

    ctx.fillStyle = phase2 ? "#ff3b30" : "#ffcf4d";
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Bullets
  ctx.fillStyle = "#ffd27d";
  for (const b of state.bullets) {
    const pos = screenPos(b.x, b.y);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#ff5353";
  for (const b of state.enemyBullets) {
    const pos = screenPos(b.x, b.y);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grenades
  ctx.fillStyle = "#9fd78c";
  for (const g of state.grenadesList) {
    const pos = screenPos(g.x, g.y);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Particles
  for (const pt of state.particles) {
    const pos = screenPos(pt.x, pt.y);
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Player (detailed top-down tactical operator)
  const pl = state.player;
  const pPos = screenPos(pl.x, pl.y);
  ctx.save();
  ctx.translate(pPos.x, pPos.y);
  ctx.rotate(pl.angle);

  // Dash glow aura
  if (pl.dashTimer > 0) {
    ctx.fillStyle = "rgba(101,201,255,0.28)";
    ctx.beginPath();
    ctx.arc(-8, 0, pl.radius + 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(-2, 4, pl.radius, pl.radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tactical shoulders / vest
  ctx.fillStyle = pl.invulnerable > 0 ? "#ffffff" : "#2f5732";
  ctx.fillRect(-8, -pl.radius + 1, 16, (pl.radius - 1) * 2);

  // Weapon barrel & muzzle flash
  ctx.fillStyle = "#1c2224";
  ctx.fillRect(6, -3.5, 22, 7);
  ctx.fillStyle = "#6c828a";
  ctx.fillRect(10, -2, 8, 4);
  if (state.shootTimer > 0.06) {
    ctx.fillStyle = "#ffd27d";
    ctx.beginPath();
    ctx.arc(30, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helmet & visor
  ctx.fillStyle = pl.dashTimer > 0 ? "#65c9ff" : pl.invulnerable > 0 ? "#ffffff" : "#8de070";
  ctx.beginPath();
  ctx.arc(0, 0, pl.radius * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0e1d1f";
  ctx.fillRect(4, -5, 5, 10);
  ctx.restore();

  // Reload progress ring around player
  if (state.reloadTimer > 0 && state.weapons[state.selected]) {
    const w = state.weapons[state.selected];
    const progress = 1 - state.reloadTimer / w.reload;
    ctx.strokeStyle = "#e9bd65";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pPos.x, pPos.y, pl.radius + 9, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
  }

  // Floating Damage Numbers
  ctx.font = "700 13px Orbitron";
  ctx.textAlign = "center";
  for (const ft of state.floatingTexts) {
    const pos = screenPos(ft.x, ft.y);
    ctx.globalAlpha = Math.max(0, ft.life / ft.max);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, pos.x, pos.y);
  }
  ctx.globalAlpha = 1;

  // Custom Crosshair & Hit-Marker (PC)
  if (!state.isTouchMode && state.running && !state.paused && !state.dead) {
    const mx = state.mouse.x;
    const my = state.mouse.y;
    const gap = 6 + (state.shootTimer > 0 ? 5 : 0);
    ctx.strokeStyle = "#ffffffcc";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mx - gap - 6, my); ctx.lineTo(mx - gap, my);
    ctx.moveTo(mx + gap, my); ctx.lineTo(mx + gap + 6, my);
    ctx.moveTo(mx, my - gap - 6); ctx.lineTo(mx, my - gap);
    ctx.moveTo(mx, my + gap); ctx.lineTo(mx, my + gap + 6);
    ctx.stroke();

    if (state.hitMarkerTimer > 0) {
      ctx.strokeStyle = "#ffcf4d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my - 8); ctx.lineTo(mx - 3, my - 3);
      ctx.moveTo(mx + 8, my - 8); ctx.lineTo(mx + 3, my - 3);
      ctx.moveTo(mx - 8, my + 8); ctx.lineTo(mx - 3, my + 3);
      ctx.moveTo(mx + 8, my + 8); ctx.lineTo(mx + 3, my + 3);
      ctx.stroke();
    }
  }

  // Low-HP pulsing red vignette
  if (pl.health < pl.maxHealth * 0.35 && state.running) {
    const alpha = 0.14 + Math.abs(Math.sin(state.elapsed * 4)) * 0.14;
    const grad = ctx.createRadialGradient(state.W / 2, state.H / 2, state.H * 0.25, state.W / 2, state.H / 2, state.W * 0.65);
    grad.addColorStop(0, "transparent");
    grad.addColorStop(1, `rgba(255,40,40,${alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, state.W, state.H);
  }
}
