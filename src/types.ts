export enum GameStatus {
  START = 'START',
  PLAYING = 'PLAYING',
  WON = 'WON',
  LOST = 'LOST',
  ROUND_END = 'ROUND_END'
}

export interface Point {
  x: number;
  y: number;
}

export interface Entity {
  id: string;
  pos: Point;
}

export interface City extends Entity {
  active: boolean;
}

export interface Battery extends Entity {
  id: 'left' | 'middle' | 'right';
  ammo: number;
  maxAmmo: number;
  active: boolean;
}

export interface EnemyRocket extends Entity {
  target: Point;
  speed: number;
  progress: number; // 0 to 1
  creatureType: 'fish' | 'turtle' | 'crab' | 'dolphin' | 'shark';
}

export interface PlayerMissile extends Entity {
  target: Point;
  origin: Point;
  speed: number;
  progress: number; // 0 to 1
  explosionRadius: number;
}

export interface Explosion extends Entity {
  radius: number;
  maxRadius: number;
  growing: boolean;
  finished: boolean;
}

export interface GameState {
  status: GameStatus;
  score: number;
  round: number;
  cities: City[];
  batteries: Battery[];
  enemyRockets: EnemyRocket[];
  playerMissiles: PlayerMissile[];
  explosions: Explosion[];
  language: 'zh' | 'en';
}
