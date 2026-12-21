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

  const dashBar = $("dashBar");
  if (dashBar) {
    const ready = Math.max(0, 1 - p.dashCooldown / 1.4);
    dashBar.style.width = `${ready * 100}%`;
  }

  const gCount = $("grenadeCount");
  if (gCount) gCount.textContent = state.grenades;

  const sBadge = $("streakBadge");
  if (sBadge) sBadge.innerHTML = `STREAK <span>${state.combo}x</span>`;

  const dashBtn = $("mobileDash");
  if (dashBtn) {
    dashBtn.classList.toggle("cooldown", p.dashCooldown > 0);
  }
}

export function refreshHQ() {
  const lvl = $("hqLevel");
  const coins = $("hqCoins");
  if (lvl) lvl.textContent = state.level;
  if (coins) coins.textContent = state.coins;

  const hqAim = $("hqAimBtn");
  if (hqAim) hqAim.textContent = `MOBILE AIM: ${state.twinStick ? "TWIN-STICK" : "AUTO"}`;

  const opsGrid = $("hqOpsGrid");
  if (opsGrid) {
    opsGrid.innerHTML = `
      <div class="tactical-card">
        <small>OPERATION ID</small>
        <strong>OP-LF-07</strong>
        <p>Endless wave defense across Sector 07.</p>
      </div>
      <div class="tactical-card threat">
        <small>THREAT ASSESSMENT</small>
        <strong>8 HOSTILE CLASSES</strong>
        <p>Includes Shield, Runner, Medic, Sniper &amp; Commander units.</p>
      </div>
      <div class="tactical-card">
        <small>BOSS PROTOCOL</small>
        <strong>EVERY 5 WAVES</strong>
        <p>Armored Commander deploys with mortar strikes &amp; escorts.</p>
      </div>
      <div class="tactical-card">
        <small>ACTIVE CONTRACT</small>
        <strong>${state.mission.text}</strong>
        <p>Reward: +${state.mission.reward} Credits upon completion.</p>
      </div>
    `;
  }

  const profGrid = $("hqProfileGrid");
  if (profGrid) {
    const unlockedWeapons = state.owned.filter(Boolean).length;
    const unlockedAttach = Object.values(state.attachments).filter(Boolean).length;
    const rank =
      state.level >= 15 ? "GENERAL" :
      state.level >= 10 ? "MAJOR" :
      state.level >= 6 ? "CAPTAIN" :
      state.level >= 3 ? "SERGEANT" : "OPERATIVE";
    profGrid.innerHTML = `
      <div class="tactical-card">
        <small>MILITARY RANK</small>
        <strong>${rank}</strong>
        <p>Level ${state.level} (${state.xp} / ${state.level * 120} XP)</p>
      </div>
      <div class="tactical-card">
        <small>TOTAL ELIMINATIONS</small>
        <strong>${state.totalKills}</strong>
        <p>Confirmed hostile kills across all deployments.</p>
      </div>
      <div class="tactical-card threat">
        <small>HIGHEST WAVE</small>
        <strong>WAVE ${String(state.bestWave).padStart(2, "0")}</strong>
        <p>Longest survival record in Sector 07.</p>
      </div>
      <div class="tactical-card">
        <small>ARSENAL UNLOCKED</small>
        <strong>${unlockedWeapons} / 5 WPN · ${unlockedAttach} / 5 ATT</strong>
        <p>Available Credits: ${state.coins} CR</p>
      </div>
    `;
  }

  renderHQArmory();
}

export function switchHQTab(tab) {
  document.querySelectorAll(".hq-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.querySelectorAll(".hq-view").forEach((v) => {
    v.classList.toggle("active", v.id === `hqView-${tab}`);
  });
  refreshHQ();
}

export function returnToHQ() {
  $("gameOver").classList.add("hidden");
  $("startScreen").classList.remove("hidden");
  refreshHQ();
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

function getArmoryItems() {
  return [
    { name: "MEDKIT", icon: "➕", cat: "cat-supply", badge: "SUPPLY", desc: "Restore 50 HP", price: 40, inRunOnly: true, action: () => (state.player.health = Math.min(state.player.maxHealth, state.player.health + 50)) },
    { name: "ARMOR PLATE", icon: "🛡️", cat: "cat-supply", badge: "SUPPLY", desc: "Restore 50 Armor", price: 45, inRunOnly: true, action: () => (state.player.armor = Math.min(state.player.maxArmor, state.player.armor + 50)) },
    { name: "GRENADE PACK", icon: "💣", cat: "cat-supply", badge: "SUPPLY", desc: "+2 Frag Grenades", price: 50, inRunOnly: true, action: () => (state.grenades += 2) },
    { name: "SPAS-12", icon: "💥", cat: "cat-weapon", badge: "WEAPON", desc: "Unlock Shotgun (18×6 DMG)", price: 140, owned: state.owned[2], action: () => { state.owned[2] = true; if (state.weapons[2]) state.weapons[2].unlocked = true; } },
    { name: "M24 SNIPER", icon: "🎯", cat: "cat-weapon", badge: "WEAPON", desc: "Unlock Sniper (120 DMG)", price: 220, owned: state.owned[3], action: () => { state.owned[3] = true; if (state.weapons[3]) state.weapons[3].unlocked = true; } },
    { name: "M249 LMG", icon: "🔥", cat: "cat-weapon", badge: "WEAPON", desc: "Unlock LMG (100 MAG)", price: 300, owned: state.owned[4], action: () => { state.owned[4] = true; if (state.weapons[4]) state.weapons[4].unlocked = true; } },
    { name: "TACTICAL SCOPE", icon: "🔭", cat: "cat-attach", badge: "ATTACH", desc: "-35% Bullet Spread", price: 120, owned: state.attachments.scope, action: () => { state.attachments.scope = true; } },
    { name: "EXTENDED MAG", icon: "📦", cat: "cat-attach", badge: "ATTACH", desc: "+35% Mag Capacity", price: 150, owned: state.attachments.extended, action: () => { state.attachments.extended = true; state.weapons.forEach((w) => { w.mag = Math.ceil(w.mag * 1.35); w.ammo = w.mag; }); } },
    { name: "SILENCER", icon: "🔇", cat: "cat-attach", badge: "ATTACH", desc: "Reduced Noise & Recoil", price: 110, owned: state.attachments.silencer, action: () => { state.attachments.silencer = true; } },
    { name: "TACTICAL GRIP", icon: "🔧", cat: "cat-attach", badge: "ATTACH", desc: "-40% Weapon Recoil", price: 100, owned: state.attachments.grip, action: () => { state.attachments.grip = true; } },
    { name: "LASER SIGHT", icon: "🔴", cat: "cat-attach", badge: "ATTACH", desc: "+25% Hip-Fire Accuracy", price: 130, owned: state.attachments.laser, action: () => { state.attachments.laser = true; } },
  ];
}

export function renderHQArmory() {
  const grid = $("hqArmoryGrid");
  if (!grid) return;
  const items = getArmoryItems().filter((it) => !it.inRunOnly);
  window.__hqArmoryItems = items;
  grid.innerHTML = items
    .map(
      (it, i) => `
      <div class="shopCard ${it.cat}">
        <span class="shopBadge">${it.badge}</span>
        <div class="shopIcon">${it.icon}</div>
        <h3>${it.name}</h3>
        <p>${it.desc}</p>
        <div class="price">${it.owned ? "EQUIPPED" : it.price + " CR"}</div>
        <button onclick="buyHQItem(${i})" ${it.owned || state.coins < it.price ? "disabled" : ""}>${it.owned ? "UNLOCKED" : "PURCHASE"}</button>
      </div>`
    )
    .join("");
}

export function buyHQItem(i) {
  const it = window.__hqArmoryItems?.[i];
  if (!it || it.owned || state.coins < it.price) return;
  state.coins -= it.price;
  it.action();
  saveGame();
  refreshHQ();
  updateHUD();
}

export function renderShop() {
  const items = getArmoryItems();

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
  const hqBtn = $("hqAimBtn");
  if (hqBtn) hqBtn.textContent = `MOBILE AIM: ${state.twinStick ? "TWIN-STICK" : "AUTO"}`;
  saveGame();
}

export function endGame() {
  if (state.dead) return;
  state.dead = true;
  state.running = false;
  saveGame();

  const acc = state.runStats.shotsFired > 0 ? Math.round((state.runStats.shotsHit / state.runStats.shotsFired) * 100) : 0;
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  const t = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  $("finalStats").textContent =
    `WAVE: ${state.wave} | KILLS: ${state.kills} | ACCURACY: ${acc}% | CRITS: ${state.runStats.crits} | DMG: ${Math.round(state.runStats.damageDealt)} | BEST: ${state.bestWave}`;

  const aar = $("aarGrid");
  if (aar) {
    aar.innerHTML = `
      <div class="pStat"><small>WAVE</small><strong>${String(state.wave).padStart(2, "0")}</strong></div>
      <div class="pStat"><small>ELIMINATIONS</small><strong>${state.kills}</strong></div>
      <div class="pStat"><small>ACCURACY</small><strong>${acc}%</strong></div>
      <div class="pStat"><small>CRITS</small><strong>${state.runStats.crits}</strong></div>
      <div class="pStat"><small>DAMAGE DEALT</small><strong>${Math.round(state.runStats.damageDealt)}</strong></div>
      <div class="pStat"><small>SURVIVAL TIME</small><strong>${t}</strong></div>
      <div class="pStat"><small>BEST WAVE</small><strong>${String(state.bestWave).padStart(2, "0")}</strong></div>
      <div class="pStat"><small>CREDITS</small><strong>${state.coins}</strong></div>
    `;
  }
  $("gameOver").classList.remove("hidden");
}
