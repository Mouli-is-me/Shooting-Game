import { state, $, saveGame } from "./state.js";

export function updateHUD() {
  const p = state.player;
  if (!p) return;

  $("healthText").textContent = Math.ceil(p.health);
  $("armorText").textContent = Math.ceil(p.armor);
  $("healthBar").style.width = `${(p.health / p.maxHealth) * 100}%`;
  $("armorBar").style.width = `${(p.armor / p.maxArmor) * 100}%`;

  $("waveText").textContent = String(state.wave).padStart(2, "0");
  $("coinsText").textContent = String(state.coins).padStart(3, "0");
  $("levelText").textContent = state.level;
  $("xpBar").style.width = `${(state.xp / (state.level * 120)) * 100}%`;

  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  $("clock").textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  $("missionName").textContent = state.mission.text;
  $("missionProgress").textContent = `${state.mission.progress} / ${state.mission.target}`;

  const w = state.weapons[state.selected];
  if (w) {
    $("weaponName").textContent = w.name;
    $("ammo").innerHTML = `${w.ammo} <span>/ ${w.reserve}</span>`;
  }

  $("slots").innerHTML = state.weapons
    .map(
      (wp, i) =>
        `<div class="slot ${i === state.selected ? "active" : ""}" style="opacity:${wp.unlocked ? 1 : 0.3}">${i + 1}</div>`
    )
    .join("");

  if (state.boss) {
    $("bossBar").style.width = `${Math.max(0, (state.boss.hp / state.boss.maxHp) * 100)}%`;
  } else {
    $("bossUI").style.display = "none";
  }

  const dashBtn = $("mobileDash");
  if (dashBtn) {
    dashBtn.classList.toggle("cooldown", p.dashCooldown > 0);
  }
}

export function notify(message) {
  const el = $("notification");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => {
    el.classList.remove("show");
  }, 1900);
}

export function showPower(message) {
  const el = $("powerHUD");
  el.textContent = message;
  el.classList.add("show");
}

export function announceWave(n) {
  const el = $("alert");
  $("alertText").textContent = `WAVE ${String(n).padStart(2, "0")}`;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2000);
}

export function openShop() {
  if (!state.running || state.dead) return;
  state.paused = true;
  renderShop();
  $("shopScreen").classList.remove("hidden");
}

export function closeShop() {
  $("shopScreen").classList.add("hidden");
  state.paused = false;
}

export function renderShop() {
  const items = [
    { name: "MEDKIT", icon: "➕", cat: "cat-supply", badge: "SUPPLY", desc: "Restore 50 HP", price: 40, action: () => (state.player.health = Math.min(state.player.maxHealth, state.player.health + 50)) },
    { name: "ARMOR PLATE", icon: "🛡️", cat: "cat-supply", badge: "SUPPLY", desc: "Restore 50 Armor", price: 45, action: () => (state.player.armor = Math.min(state.player.maxArmor, state.player.armor + 50)) },
    { name: "GRENADE PACK", icon: "💣", cat: "cat-supply", badge: "SUPPLY", desc: "+2 Frag Grenades", price: 50, action: () => (state.grenades += 2) },
    { name: "SPAS-12", icon: "💥", cat: "cat-weapon", badge: "WEAPON", desc: "Unlock Shotgun", price: 140, owned: state.owned[2], action: () => { state.owned[2] = true; state.weapons[2].unlocked = true; } },
    { name: "M24 SNIPER", icon: "🎯", cat: "cat-weapon", badge: "WEAPON", desc: "Unlock Sniper", price: 220, owned: state.owned[3], action: () => { state.owned[3] = true; state.weapons[3].unlocked = true; } },
    { name: "M249 LMG", icon: "🔥", cat: "cat-weapon", badge: "WEAPON", desc: "Unlock LMG", price: 300, owned: state.owned[4], action: () => { state.owned[4] = true; state.weapons[4].unlocked = true; } },
    { name: "TACTICAL SCOPE", icon: "🔭", cat: "cat-attach", badge: "ATTACH", desc: "-35% Bullet Spread", price: 120, owned: state.attachments.scope, action: () => { state.attachments.scope = true; } },
    { name: "EXTENDED MAG", icon: "📦", cat: "cat-attach", badge: "ATTACH", desc: "+35% Mag Capacity", price: 150, owned: state.attachments.extended, action: () => { state.attachments.extended = true; state.weapons.forEach((w) => { w.mag = Math.ceil(w.mag * 1.35); w.ammo = w.mag; }); } },
    { name: "SILENCER", icon: "🔇", cat: "cat-attach", badge: "ATTACH", desc: "Reduced Noise & Recoil", price: 110, owned: state.attachments.silencer, action: () => { state.attachments.silencer = true; } },
    { name: "TACTICAL GRIP", icon: "🔧", cat: "cat-attach", badge: "ATTACH", desc: "-40% Weapon Recoil", price: 100, owned: state.attachments.grip, action: () => { state.attachments.grip = true; } },
    { name: "LASER SIGHT", icon: "🔴", cat: "cat-attach", badge: "ATTACH", desc: "+25% Hip-Fire Accuracy", price: 130, owned: state.attachments.laser, action: () => { state.attachments.laser = true; } },
  ];

  window.__shopItems = items;
  $("shopCoins").textContent = `CREDITS: ${state.coins}`;
  $("shopGrid").innerHTML = items
    .map(
      (it, i) => `
      <div class="shopCard ${it.cat}">
        <span class="shopBadge">${it.badge}</span>
        <div class="shopIcon">${it.icon}</div>
        <h3>${it.name}</h3>
        <p>${it.desc}</p>
        <div class="price">${it.owned ? "EQUIPPED" : it.price + " CR"}</div>
        <button onclick="buyItem(${i})" ${it.owned || state.coins < it.price ? "disabled" : ""}>${it.owned ? "UNLOCKED" : "PURCHASE"}</button>
      </div>`
    )
    .join("");
}

export function buyItem(i) {
  const it = window.__shopItems?.[i];
  if (!it || it.owned || state.coins < it.price) return;
  state.coins -= it.price;
  it.action();
  saveGame();
  renderShop();
  updateHUD();
}

export function openPowerups() {
  if (!state.running || state.dead) return;
  state.paused = true;
  const grid = $("powerScreen").querySelector(".powerGrid");
  if (grid) {
    const list = [
      { key: "rapid", icon: "⚡", name: "RAPID FIRE", desc: "2.5x fire rate for 10s." },
      { key: "double", icon: "🔥", name: "DOUBLE DAMAGE", desc: "2x bullet damage for 10s." },
      { key: "speed", icon: "💨", name: "SPEED BOOST", desc: "+45% movement speed for 10s." },
    ];
    grid.innerHTML = list
      .map((p) => {
        const rem = Math.max(0, state.powers[p.key] || 0);
        const pct = Math.min(100, (rem / 10) * 100);
        return `
        <div class="powerCard ${p.key}">
          <div class="icon">${p.icon}</div>
          <h3>${p.name}</h3>
          <p>${p.desc}</p>
          <div class="powerStatus">${rem > 0 ? `ACTIVE: ${rem.toFixed(1)}s` : "DROP PICKUP"}</div>
          <div class="powerBar"><div style="width:${pct}%"></div></div>
        </div>`;
      })
      .join("");
  }
  $("powerScreen").classList.remove("hidden");
}

export function closePowerups() {
  $("powerScreen").classList.add("hidden");
  state.paused = false;
}

export function togglePause() {
  if (!state.running || state.dead) return;
  state.paused = !state.paused;
  if (state.paused) {
    const ps = $("pauseStats");
    if (ps) {
      const mins = Math.floor(state.elapsed / 60);
      const secs = Math.floor(state.elapsed % 60);
      const t = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      ps.innerHTML = `
        <div class="pStat"><small>WAVE</small><strong>${String(state.wave).padStart(2, "0")}</strong></div>
        <div class="pStat"><small>KILLS</small><strong>${state.kills}</strong></div>
        <div class="pStat"><small>CREDITS</small><strong>${state.coins}</strong></div>
        <div class="pStat"><small>TIME</small><strong>${t}</strong></div>
      `;
    }
  }
  $("pauseScreen").classList.toggle("hidden", !state.paused);
}

export function toggleAimMode() {
  state.twinStick = !state.twinStick;
  document.body.classList.toggle("twin-stick", state.twinStick);
  const btn = $("aimModeBtn");
  if (btn) btn.textContent = `MOBILE AIM: ${state.twinStick ? "TWIN-STICK" : "AUTO"}`;
  saveGame();
}

export function endGame() {
  if (state.dead) return;
  state.dead = true;
  state.running = false;
  saveGame();

  const acc = state.runStats.shotsFired > 0 ? Math.round((state.runStats.shotsHit / state.runStats.shotsFired) * 100) : 0;
  $("finalStats").textContent =
    `WAVE: ${state.wave} | KILLS: ${state.kills} | ACCURACY: ${acc}% | CRITS: ${state.runStats.crits} | DMG: ${Math.round(state.runStats.damageDealt)} | BEST: ${state.bestWave}`;
  $("gameOver").classList.remove("hidden");
}
