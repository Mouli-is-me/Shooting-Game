import { state, rand, distance, $ } from "./state.js";
import { playSound, vibrate } from "./audio.js";
import { screenPos, resolveObstacleCollision, getVisibleChunks } from "./world.js";

export const ENEMY_TYPES = {
  soldier: { radius: 16, hp: 65, speed: 120, damage: 10, credits: 12, xp: 18, flank: 0.25 },
  scout: { radius: 14, hp: 42, speed: 170, damage: 8, credits: 14, xp: 20, flank: 0.78 },
  heavy: { radius: 22, hp: 145, speed: 82, damage: 18, credits: 26, xp: 36, flank: 0 },
  sniper: { radius: 15, hp: 52, speed: 105, damage: 16, credits: 22, xp: 28, flank: 0 },
  shield: { radius: 18, hp: 110, speed: 98, damage: 14, credits: 24, xp: 30, flank: 0 },
  runner: { radius: 14, hp: 40, speed: 195, damage: 0, credits: 18, xp: 24, flank: 0 },
  medic: { radius: 16, hp: 68, speed: 105, damage: 6, credits: 25, xp: 32, flank: -0.4 },
  commander: { radius: 20, hp: 130, speed: 100, damage: 14, credits: 35, xp: 45, flank: 0 },
};

export const BOSS_TYPES = {
  armored_commander: {
    name: "ARMORED COMMANDER",
    radius: 36,
    baseHp: 950,
    hpPerWave: 190,
    speed: 92,
    reward: 220,
  },
};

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
  state.floatingTexts.push({ x, y, text, color, life: 0.65, max: 0.65 });
}

export function spawnEnemy(forceType = null, sx = null, sy = null) {
  const angle = rand(0, Math.PI * 2);
  const dist = Math.max(state.W, state.H) * 0.58 + 90;
  const x = sx ?? state.player.x + Math.cos(angle) * dist;
  const y = sy ?? state.player.y + Math.sin(angle) * dist;

  let type = forceType;
  if (!type) {
    const r = Math.random();
    if (state.wave >= 4 && r > 0.90) type = "commander";
    else if (state.wave >= 3 && r > 0.80) type = "medic";
    else if (state.wave >= 2 && r > 0.70) type = "runner";
    else if (state.wave >= 2 && r > 0.59) type = "shield";
    else if (state.wave >= 2 && r > 0.47) type = "sniper";
    else if (r > 0.30) type = "scout";
    else if (r > 0.16) type = "heavy";
    else type = "soldier";
  }

  const cfg = ENEMY_TYPES[type] || ENEMY_TYPES.soldier;
  const hpScale = 1 + state.wave * 0.13;

  state.enemies.push({
    x,
    y,
    type,
    radius: cfg.radius,
    hp: cfg.hp * hpScale,
    maxHp: cfg.hp * hpScale,
    speed: cfg.speed,
    damage: cfg.damage,
    angle: Math.atan2(state.player.y - y, state.player.x - x),
    flankDir: Math.random() < 0.5 ? 1 : -1,
    shootTimer: rand(0.8, 2.0),
    repositionTimer: 0,
    abilityTimer: rand(1.2, 2.5),
    fuseTimer: -1,
    buffed: false,
    patrolAngle: rand(0, Math.PI * 2),
    patrolTimer: rand(1, 3),
    engaged: sx !== null,
  });
}

export function damageEnemy(e, rawDamage, bulletAngle, ui, isCrit = false) {
  let dmg = rawDamage;
  let blocked = false;
  if (e.type === "shield" && bulletAngle !== null) {
    const incomingAngle = bulletAngle + Math.PI;
    const diff = Math.abs(((incomingAngle - e.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff < 1.15) {
      dmg *= 0.25;
      blocked = true;
      spawnFloatingText(e.x, e.y - e.radius - 16, "SHIELD", "#65c9ff");
    }
  }
  if (!blocked && isCrit) {
    dmg *= 1.75;
    state.runStats.crits++;
    spawnFloatingText(e.x, e.y - e.radius - 18, `CRIT ${Math.round(dmg)}!`, "#ffcf4d");
  } else {
    spawnFloatingText(e.x, e.y - e.radius - 6, String(Math.round(dmg)), "#ffd27d");
  }
  state.runStats.damageDealt += dmg;
  e.hp -= dmg;
  e.engaged = true;
  return dmg;
}

export function killEnemy(e, ui) {
  const cfg = ENEMY_TYPES[e.type] || ENEMY_TYPES.soldier;
  state.kills++;
  state.totalKills++;
  state.waveKills++;
  state.combo++;
  state.comboTimer = 3.5;
  const bonus = state.combo >= 3 ? Math.min(state.combo * 2, 20) : 0;
  state.coins += cfg.credits + bonus;
  gainXP(cfg.xp, ui);
  updateMission("kills", 1, ui);

  if (state.combo >= 5 && ui && state.combo % 5 === 0) {
    ui.notify(`${state.combo}x KILLSTREAK! +${bonus} CR`);
  }

  if (Math.random() < 0.26) spawnPickup(e.x, e.y);

  for (let i = 0; i < 10; i++) {
    state.particles.push({
      x: e.x,
      y: e.y,
      vx: rand(-150, 150),
      vy: rand(-150, 150),
      life: 0.4,
      max: 0.4,
      color: e.type === "runner" ? "#ff9e5e" : "#ff642e",
      size: rand(3, 7),
    });
  }
}

export function updateEnemies(dt, ui) {
  const p = state.player;
  const detectRange = state.attachments.silencer ? 460 : 720;

  // Reset buff flags & apply Commander aura
  for (const e of state.enemies) e.buffed = false;
  for (const cmd of state.enemies) {
    if (cmd.type !== "commander") continue;
    for (const ally of state.enemies) {
      if (ally !== cmd && distance(cmd, ally) < 210) {
        ally.buffed = true;
      }
    }
  }

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    const cfg = ENEMY_TYPES[e.type] || ENEMY_TYPES.soldier;
    const d = distance(e, p);
    const toPlayer = Math.atan2(p.y - e.y, p.x - e.x);

    if (d < detectRange) e.engaged = true;

    // Explosive Runner fuse countdown
    if (e.type === "runner") {
      if (e.fuseTimer < 0 && d < 68) {
        e.fuseTimer = 0.55;
      }
      if (e.fuseTimer >= 0) {
        e.fuseTimer -= dt;
        if (e.fuseTimer <= 0) {
          explosion(e.x, e.y, "#ff5b40", ui, true);
          state.enemies.splice(i, 1);
          continue;
        }
      }
    }

    // Medic healing pulse
    if (e.type === "medic") {
      e.abilityTimer -= dt;
      if (e.abilityTimer <= 0) {
        e.abilityTimer = 2.6;
        let healed = false;
        for (const ally of state.enemies) {
          if (ally !== e && ally.hp < ally.maxHp && distance(e, ally) < 165) {
            ally.hp = Math.min(ally.maxHp, ally.hp + 18);
            spawnFloatingText(ally.x, ally.y - 16, "+18", "#82d875");
            healed = true;
          }
        }
        if (healed) {
          state.particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.35, max: 0.35, color: "#82d875", size: 22 });
        }
      }
    }

    // Movement & AI role logic
    const spd = e.speed * (e.buffed ? 1.25 : 1);
    let moveAngle = toPlayer;
    let shouldMove = true;

    if (!e.engaged) {
      e.patrolTimer -= dt;
      if (e.patrolTimer <= 0) {
        e.patrolAngle = rand(0, Math.PI * 2);
        e.patrolTimer = rand(1.5, 3.2);
      }
      moveAngle = e.patrolAngle;
    } else if (e.type === "sniper") {
      if (e.repositionTimer > 0) {
        e.repositionTimer -= dt;
        moveAngle = toPlayer + Math.PI * 0.65 * e.flankDir;
      } else if (d < 290) {
        moveAngle = toPlayer + Math.PI;
      } else if (d <= 440) {
        shouldMove = false;
      }
    } else if (e.type === "medic") {
      if (d < 240) moveAngle = toPlayer + Math.PI;
      else moveAngle = toPlayer + cfg.flank * e.flankDir;
    } else if (cfg.flank !== 0 && d > 110) {
      moveAngle = toPlayer + cfg.flank * e.flankDir;
    }

    // Separation vector to prevent overcrowding
    let sepX = 0;
    let sepY = 0;
    for (let j = 0; j < state.enemies.length; j++) {
      if (i === j) continue;
      const other = state.enemies[j];
      const dx = e.x - other.x;
      const dy = e.y - other.y;
      const dist = Math.hypot(dx, dy);
      const minDist = e.radius + other.radius + 8;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) / minDist;
        sepX += (dx / dist) * push * 110;
        sepY += (dy / dist) * push * 110;
      }
    }

    if (shouldMove) {
      const vx = Math.cos(moveAngle) * (e.engaged ? spd : spd * 0.4) + sepX;
      const vy = Math.sin(moveAngle) * (e.engaged ? spd : spd * 0.4) + sepY;
      e.x += vx * dt;
      e.y += vy * dt;
      resolveObstacleCollision(e, e.radius);
    }

    e.angle = e.engaged ? toPlayer : moveAngle;

    // Ranged firing for Sniper & Commander
    if (e.engaged && (e.type === "sniper" || e.type === "commander")) {
      e.shootTimer -= dt * (e.buffed ? 1.25 : 1);
      if (e.shootTimer <= 0 && d < 540) {
        if (e.type === "sniper") {
          e.shootTimer = 2.3;
          e.repositionTimer = 0.85;
          state.enemyBullets.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(toPlayer) * 480,
            vy: Math.sin(toPlayer) * 480,
            damage: 15,
            life: 2.0,
          });
        } else {
          e.shootTimer = 1.9;
          for (const off of [-0.14, 0.14]) {
            state.enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(toPlayer + off) * 380,
              vy: Math.sin(toPlayer + off) * 380,
              damage: 11,
              life: 1.8,
            });
          }
        }
      }
    }

    if (e.damage > 0 && d < e.radius + p.radius) {
      damagePlayer(e.damage, ui, e.x, e.y);
    }
  }
}

export function spawnBoss(ui, bossKey = "armored_commander") {
  const cfg = BOSS_TYPES[bossKey] || BOSS_TYPES.armored_commander;
  const angle = rand(0, Math.PI * 2);
  const hp = cfg.baseHp + state.wave * cfg.hpPerWave;
  state.boss = {
    key: bossKey,
    name: cfg.name,
    x: state.player.x + Math.cos(angle) * 520,
    y: state.player.y + Math.sin(angle) * 520,
    radius: cfg.radius,
    hp,
    maxHp: hp,
    speed: cfg.speed,
    reward: cfg.reward,
    shootTimer: 1.4,
    mortarTimer: 4.5,
    summon70: false,
    summon35: false,
    phase2Notified: false,
  };
  $("bossUI").style.display = "block";
  playSound("boss");
  if (ui) ui.notify(`${cfg.name} INBOUND!`);
}

export function updateBoss(dt, ui) {
  const b = state.boss;
  if (!b) return;

  const hpPct = b.hp / b.maxHp;
  const phase2 = hpPct < 0.5;
  if (phase2 && !b.phase2Notified) {
    b.phase2Notified = true;
    playSound("boss");
    if (ui) ui.notify("COMMANDER ENRAGED — PHASE 2!");
  }

  // Summon reinforcements at 70% and 35% HP
  if (!b.summon70 && hpPct <= 0.7) {
    b.summon70 = true;
    spawnEnemy("scout", b.x + 65, b.y);
    spawnEnemy("scout", b.x - 65, b.y);
    if (ui) ui.notify("BOSS SUMMONED ESCORTS!");
  }
  if (!b.summon35 && hpPct <= 0.35) {
    b.summon35 = true;
    spawnEnemy("shield", b.x, b.y + 70);
    spawnEnemy("medic", b.x, b.y - 70);
    if (ui) ui.notify("BOSS CALLED REINFORCEMENTS!");
  }

  const a = Math.atan2(state.player.y - b.y, state.player.x - b.x);
  b.x += Math.cos(a) * b.speed * (phase2 ? 1.35 : 1) * dt;
  b.y += Math.sin(a) * b.speed * (phase2 ? 1.35 : 1) * dt;
  resolveObstacleCollision(b, b.radius);

  // Spread barrage
  b.shootTimer -= dt;
  if (b.shootTimer <= 0) {
    b.shootTimer = phase2 ? 0.95 : 1.45;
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

  // Telegraphed AoE Mortar strikes
  b.mortarTimer -= dt;
  if (b.mortarTimer <= 0) {
    b.mortarTimer = phase2 ? 3.2 : 4.8;
    const count = phase2 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      state.telegraphs.push({
        x: state.player.x + rand(-110, 110),
        y: state.player.y + rand(-110, 110),
        radius: 75,
        timer: 1.15,
        maxTimer: 1.15,
        damage: 26,
      });
    }
  }

  if (distance(b, state.player) < b.radius + state.player.radius) {
    damagePlayer(20, ui, b.x, b.y);
  }
}

export function updateTelegraphs(dt, ui) {
  for (let i = state.telegraphs.length - 1; i >= 0; i--) {
    const t = state.telegraphs[i];
    t.timer -= dt;
    if (t.timer <= 0) {
      playSound("explosion");
      state.shake = Math.max(state.shake, 8);
      for (let k = 0; k < 14; k++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(60, 200);
        state.particles.push({
          x: t.x,
          y: t.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.35,
          max: 0.35,
          color: "#ff4d4d",
          size: rand(4, 8),
        });
      }
      if (distance(t, state.player) < t.radius + state.player.radius * 0.5) {
        damagePlayer(t.damage, ui, t.x, t.y);
      }
      state.telegraphs.splice(i, 1);
    }
  }
}

export function updateHazards(dt, ui) {
  const p = state.player;
  const list = getVisibleChunks();
  for (const chunk of list) {
    for (const hz of chunk.hazards) {
      if (hz.exploded) continue;
      if (hz.kind === "electric") {
        hz.tickTimer = Math.max(0, hz.tickTimer - dt);
        if (hz.tickTimer <= 0 && distance(hz, p) < hz.radius + p.radius * 0.5) {
          hz.tickTimer = 0.65;
          damagePlayer(8, ui, hz.x, hz.y);
          spawnFloatingText(p.x, p.y - 24, "SHOCK", "#65c9ff");
        }
      } else {
        // Mine
        if (!hz.armed) {
          const triggeredByPlayer = distance(hz, p) < hz.triggerRadius + p.radius;
          const triggeredByEnemy = state.enemies.some((e) => distance(hz, e) < hz.triggerRadius + e.radius);
          if (triggeredByPlayer || triggeredByEnemy) {
            hz.armed = true;
            playSound("hit");
          }
        } else {
          hz.fuse -= dt;
          if (hz.fuse <= 0) {
            hz.exploded = true;
            explosion(hz.x, hz.y, "#ff5b40", ui, true);
          }
        }
      }
    }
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
  if (state.attachments.laser) spread *= 0.75;

  const recoilGain = (w.recoil || 4) * (state.attachments.grip ? 0.6 : 1);
  state.recoilOffset = Math.min(22, state.recoilOffset + recoilGain);
  state.runStats.shotsFired++;

  for (let i = 0; i < w.pellets; i++) {
    const a = state.player.angle + rand(-spread, spread);
    const sx = state.player.x + Math.cos(a) * 30;
    const sy = state.player.y + Math.sin(a) * 30;
    const isCrit = Math.random() < (w.crit || 0.1);
    state.bullets.push({
      x: sx,
      y: sy,
      prevX: sx,
      prevY: sy,
      vx: Math.cos(a) * w.speed,
      vy: Math.sin(a) * w.speed,
      angle: a,
      damage,
      isCrit,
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

export function explosion(x, y, color = "#ff713d", ui, hurtPlayer = false) {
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

  if (hurtPlayer && distance({ x, y }, state.player) < 130) {
    damagePlayer(28, ui, x, y);
  }
}

export function spawnPickup(x, y, forcedType = null) {
  const types = ["health", "armor", "ammo", "coins", "rapid", "double", "speed"];
  const type = forcedType || types[Math.floor(Math.random() * types.length)];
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

export function damagePlayer(amount, ui, srcX = null, srcY = null) {
  const p = state.player;
  if (p.invulnerable > 0 || state.dead) return;
  p.invulnerable = 0.35;
  state.shake = Math.max(state.shake, 7);
  playSound("hit");
  vibrate(25);

  if (srcX !== null && srcY !== null) {
    state.damageIndicators.push({
      angle: Math.atan2(srcY - p.y, srcX - p.x),
      life: 0.45,
      max: 0.45,
    });
  }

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
  // Telegraphed AoE ground warnings
  for (const t of state.telegraphs) {
    const pos = screenPos(t.x, t.y);
    const prog = 1 - t.timer / t.maxTimer;
    ctx.fillStyle = "rgba(255,59,48,0.16)";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, t.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ff3b30";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,59,48,0.32)";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, t.radius * prog, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pickups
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

  // Enemies
  for (const e of state.enemies) {
    const pos = screenPos(e.x, e.y);

    if (e.type === "sniper" && e.engaged && e.shootTimer < 0.7 && distance(e, state.player) < 540) {
      const pPos = screenPos(state.player.x, state.player.y);
      ctx.strokeStyle = `rgba(255,77,77,${0.35 + Math.abs(Math.sin(state.elapsed * 18)) * 0.4})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(pPos.x, pPos.y);
      ctx.stroke();
    }

    if (e.type === "commander") {
      ctx.strokeStyle = "rgba(233,189,101,0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 60, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (e.type === "runner" && e.fuseTimer >= 0) {
      ctx.strokeStyle = "#ff3b30";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 38 * (1 - e.fuseTimer / 0.55) + 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(e.angle);

    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(-2, 4, e.radius, e.radius * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    if (e.type === "scout") {
      ctx.fillStyle = "#e39b3b";
      ctx.beginPath();
      ctx.moveTo(e.radius + 3, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.45, 0);
      ctx.lineTo(-e.radius, e.radius * 0.85);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === "heavy") {
      ctx.fillStyle = "#5a221d";
      ctx.fillRect(-e.radius * 0.7, -e.radius, e.radius * 1.4, e.radius * 2);
      ctx.fillStyle = "#b94a3e";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#222";
      ctx.fillRect(6, -5, 16, 10);
    } else if (e.type === "sniper") {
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
    } else if (e.type === "shield") {
      ctx.fillStyle = "#2d5a7b";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#65c9ff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 3, -1.1, 1.1);
      ctx.stroke();
    } else if (e.type === "runner") {
      ctx.fillStyle = "#ff5b40";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd24d";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === "medic") {
      ctx.fillStyle = "#2e6b43";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#82d875";
      ctx.fillRect(-2.5, -7, 5, 14);
      ctx.fillRect(-7, -2.5, 14, 5);
    } else if (e.type === "commander") {
      ctx.fillStyle = "#7a5318";
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffcf4d";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "#222";
      ctx.fillRect(6, -4, 18, 8);
    } else {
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
    ctx.fillStyle = e.buffed ? "#ffcf4d" : "#ff5b40";
    ctx.fillRect(pos.x - 18, pos.y - e.radius - 12, 36 * Math.max(0, e.hp / e.maxHp), 4);
  }

  // Boss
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
    ctx.save();
    ctx.rotate(state.elapsed * (phase2 ? 2.2 : 1.1));
    ctx.strokeStyle = phase2 ? "#ff4d4d" : "#ffcf4d";
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, b.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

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

  // Bullet tracers
  for (const b of state.bullets) {
    const pos = screenPos(b.x, b.y);
    const prev = screenPos(b.prevX ?? b.x, b.prevY ?? b.y);
    ctx.strokeStyle = b.isCrit ? "#ffcf4d" : "#ffd27dcc";
    ctx.lineWidth = b.isCrit ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.fillStyle = b.isCrit ? "#ffffff" : "#ffd27d";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, b.isCrit ? 4 : 3, 0, Math.PI * 2);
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

  // Player
  const pl = state.player;
  const pPos = screenPos(pl.x, pl.y);
  ctx.save();
  ctx.translate(pPos.x, pPos.y);
  ctx.rotate(pl.angle);

  if (pl.dashTimer > 0) {
    ctx.fillStyle = "rgba(101,201,255,0.28)";
    ctx.beginPath();
    ctx.arc(-8, 0, pl.radius + 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(-2, 4, pl.radius, pl.radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pl.invulnerable > 0 ? "#ffffff" : "#2f5732";
  ctx.fillRect(-8, -pl.radius + 1, 16, (pl.radius - 1) * 2);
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
  ctx.fillStyle = pl.dashTimer > 0 ? "#65c9ff" : pl.invulnerable > 0 ? "#ffffff" : "#8de070";
  ctx.beginPath();
  ctx.arc(0, 0, pl.radius * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0e1d1f";
  ctx.fillRect(4, -5, 5, 10);
  ctx.restore();

  // Laser Sight attachment beam
  if (state.attachments.laser && state.running && !state.dead) {
    ctx.strokeStyle = "rgba(255, 60, 60, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pPos.x + Math.cos(pl.angle) * 26, pPos.y + Math.sin(pl.angle) * 26);
    ctx.lineTo(pPos.x + Math.cos(pl.angle) * 260, pPos.y + Math.sin(pl.angle) * 260);
    ctx.stroke();
  }

  // Directional damage arcs around player
  for (const di of state.damageIndicators) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, di.life / di.max);
    ctx.strokeStyle = "#ff3b30";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pPos.x, pPos.y, pl.radius + 15, di.angle - 0.45, di.angle + 0.45);
    ctx.stroke();
    ctx.restore();
  }

  if (state.reloadTimer > 0 && state.weapons[state.selected]) {
    const w = state.weapons[state.selected];
    const progress = 1 - state.reloadTimer / w.reload;
    ctx.strokeStyle = "#e9bd65";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pPos.x, pPos.y, pl.radius + 9, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
  }

  ctx.font = "700 13px Orbitron";
  ctx.textAlign = "center";
  for (const ft of state.floatingTexts) {
    const pos = screenPos(ft.x, ft.y);
    ctx.globalAlpha = Math.max(0, ft.life / ft.max);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, pos.x, pos.y);
  }
  ctx.globalAlpha = 1;

  if (!state.isTouchMode && state.running && !state.paused && !state.dead) {
    const mx = state.mouse.x;
    const my = state.mouse.y;
    const gap = 6 + state.recoilOffset;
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

  if (pl.health < pl.maxHealth * 0.35 && state.running) {
    const alpha = 0.14 + Math.abs(Math.sin(state.elapsed * 4)) * 0.14;
    const grad = ctx.createRadialGradient(state.W / 2, state.H / 2, state.H * 0.25, state.W / 2, state.H / 2, state.W * 0.65);
    grad.addColorStop(0, "transparent");
    grad.addColorStop(1, `rgba(255,40,40,${alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, state.W, state.H);
  }
}
