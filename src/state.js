export const $ = (id) => document.getElementById(id);
export const rand = (a, b) => Math.random() * (b - a) + a;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const SAVE_KEY = "LAST_FRONTIER_V5";
export const SAVE_VERSION = 2;

export function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!raw || typeof raw !== "object") return { version: SAVE_VERSION };
    return {
      version: SAVE_VERSION,
      coins: Math.max(0, Number(raw.coins) || 0),
      totalKills: Math.max(0, Number(raw.totalKills) || 0),
      bestWave: Math.max(1, Number(raw.bestWave) || 1),
      level: Math.max(1, Number(raw.level) || 1),
      xp: Math.max(0, Number(raw.xp) || 0),
      owned: Array.isArray(raw.owned) && raw.owned.length === 5 ? raw.owned.map(Boolean) : [true, true, false, false, false],
      attachments: {
        scope: Boolean(raw.attachments?.scope),
        extended: Boolean(raw.attachments?.extended),
        silencer: Boolean(raw.attachments?.silencer),
        grip: Boolean(raw.attachments?.grip),
        laser: Boolean(raw.attachments?.laser),
      },
      twinStick: Boolean(raw.twinStick),
    };
  } catch {
    return { version: SAVE_VERSION };
  }
}

const saved = loadSave();

export const state = {
  W: window.innerWidth,
  H: window.innerHeight,
  dpr: 1,
  isTouchMode: false,
  twinStick: saved.twinStick || false,

  running: false,
  paused: false,
  dead: false,

  lastTime: 0,
  elapsed: 0,
  saveTimer: 0,
  shake: 0,

  coins: Number(saved.coins) || 0,
  totalKills: Number(saved.totalKills) || 0,
  bestWave: Number(saved.bestWave) || 1,
  level: Number(saved.level) || 1,
  xp: Number(saved.xp) || 0,
  owned: saved.owned || [true, true, false, false, false],
  attachments: saved.attachments || { scope: false, extended: false, silencer: false, grip: false, laser: false },

  wave: 1,
  kills: 0,
  waveTarget: 8,
  waveKills: 0,
  spawnTimer: 0,
  shootTimer: 0,
  reloadTimer: 0,
  grenades: 3,
  selected: 0,

  player: null,
  enemies: [],
  boss: null,
  bullets: [],
  enemyBullets: [],
  grenadesList: [],
  particles: [],
  pickups: [],
  floatingTexts: [],
  hitMarkers: [],
  telegraphs: [],
  damageIndicators: [],
  hitMarkerTimer: 0,
  recoilOffset: 0,
  combo: 0,
  comboTimer: 0,
  lowHpFlash: 0,
  runStats: { shotsFired: 0, shotsHit: 0, crits: 0, damageDealt: 0 },

  powers: { rapid: 0, double: 0, speed: 0 },
  mission: { type: "kills", target: 10, progress: 0, reward: 60, text: "ELIMINATE HOSTILES" },

  weapons: [],
  keys: {},
  mouse: { x: window.innerWidth / 2, y: window.innerHeight / 2, down: false },
  movement: { x: 0, y: 0 },
  aimStick: { x: 0, y: 0, active: false },
  mobileFire: false,
  canvasAimActive: false,
};

export const WEAPON_TEMPLATES = [
  { name: "M4A1 ASSAULT", sfx: "assault", rate: 0.14, damage: 24, speed: 980, mag: 30, reserve: 150, spread: 0.05, pellets: 1, reload: 1.3, recoil: 4.5, crit: 0.12 },
  { name: "MP5 TACTICAL", sfx: "smg", rate: 0.08, damage: 15, speed: 920, mag: 40, reserve: 200, spread: 0.08, pellets: 1, reload: 1.1, recoil: 3.0, crit: 0.08 },
  { name: "SPAS-12 SHOTGUN", sfx: "shotgun", rate: 0.65, damage: 18, speed: 780, mag: 8, reserve: 40, spread: 0.24, pellets: 6, reload: 1.7, recoil: 11.0, crit: 0.10 },
  { name: "M24 SNIPER", sfx: "sniper", rate: 0.9, damage: 120, speed: 1500, mag: 5, reserve: 25, spread: 0.005, pellets: 1, reload: 1.9, recoil: 14.0, crit: 0.28 },
  { name: "M249 LMG", sfx: "lmg", rate: 0.1, damage: 20, speed: 960, mag: 100, reserve: 300, spread: 0.09, pellets: 1, reload: 2.3, recoil: 5.5, crit: 0.08 },
];

export function resetWeapons() {
  state.weapons = WEAPON_TEMPLATES.map((t, i) => {
    const mag = state.attachments.extended ? Math.ceil(t.mag * 1.35) : t.mag;
    return {
      ...t,
      mag,
      ammo: mag,
      unlocked: state.owned[i],
    };
  });
}

export function saveGame() {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: SAVE_VERSION,
        coins: state.coins,
        totalKills: state.totalKills,
        bestWave: state.bestWave,
        level: state.level,
        xp: state.xp,
        owned: state.owned,
        attachments: state.attachments,
        twinStick: state.twinStick,
      })
    );
  } catch (e) {
    console.warn("Save unavailable", e);
  }
}

export function resetProgress() {
  if (confirm("Permanently delete all saved progress?")) {
    localStorage.removeItem(SAVE_KEY);
    location.reload();
  }
}
