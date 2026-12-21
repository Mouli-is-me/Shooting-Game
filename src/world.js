import { state } from "./state.js";

export const CHUNK_SIZE = 700;
const chunks = new Map();

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function clearWorld() {
  chunks.clear();
}

function generateChunk(cx, cy) {
  const key = `${cx},${cy}`;
  if (chunks.has(key)) return chunks.get(key);

  const items = [];
  const obstacles = [];
  const hazards = [];
  const baseX = cx * CHUNK_SIZE;
  const baseY = cy * CHUNK_SIZE;

  for (let i = 0; i < 6; i++) {
    const h = hash(cx * 31 + i, cy * 17 + i);
    const x = baseX + hash(i, cx + cy) * CHUNK_SIZE;
    const y = baseY + hash(cy, i + cx) * CHUNK_SIZE;
    items.push({
      x,
      y,
      type: h > 0.65 ? "tree" : h > 0.35 ? "rock" : "patch",
      size: 26 + h * 36,
    });
  }

  // Interactive & destructible cover
  const numObs = cx === 0 && cy === 0 ? 2 : 3;
  for (let i = 0; i < numObs; i++) {
    const ox = baseX + 100 + hash(cx * 13 + i, cy * 29) * (CHUNK_SIZE - 200);
    const oy = baseY + 100 + hash(cy * 19 + i, cx * 37) * (CHUNK_SIZE - 200);
    if (Math.hypot(ox, oy) < 170) continue;

    const roll = hash(cx * 41 + i, cy * 53 + i);
    let kind = "crate";
    let w = 54 + hash(i, cx * 7) * 26;
    let h = 54 + hash(i, cy * 11) * 26;
    let hp = 110;

    if (roll > 0.78) {
      kind = "barrel";
      w = 34;
      h = 34;
      hp = 35;
    } else if (roll > 0.60) {
      kind = "supply";
      w = 44;
      h = 44;
      hp = 45;
    } else if (roll > 0.35) {
      kind = "barricade";
      w = 78;
      h = 30;
      hp = 140;
    }

    obstacles.push({
      x: ox,
      y: oy,
      w,
      h,
      kind,
      hp,
      maxHp: hp,
      destroyed: false,
    });
  }

  // Environmental hazards (skip origin chunk center)
  if (!(cx === 0 && cy === 0)) {
    const hRoll = hash(cx * 73, cy * 97);
    if (hRoll > 0.42) {
      const hx = baseX + 150 + hash(cx * 23, cy * 19) * (CHUNK_SIZE - 300);
      const hy = baseY + 150 + hash(cy * 31, cx * 43) * (CHUNK_SIZE - 300);
      const isElectric = hRoll > 0.72;
      hazards.push({
        x: hx,
        y: hy,
        kind: isElectric ? "electric" : "mine",
        radius: isElectric ? 52 : 16,
        triggerRadius: isElectric ? 52 : 34,
        armed: false,
        fuse: 0.45,
        tickTimer: 0,
        exploded: false,
      });
    }
  }

  const chunk = { items, obstacles, hazards };
  chunks.set(key, chunk);
  return chunk;
}

export function getVisibleChunks() {
  const cx = Math.floor(state.player.x / CHUNK_SIZE);
  const cy = Math.floor(state.player.y / CHUNK_SIZE);
  const list = [];
  for (let x = cx - 1; x <= cx + 1; x++) {
    for (let y = cy - 1; y <= cy + 1; y++) {
      list.push(generateChunk(x, y));
    }
  }
  return list;
}

export function resolveObstacleCollision(entity, radius) {
  const list = getVisibleChunks();
  for (const chunk of list) {
    for (const obs of chunk.obstacles) {
      if (obs.destroyed) continue;
      const closestX = Math.max(obs.x, Math.min(entity.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(entity.y, obs.y + obs.h));
      const dx = entity.x - closestX;
      const dy = entity.y - closestY;
      const dist = Math.hypot(dx, dy);
      if (dist < radius && dist > 0.0001) {
        const push = radius - dist;
        entity.x += (dx / dist) * push;
        entity.y += (dy / dist) * push;
      }
    }
  }
}

export function pointHitsObstacle(x, y) {
  const list = getVisibleChunks();
  for (const chunk of list) {
    for (const obs of chunk.obstacles) {
      if (obs.destroyed) continue;
      if (x >= obs.x && x <= obs.x + obs.w && y >= obs.y && y <= obs.y + obs.h) {
        return obs;
      }
    }
  }
  return null;
}

export function damageObstacle(obs, amount, callbacks) {
  if (!obs || obs.destroyed) return;
  obs.hp -= amount;
  if (obs.hp > 0) return;

  obs.destroyed = true;
  const cx = obs.x + obs.w / 2;
  const cy = obs.y + obs.h / 2;

  if (obs.kind === "barrel") {
    callbacks.onBarrelExplode(cx, cy);
  } else if (obs.kind === "supply") {
    callbacks.onSupplyDrop(cx, cy);
  } else {
    callbacks.onCrateBreak(cx, cy);
  }
}

export function screenPos(x, y) {
  return {
    x: x - state.player.x + state.W / 2,
    y: y - state.player.y + state.H / 2,
  };
}

export function drawTerrain(ctx) {
  ctx.fillStyle = "#2b3b2e";
  ctx.fillRect(0, 0, state.W, state.H);

  const grid = 95;
  const ox = ((-state.player.x % grid) + grid) % grid;
  const oy = ((-state.player.y % grid) + grid) % grid;

  ctx.strokeStyle = "#ffffff08";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = ox; x < state.W; x += grid) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, state.H);
  }
  for (let y = oy; y < state.H; y += grid) {
    ctx.moveTo(0, y);
    ctx.lineTo(state.W, y);
  }
  ctx.stroke();

  const list = getVisibleChunks();
  for (const chunk of list) {
    for (const item of chunk.items) {
      const p = screenPos(item.x, item.y);
      if (p.x < -100 || p.x > state.W + 100 || p.y < -100 || p.y > state.H + 100) continue;

      if (item.type === "patch") {
        ctx.fillStyle = "#223024";
        ctx.beginPath();
        ctx.arc(p.x, p.y, item.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.type === "rock") {
        ctx.fillStyle = "#48514d";
        ctx.beginPath();
        ctx.arc(p.x, p.y, item.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#19261b";
        ctx.beginPath();
        ctx.arc(p.x, p.y, item.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#314a34";
        ctx.beginPath();
        ctx.arc(p.x - 4, p.y - 4, item.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw environmental hazards
    for (const hz of chunk.hazards) {
      if (hz.exploded) continue;
      const p = screenPos(hz.x, hz.y);
      if (p.x < -80 || p.x > state.W + 80 || p.y < -80 || p.y > state.H + 80) continue;

      if (hz.kind === "electric") {
        const pulse = Math.sin(state.elapsed * 8) * 0.12 + 0.25;
        ctx.fillStyle = `rgba(101, 201, 255, ${pulse})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, hz.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#65c9ffaa";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Mine
        if (hz.armed) {
          ctx.strokeStyle = "#ff3b30aa";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, hz.triggerRadius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = "#2b2f30";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hz.armed || Math.sin(state.elapsed * 8) > 0 ? "#ff3b30" : "#6b1d1d";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw solid destructible cover
    for (const obs of chunk.obstacles) {
      if (obs.destroyed) continue;
      const p = screenPos(obs.x, obs.y);
      if (p.x + obs.w < -40 || p.x > state.W + 40 || p.y + obs.h < -40 || p.y > state.H + 40) continue;

      ctx.fillStyle = "#0d1416";
      ctx.fillRect(p.x + 5, p.y + 5, obs.w, obs.h);

      if (obs.kind === "barrel") {
        const cx = p.x + obs.w / 2;
        const cy = p.y + obs.h / 2;
        ctx.fillStyle = "#b82d25";
        ctx.beginPath();
        ctx.arc(cx, cy, obs.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffcf4d";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = "#ffcf4d";
        ctx.font = "700 11px Orbitron";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("!", cx, cy);
        ctx.textBaseline = "alphabetic";
      } else if (obs.kind === "supply") {
        ctx.fillStyle = "#3a4d34";
        ctx.fillRect(p.x, p.y, obs.w, obs.h);
        ctx.strokeStyle = "#e9bd65";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(p.x, p.y, obs.w, obs.h);
        ctx.fillStyle = "#e9bd65";
        ctx.font = "700 14px Orbitron";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("+", p.x + obs.w / 2, p.y + obs.h / 2);
        ctx.textBaseline = "alphabetic";
      } else {
        ctx.fillStyle = obs.kind === "barricade" ? "#4a4f52" : "#324045";
        ctx.fillRect(p.x, p.y, obs.w, obs.h);
        ctx.fillStyle = obs.kind === "barricade" ? "#5c6366" : "#45575d";
        ctx.fillRect(p.x + 4, p.y + 4, obs.w - 8, obs.h - 8);
        ctx.strokeStyle = "#6c828a";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, obs.w, obs.h);
      }

      if (obs.hp < obs.maxHp) {
        ctx.fillStyle = "#00000099";
        ctx.fillRect(p.x, p.y - 7, obs.w, 4);
        ctx.fillStyle = obs.kind === "barrel" ? "#ff5b40" : "#e9bd65";
        ctx.fillRect(p.x, p.y - 7, obs.w * Math.max(0, obs.hp / obs.maxHp), 4);
      }
    }
  }
}

export function drawMinimap(mctx) {
  mctx.clearRect(0, 0, 145, 145);
  mctx.fillStyle = "#060e0e";
  mctx.fillRect(0, 0, 145, 145);

  const scale = 0.045;
  const cx = 72.5;
  const cy = 72.5;

  mctx.strokeStyle = "rgba(141,224,112,0.16)";
  mctx.lineWidth = 1;
  for (const r of [24, 48, 70]) {
    mctx.beginPath();
    mctx.arc(cx, cy, r, 0, Math.PI * 2);
    mctx.stroke();
  }
  mctx.beginPath();
  mctx.moveTo(cx, 0); mctx.lineTo(cx, 145);
  mctx.moveTo(0, cy); mctx.lineTo(145, cy);
  mctx.stroke();

  const sweep = state.elapsed * 2.2;
  mctx.strokeStyle = "rgba(141,224,112,0.45)";
  mctx.beginPath();
  mctx.moveTo(cx, cy);
  mctx.lineTo(cx + Math.cos(sweep) * 70, cy + Math.sin(sweep) * 70);
  mctx.stroke();

  if (state.player) {
    mctx.fillStyle = "rgba(141,224,112,0.18)";
    mctx.beginPath();
    mctx.moveTo(cx, cy);
    mctx.arc(cx, cy, 42, state.player.angle - 0.35, state.player.angle + 0.35);
    mctx.closePath();
    mctx.fill();
  }

  mctx.fillStyle = "#8de070";
  mctx.beginPath();
  mctx.arc(cx, cy, 4, 0, Math.PI * 2);
  mctx.fill();

  mctx.fillStyle = "#ff5b40";
  for (const e of state.enemies) {
    const mx = cx + (e.x - state.player.x) * scale;
    const my = cy + (e.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) < 68) {
      mctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }
  }

  if (state.boss) {
    const mx = cx + (state.boss.x - state.player.x) * scale;
    const my = cy + (state.boss.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) < 66) {
      mctx.fillStyle = "#ffcf4d";
      mctx.beginPath();
      mctx.arc(mx, my, 5, 0, Math.PI * 2);
      mctx.fill();
    }
  }
}
