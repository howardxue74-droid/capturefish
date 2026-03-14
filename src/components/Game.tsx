import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameStatus, GameState, Point, EnemyRocket, PlayerMissile, Explosion, Battery, City } from '../types';
import { 
  CANVAS_WIDTH, 
  CANVAS_HEIGHT, 
  BATTERY_CONFIG, 
  CITY_COUNT, 
  WIN_SCORE, 
  EXPLOSION_MAX_RADIUS, 
  EXPLOSION_GROWTH_SPEED,
  PLAYER_MISSILE_SPEED,
  ENEMY_ROCKET_SPEED_BASE,
  CHARGE_CONFIG,
  COLORS
} from '../constants';
import { Trophy, Skull, RotateCcw, Languages, Zap, ChevronRight } from 'lucide-react';
import { audioManager } from '../utils/audio';

const Game: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>({
    status: GameStatus.START,
    score: 0,
    round: 1,
    cities: [],
    batteries: [],
    enemyRockets: [],
    playerMissiles: [],
    explosions: [],
    language: 'zh'
  });

  const [charge, setCharge] = useState<{ startTime: number; pos: Point } | null>(null);
  const chargeRef = useRef(charge);
  chargeRef.current = charge;

  const stateRef = useRef<GameState>(gameState);
  stateRef.current = gameState;

  const getTargetScore = (round: number) => round * 1000;

  const initGame = useCallback(() => {
    const cities: City[] = Array.from({ length: CITY_COUNT }).map((_, i) => ({
      id: `city-${i}`,
      pos: { x: 120 + i * 110 + (i > 2 ? 40 : 0), y: CANVAS_HEIGHT - 20 },
      active: true
    }));

    const batteries: Battery[] = [
      { id: 'left', pos: { x: BATTERY_CONFIG.left.x, y: CANVAS_HEIGHT - 30 }, ammo: BATTERY_CONFIG.left.maxAmmo, maxAmmo: BATTERY_CONFIG.left.maxAmmo, active: true },
      { id: 'middle', pos: { x: BATTERY_CONFIG.middle.x, y: CANVAS_HEIGHT - 30 }, ammo: BATTERY_CONFIG.middle.maxAmmo, maxAmmo: BATTERY_CONFIG.middle.maxAmmo, active: true },
      { id: 'right', pos: { x: BATTERY_CONFIG.right.x, y: CANVAS_HEIGHT - 30 }, ammo: BATTERY_CONFIG.right.maxAmmo, maxAmmo: BATTERY_CONFIG.right.maxAmmo, active: true },
    ];

    setGameState(prev => ({
      ...prev,
      status: GameStatus.PLAYING,
      score: 0,
      round: 1,
      cities,
      batteries,
      enemyRockets: [],
      playerMissiles: [],
      explosions: []
    }));
  }, []);

  const nextLevel = useCallback(() => {
    const { round } = stateRef.current;
    
    // Refill ammo partially
    setGameState(prev => ({
      ...prev,
      status: GameStatus.PLAYING,
      round: round + 1,
      batteries: prev.batteries.map(b => ({
        ...b,
        ammo: Math.min(b.maxAmmo, b.ammo + 10)
      })),
      enemyRockets: [],
      playerMissiles: [],
      explosions: []
    }));
  }, []);

  const spawnEnemyRocket = useCallback(() => {
    const { cities, batteries, round, status } = stateRef.current;
    if (status !== GameStatus.PLAYING) return;

    const activeTargets = [
      ...cities.filter(c => c.active).map(c => c.pos),
      ...batteries.filter(b => b.active).map(b => b.pos)
    ];

    if (activeTargets.length === 0) return;

    const target = activeTargets[Math.floor(Math.random() * activeTargets.length)];
    const startX = Math.random() * CANVAS_WIDTH;
    
    const types: ('fish' | 'turtle' | 'crab' | 'dolphin' | 'shark')[] = ['fish', 'fish', 'fish', 'turtle', 'crab', 'dolphin', 'shark'];
    const creatureType = types[Math.floor(Math.random() * types.length)];

    const newRocket: EnemyRocket = {
      id: `enemy-${Date.now()}-${Math.random()}`,
      pos: { x: startX, y: 0 },
      target,
      speed: ENEMY_ROCKET_SPEED_BASE + (round * 0.1),
      progress: 0,
      creatureType
    };

    setGameState(prev => ({
      ...prev,
      enemyRockets: [...prev.enemyRockets, newRocket]
    }));
  }, []);

  // Game Loop
  useEffect(() => {
    let animationFrameId: number;
    let lastSpawnTime = 0;

    const update = () => {
      const state = stateRef.current;
      
      // Always schedule the next frame to keep the loop alive
      animationFrameId = requestAnimationFrame(update);

      if (state.status !== GameStatus.PLAYING) return;

      const now = Date.now();
      const spawnInterval = Math.max(500, 2000 - state.round * 100);
      if (now - lastSpawnTime > spawnInterval) {
        spawnEnemyRocket();
        lastSpawnTime = now;
      }

      setGameState(prev => {
        // Update Enemy Rockets
        const nextEnemyRockets = prev.enemyRockets.map(r => {
          const dx = r.target.x - r.pos.x;
          const dy = r.target.y - r.pos.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const moveX = (dx / dist) * r.speed;
          const moveY = (dy / dist) * r.speed;
          
          return {
            ...r,
            pos: { x: r.pos.x + moveX, y: r.pos.y + moveY }
          };
        }).filter(r => {
          // Check if hit target
          const dist = Math.sqrt(Math.pow(r.target.x - r.pos.x, 2) + Math.pow(r.target.y - r.pos.y, 2));
          if (dist < 5) {
            // Impact!
            return false;
          }
          return r.pos.y < CANVAS_HEIGHT;
        });

        // Handle Impacts
        const hitTargets = prev.enemyRockets.filter(r => {
          const dist = Math.sqrt(Math.pow(r.target.x - r.pos.x, 2) + Math.pow(r.target.y - r.pos.y, 2));
          return dist < 5;
        });

        const nextCities = [...prev.cities];
        const nextBatteries = [...prev.batteries];
        let nextExplosions = [...prev.explosions];

        hitTargets.forEach(r => {
          // Add impact explosion
          nextExplosions.push({
            id: `exp-impact-${Date.now()}-${Math.random()}`,
            pos: r.pos,
            radius: 2,
            maxRadius: 30,
            growing: true,
            finished: false
          });

          // Deactivate target
          const cityIdx = nextCities.findIndex(c => c.pos.x === r.target.x && c.pos.y === r.target.y);
          if (cityIdx !== -1) nextCities[cityIdx].active = false;

          const batteryIdx = nextBatteries.findIndex(b => b.pos.x === r.target.x && b.pos.y === r.target.y);
          if (batteryIdx !== -1) nextBatteries[batteryIdx].active = false;
        });

        // Update Player Missiles
        const nextPlayerMissiles = prev.playerMissiles.map(m => {
          const dx = m.target.x - m.pos.x;
          const dy = m.target.y - m.pos.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          
          if (dist < m.speed) {
            return { ...m, progress: 1 };
          }

          const moveX = (dx / dist) * m.speed;
          const moveY = (dy / dist) * m.speed;
          
          return {
            ...m,
            pos: { x: m.pos.x + moveX, y: m.pos.y + moveY }
          };
        }).filter(m => {
          if (m.progress >= 1) {
            // Play net open sound
            audioManager.playNetSound();
            
            // Create explosion at target
            nextExplosions.push({
              id: `exp-player-${Date.now()}-${Math.random()}`,
              pos: m.target,
              radius: 2,
              maxRadius: m.explosionRadius,
              growing: true,
              finished: false
            });
            return false;
          }
          return true;
        });

        // Update Explosions
        nextExplosions = nextExplosions.map(e => {
          if (e.growing) {
            const nextRadius = e.radius + EXPLOSION_GROWTH_SPEED;
            if (nextRadius >= e.maxRadius) {
              return { ...e, radius: e.maxRadius, growing: false };
            }
            return { ...e, radius: nextRadius };
          } else {
            const nextRadius = e.radius - EXPLOSION_GROWTH_SPEED * 0.5;
            if (nextRadius <= 0) {
              return { ...e, radius: 0, finished: true };
            }
            return { ...e, radius: nextRadius };
          }
        }).filter(e => !e.finished);

        // Check Collision: Explosions vs Enemy Rockets
        let addedScore = 0;
        const filteredEnemyRockets = nextEnemyRockets.filter(r => {
          const isHit = nextExplosions.some(e => {
            const dx = e.pos.x - r.pos.x;
            const dy = e.pos.y - r.pos.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            return dist < e.radius;
          });
          if (isHit) {
            addedScore += 20;
            audioManager.playCatchSound();
          }
          return !isHit;
        });

        // Check Game Over / Win
        let nextStatus = prev.status;
        const activeBatteries = nextBatteries.filter(b => b.active).length;
        if (activeBatteries === 0) {
          nextStatus = GameStatus.LOST;
        } else if (prev.score + addedScore >= getTargetScore(prev.round)) {
          nextStatus = GameStatus.ROUND_END;
          audioManager.playLevelUpSound();
        }

        return {
          ...prev,
          status: nextStatus,
          score: prev.score + addedScore,
          enemyRockets: filteredEnemyRockets,
          playerMissiles: nextPlayerMissiles,
          explosions: nextExplosions,
          cities: nextCities,
          batteries: nextBatteries
        };
      });
    };

    animationFrameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationFrameId);
  }, [spawnEnemyRocket]);

  // Rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const state = stateRef.current;
      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Background - Ocean Gradient
      const bgGradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
      bgGradient.addColorStop(0, '#38bdf8'); // Surface
      bgGradient.addColorStop(1, '#0ea5e9'); // Deep
      ctx.fillStyle = bgGradient;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Draw Bubbles in background
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      for (let i = 0; i < 10; i++) {
        const bx = (Math.sin(Date.now() * 0.001 + i) * 100 + (i * 100)) % CANVAS_WIDTH;
        const by = (CANVAS_HEIGHT - (Date.now() * 0.05 + i * 50) % CANVAS_HEIGHT);
        ctx.beginPath();
        ctx.arc(bx, by, 5 + i, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Ground (Sand)
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_HEIGHT);
      for (let i = 0; i <= CANVAS_WIDTH; i += 20) {
        ctx.lineTo(i, CANVAS_HEIGHT - 20 + Math.sin(i * 0.05) * 5);
      }
      ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.fill();

      // Draw Seaweed
      const time = Date.now() * 0.002;
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = 0; i < CANVAS_WIDTH; i += 40) {
        const sx = i + Math.sin(i) * 20;
        const sy = CANVAS_HEIGHT - 15;
        const sway = Math.sin(time + i * 0.1) * 15;
        
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(sx + sway, sy - 15, sx - sway, sy - 30, sx + sway, sy - 45);
        ctx.stroke();
      }

      // Draw Cities (Coral/Anemones)
      state.cities.forEach((city, i) => {
        if (!city.active) return;
        ctx.save();
        ctx.translate(city.pos.x, city.pos.y);
        
        // Draw a cartoonish coral
        ctx.fillStyle = i % 2 === 0 ? '#f472b6' : '#a78bfa'; // Alternating pink/purple
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.arc(-10 + j * 10, -10 - (j % 2) * 10, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillRect(-15, -15, 30, 15);
        
        ctx.restore();
      });

      // Draw Batteries (Fishing Cannons)
      state.batteries.forEach(battery => {
        if (!battery.active) return;
        
        ctx.save();
        ctx.translate(battery.pos.x, battery.pos.y);
        
        // Base
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(0, 0, 25, Math.PI, 0);
        ctx.fill();

        // Cannon Body
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-10, -40, 20, 30);
        
        // Cannon Tip
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-12, -45, 24, 5);

        ctx.restore();

        // Ammo count
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(battery.ammo.toString(), battery.pos.x, battery.pos.y + 15);
      });

      // Draw Enemy Rockets (Fish & Creatures)
      state.enemyRockets.forEach(rocket => {
        ctx.save();
        ctx.translate(rocket.pos.x, rocket.pos.y);
        
        const angle = Math.atan2(rocket.target.y - rocket.pos.y, rocket.target.x - rocket.pos.x);
        ctx.rotate(angle);

        // Creature Shimmer
        const shimmer = Math.sin(Date.now() * 0.01 + rocket.pos.x) * 0.1 + 0.9;
        ctx.globalAlpha = shimmer;

        if (rocket.creatureType === 'fish') {
          ctx.fillStyle = COLORS.enemy;
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-10, 0); ctx.lineTo(-18, -6); ctx.lineTo(-18, 6); ctx.closePath(); ctx.fill();
        } else if (rocket.creatureType === 'turtle') {
          ctx.fillStyle = '#16a34a'; // Green shell
          ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#4ade80'; // Head
          ctx.beginPath(); ctx.arc(12, 0, 5, 0, Math.PI * 2); ctx.fill();
          // Flippers
          ctx.beginPath(); ctx.ellipse(-5, -8, 8, 4, Math.PI/4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(-5, 8, 8, 4, -Math.PI/4, 0, Math.PI * 2); ctx.fill();
        } else if (rocket.creatureType === 'crab') {
          ctx.fillStyle = '#ef4444'; // Red
          ctx.beginPath(); ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
          // Claws
          ctx.beginPath(); ctx.arc(10, -8, 4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(10, 8, 4, 0, Math.PI * 2); ctx.fill();
          // Legs
          ctx.lineWidth = 2; ctx.strokeStyle = '#ef4444';
          for(let i=-1; i<=1; i++) {
            ctx.beginPath(); ctx.moveTo(0, i*5); ctx.lineTo(-15, i*10); ctx.stroke();
          }
        } else if (rocket.creatureType === 'dolphin') {
          ctx.fillStyle = '#60a5fa'; // Blue
          ctx.beginPath(); ctx.ellipse(0, 0, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
          // Tail
          ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-25, -8); ctx.lineTo(-25, 8); ctx.closePath(); ctx.fill();
          // Fin
          ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(-10, -15); ctx.lineTo(-5, -5); ctx.closePath(); ctx.fill();
        } else if (rocket.creatureType === 'shark') {
          ctx.fillStyle = '#475569'; // Slate
          ctx.beginPath(); ctx.ellipse(0, 0, 25, 10, 0, 0, Math.PI * 2); ctx.fill();
          // Tail
          ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-32, -12); ctx.lineTo(-32, 12); ctx.closePath(); ctx.fill();
          // Dorsal Fin
          ctx.beginPath(); ctx.moveTo(5, -8); ctx.lineTo(-10, -22); ctx.lineTo(-5, -8); ctx.closePath(); ctx.fill();
          // Eye
          ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(15, -3, 2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'black'; ctx.beginPath(); ctx.arc(16, -3, 1, 0, Math.PI * 2); ctx.fill();
        }

        // Common Eye for simple fish
        if (rocket.creatureType === 'fish') {
          ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(6, -2, 2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'black'; ctx.beginPath(); ctx.arc(7, -2, 1, 0, Math.PI * 2); ctx.fill();
        }

        ctx.restore();
      });

      // Draw Player Missiles (Bubbles/Nets)
      state.playerMissiles.forEach(missile => {
        // Line trail
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(missile.origin.x, missile.origin.y);
        ctx.lineTo(missile.pos.x, missile.pos.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Bubble head
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(missile.pos.x, missile.pos.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.stroke();

        // Target Marker (Bubble Ring)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.beginPath();
        ctx.arc(missile.target.x, missile.target.y, 8, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Draw Explosions (Fishing Nets)
      state.explosions.forEach(explosion => {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 1.5;
        
        // Draw Net Grid (Curved for 3D effect)
        const step = explosion.radius / 5;
        ctx.beginPath();
        for (let i = -explosion.radius; i <= explosion.radius; i += step) {
          const h = Math.sqrt(Math.max(0, explosion.radius * explosion.radius - i * i));
          
          // Vertical curves
          ctx.moveTo(explosion.pos.x + i, explosion.pos.y - h);
          ctx.quadraticCurveTo(explosion.pos.x + i + (i/2), explosion.pos.y, explosion.pos.x + i, explosion.pos.y + h);
          
          // Horizontal curves
          ctx.moveTo(explosion.pos.x - h, explosion.pos.y + i);
          ctx.quadraticCurveTo(explosion.pos.x, explosion.pos.y + i + (i/2), explosion.pos.x + h, explosion.pos.y + i);
        }
        ctx.stroke();

        // Concentric Rings (Web-like)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        for (let r = step; r <= explosion.radius; r += step * 2) {
          ctx.beginPath();
          ctx.arc(explosion.pos.x, explosion.pos.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Outer Ring (Thicker Rope)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(explosion.pos.x, explosion.pos.y, explosion.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Knots at intersections
        ctx.fillStyle = 'white';
        for (let i = -explosion.radius; i <= explosion.radius; i += step * 2) {
          for (let j = -explosion.radius; j <= explosion.radius; j += step * 2) {
            if (i*i + j*j <= explosion.radius * explosion.radius) {
              ctx.beginPath();
              ctx.arc(explosion.pos.x + i, explosion.pos.y + j, 1.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Fill with light blue shimmer
        const shimmer = Math.sin(Date.now() * 0.01) * 0.1 + 0.2;
        ctx.fillStyle = `rgba(125, 211, 252, ${shimmer})`;
        ctx.fill();
        ctx.restore();
      });

      // Draw Charge Indicator
      const currentCharge = chargeRef.current;
      if (currentCharge && state.status === GameStatus.PLAYING) {
        const duration = Date.now() - currentCharge.startTime;
        let activeConfig = CHARGE_CONFIG[0];
        for (const config of CHARGE_CONFIG) {
          if (duration >= config.time) activeConfig = config;
        }

        const radius = EXPLOSION_MAX_RADIUS * activeConfig.radiusMult;
        
        // Target Circle
        ctx.strokeStyle = activeConfig.level === 3 ? '#f59e0b' : activeConfig.level === 2 ? '#fbbf24' : '#ffffff';
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(currentCharge.pos.x, currentCharge.pos.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Charge Bar near cannon
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(currentCharge.pos.x - 30, currentCharge.pos.y + radius + 10, 60, 6);
        const barWidth = Math.min(1, duration / 1200) * 60;
        ctx.fillStyle = activeConfig.level === 3 ? '#f59e0b' : '#fbbf24';
        ctx.fillRect(currentCharge.pos.x - 30, currentCharge.pos.y + radius + 10, barWidth, 6);
      }

      requestAnimationFrame(render);
    };

    const animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  const handlePress = (e: React.MouseEvent | React.TouchEvent) => {
    if (e.cancelable) e.preventDefault();
    if (gameState.status !== GameStatus.PLAYING) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    setCharge({ startTime: Date.now(), pos: { x, y } });
  };

  const handleMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!charge) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    setCharge(prev => prev ? { ...prev, pos: { x, y } } : null);
  };

  const handleRelease = () => {
    if (!charge) return;

    const duration = Date.now() - charge.startTime;
    let activeConfig = CHARGE_CONFIG[0];
    for (const config of CHARGE_CONFIG) {
      if (duration >= config.time) activeConfig = config;
    }

    const { x, y } = charge.pos;
    setCharge(null);

    // Find best battery
    const availableBatteries = gameState.batteries
      .filter(b => b.active && b.ammo >= activeConfig.ammoCost)
      .sort((a, b) => {
        const distA = Math.sqrt(Math.pow(a.pos.x - x, 2) + Math.pow(a.pos.y - y, 2));
        const distB = Math.sqrt(Math.pow(b.pos.x - x, 2) + Math.pow(b.pos.y - y, 2));
        return distA - distB;
      });

    if (availableBatteries.length > 0) {
      const battery = availableBatteries[0];
      
      const newMissile: PlayerMissile = {
        id: `player-${Date.now()}-${Math.random()}`,
        pos: { ...battery.pos },
        origin: { ...battery.pos },
        target: { x, y },
        speed: PLAYER_MISSILE_SPEED,
        progress: 0,
        explosionRadius: EXPLOSION_MAX_RADIUS * activeConfig.radiusMult
      };

      setGameState(prev => ({
        ...prev,
        batteries: prev.batteries.map(b => b.id === battery.id ? { ...b, ammo: b.ammo - activeConfig.ammoCost } : b),
        playerMissiles: [...prev.playerMissiles, newMissile]
      }));
    }
  };

  const toggleLanguage = () => {
    setGameState(prev => ({ ...prev, language: prev.language === 'zh' ? 'en' : 'zh' }));
  };

  const t = {
    title: gameState.language === 'zh' ? '捕鱼达人-孔祥李' : 'Fishing Master - Kong Xiangli',
    score: gameState.language === 'zh' ? '捕获' : 'Catch',
    round: gameState.language === 'zh' ? '关卡' : 'Level',
    next: gameState.language === 'zh' ? '下一关' : 'Next Level',
    start: gameState.language === 'zh' ? '开始捕鱼' : 'Start Fishing',
    win: gameState.language === 'zh' ? '大丰收！' : 'Big Catch!',
    lose: gameState.language === 'zh' ? '鱼跑了' : 'Fish Escaped',
    restart: gameState.language === 'zh' ? '再来一网' : 'Try Again',
    ammo: gameState.language === 'zh' ? '渔网' : 'Nets',
    target: gameState.language === 'zh' ? '目标' : 'Target',
    instruction: gameState.language === 'zh' ? '长按屏幕蓄力发射渔网' : 'Long press to charge and launch nets'
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0a0a0a] text-white font-mono p-4">
      {/* Header */}
      <div className="w-full max-w-[800px] flex justify-between items-end mb-4 border-b border-white/10 pb-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tighter text-emerald-500 uppercase">{t.title}</h1>
          <p className="text-[10px] text-zinc-500 uppercase tracking-widest">{t.instruction}</p>
        </div>
        <div className="flex gap-4 items-end">
          <div className="text-right">
            <span className="block text-[10px] text-zinc-500 uppercase">{t.score}</span>
            <span className="text-xl font-bold text-emerald-400 leading-none">{gameState.score} / {getTargetScore(gameState.round)}</span>
          </div>
          <div className="text-right border-l border-white/10 pl-4">
            <span className="block text-[10px] text-zinc-500 uppercase">{t.round}</span>
            <span className="text-xl font-bold text-blue-400 leading-none">{gameState.round}</span>
          </div>
          <button 
            onClick={toggleLanguage}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors border border-white/10"
          >
            <Languages size={18} className="text-zinc-400" />
          </button>
        </div>
      </div>

      {/* Game Area */}
      <div className="relative w-full max-w-[800px] aspect-[4/3] bg-black rounded-xl overflow-hidden shadow-2xl border border-white/5">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="w-full h-full cursor-crosshair touch-none"
          onMouseDown={handlePress}
          onMouseMove={handleMove}
          onMouseUp={handleRelease}
          onMouseLeave={handleRelease}
          onTouchStart={handlePress}
          onTouchMove={handleMove}
          onTouchEnd={handleRelease}
        />

        {/* Overlays */}
        {gameState.status !== GameStatus.PLAYING && (
          <div className={`absolute inset-0 flex flex-col items-center justify-center p-8 text-center overflow-hidden ${gameState.status === GameStatus.START ? 'bg-gradient-to-b from-sky-400 to-blue-600' : 'bg-black/80 backdrop-blur-sm'}`}>
            {gameState.status === GameStatus.START && (
              <>
                {/* Bubble Animation for Start Screen */}
                <div className="absolute inset-0 pointer-events-none">
                  {[...Array(15)].map((_, i) => (
                    <div 
                      key={i}
                      className="absolute bg-white/20 rounded-full animate-bubble"
                      style={{
                        width: `${Math.random() * 30 + 10}px`,
                        height: `${Math.random() * 30 + 10}px`,
                        left: `${Math.random() * 100}%`,
                        bottom: '-50px',
                        animationDelay: `${Math.random() * 5}s`,
                        animationDuration: `${Math.random() * 5 + 5}s`
                      }}
                    />
                  ))}
                </div>
                <div className="relative z-10 space-y-6 animate-in fade-in zoom-in duration-500">
                  <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mx-auto border border-white/40 shadow-xl">
                    <Zap size={48} className="text-yellow-300 fill-yellow-300" />
                  </div>
                  <h2 className="text-5xl font-black tracking-tighter uppercase text-white drop-shadow-lg italic">{t.title}</h2>
                  <p className="text-blue-100 font-bold tracking-widest uppercase">{t.instruction}</p>
                  <button 
                    onClick={initGame}
                    className="px-10 py-5 bg-yellow-400 hover:bg-yellow-300 text-blue-900 font-black text-xl rounded-full transition-all hover:scale-110 active:scale-95 shadow-2xl animate-pulse uppercase tracking-tighter"
                  >
                    {t.start}
                  </button>
                </div>
              </>
            )}

            {gameState.status === GameStatus.ROUND_END && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="w-24 h-24 bg-blue-500/20 rounded-full flex items-center justify-center mx-auto border border-blue-500/50">
                  <Trophy size={48} className="text-blue-500" />
                </div>
                <h2 className="text-5xl font-black text-blue-400 uppercase italic">{t.round} {gameState.round} {gameState.language === 'zh' ? '完成' : 'Complete'}</h2>
                <p className="text-zinc-400">{t.score}: {gameState.score}</p>
                <button 
                  onClick={nextLevel}
                  className="flex items-center gap-2 px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-full transition-all hover:scale-105 active:scale-95"
                >
                  <ChevronRight size={20} />
                  {t.next}
                </button>
              </div>
            )}

            {gameState.status === GameStatus.WON && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="w-24 h-24 bg-yellow-500/20 rounded-full flex items-center justify-center mx-auto border border-yellow-500/50">
                  <Trophy size={48} className="text-yellow-500" />
                </div>
                <h2 className="text-5xl font-black text-yellow-500 uppercase italic">{t.win}</h2>
                <p className="text-zinc-400">{t.score}: {gameState.score}</p>
                <button 
                  onClick={initGame}
                  className="flex items-center gap-2 px-8 py-4 bg-white text-black font-bold rounded-full transition-all hover:scale-105 active:scale-95"
                >
                  <RotateCcw size={20} />
                  {t.restart}
                </button>
              </div>
            )}

            {gameState.status === GameStatus.LOST && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="w-24 h-24 bg-red-500/20 rounded-full flex items-center justify-center mx-auto border border-red-500/50">
                  <Skull size={48} className="text-red-500" />
                </div>
                <h2 className="text-5xl font-black text-red-500 uppercase italic">{t.lose}</h2>
                <p className="text-zinc-400">{t.score}: {gameState.score}</p>
                <button 
                  onClick={initGame}
                  className="flex items-center gap-2 px-8 py-4 bg-red-600 hover:bg-red-500 text-white font-bold rounded-full transition-all hover:scale-105 active:scale-95"
                >
                  <RotateCcw size={20} />
                  {t.restart}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Stats */}
      <div className="w-full max-w-[800px] grid grid-cols-3 gap-4 mt-6">
        {gameState.batteries.map((b, i) => (
          <div key={b.id} className={`p-4 rounded-xl border transition-all ${b.active ? 'bg-zinc-900/50 border-white/10' : 'bg-red-950/20 border-red-900/50 opacity-50'}`}>
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-tighter">
                {i === 0 ? (gameState.language === 'zh' ? '左翼炮台' : 'LEFT BATTERY') : 
                 i === 1 ? (gameState.language === 'zh' ? '中央核心' : 'CENTER CORE') : 
                 (gameState.language === 'zh' ? '右翼炮台' : 'RIGHT BATTERY')}
              </span>
              <div className={`w-2 h-2 rounded-full ${b.active ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
            </div>
            <div className="flex items-end gap-2">
              <span className="text-2xl font-bold leading-none">{b.ammo}</span>
              <span className="text-xs text-zinc-600 mb-1">/ {b.maxAmmo}</span>
            </div>
            <div className="w-full h-1 bg-zinc-800 rounded-full mt-3 overflow-hidden">
              <div 
                className={`h-full transition-all duration-500 ${b.ammo < 5 ? 'bg-red-500' : 'bg-blue-500'}`}
                style={{ width: `${(b.ammo / b.maxAmmo) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Game;
