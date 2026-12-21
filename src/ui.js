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
    { name: "MEDKIT", desc: "Restore 50 HP", price: 40, action: () => (state.player.health = Math.min(state.player.maxHealth, state.player.health + 50)) },
    { name: "ARMOR PLATE", desc: "Restore 50 Armor", price: 45, action: () => (state.player.armor = Math.min(state.player.maxArmor, state.player.armor + 50)) },
    { name: "GRENADE PACK", desc: "+2 Frag Grenades", price: 50, action: () => (state.grenades += 2) },
    { name: "SPAS-12", desc: "Unlock Shotgun", price: 140, owned: state.owned[2], action: () => { state.owned[2] = true; state.weapons[2].unlocked = true; } },
    { name: "M24 SNIPER", desc: "Unlock Sniper", price: 220, owned: state.owned[3], action: () => { state.owned[3] = true; state.weapons[3].unlocked = true; } },
    { name: "M249 LMG", desc: "Unlock LMG", price: 300, owned: state.owned[4], action: () => { state.owned[4] = true; state.weapons[4].unlocked = true; } },
  ];

  window.__shopItems = items;
  $("shopCoins").textContent = `CREDITS: ${state.coins}`;
  $("shopGrid").innerHTML = items
    .map(
      (it, i) => `
      <div class="shopCard">
        <h3>${it.name}</h3>
        <p>${it.desc}</p>
        <div class="price">${it.owned ? "OWNED" : it.price + " CR"}</div>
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
  $("powerScreen").classList.remove("hidden");
}

export function closePowerups() {
  $("powerScreen").classList.add("hidden");
  state.paused = false;
}

export function togglePause() {
  if (!state.running || state.dead) return;
  state.paused = !state.paused;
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

  $("finalStats").textContent =
    `WAVE: ${state.wave} | ELIMINATIONS: ${state.kills} | CREDITS: ${state.coins} | BEST WAVE: ${state.bestWave} | LEVEL: ${state.level}`;
  $("gameOver").classList.remove("hidden");
}
