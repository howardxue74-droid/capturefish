export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;

export const CITY_COUNT = 6;
export const WIN_SCORE = 1000;

export const BATTERY_CONFIG = {
  left: { x: 40, maxAmmo: 20 },
  middle: { x: 400, maxAmmo: 40 },
  right: { x: 760, maxAmmo: 20 },
};

export const EXPLOSION_MAX_RADIUS = 40;
export const EXPLOSION_GROWTH_SPEED = 1.5;

export const PLAYER_MISSILE_SPEED = 5;
export const ENEMY_ROCKET_SPEED_BASE = 0.8;

export const CHARGE_CONFIG = [
  { level: 1, ammoCost: 1, radiusMult: 1.0, time: 0 },
  { level: 2, ammoCost: 2, radiusMult: 1.6, time: 600 },
  { level: 3, ammoCost: 4, radiusMult: 2.5, time: 1200 },
];

export const COLORS = {
  bg: '#0ea5e9', // Deep ocean blue
  water: '#38bdf8', // Lighter water
  city: '#fcd34d', // Sand/Coral color for cities
  battery: '#475569', // Metallic cannon color
  enemy: '#f472b6', // Pink fish
  missile: '#ffffff', // Bubble/Net color
  explosion: '#7dd3fc', // Bubble burst color
  text: '#ffffff',
  ui: '#e0f2fe',
};
