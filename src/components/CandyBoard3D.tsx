import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCandyResourcePool, CandyResourcePool } from '../game/candyMeshes';
import {
  applyGravityAndRefill,
  applyHammerAt,
  canSwapCells,
  checkSpecialComboSwap,
  countFrosting,
  countJelly,
  createInitialBoard,
  executeSpecialCombo,
  findMatchGroups,
  findValidMoves,
  resolveMatchesOnBoard,
  shuffleBoardInPlace,
} from '../game/engine';
import { createCandyFactoryBackdrop } from '../game/factoryScene';
import { soundEngine } from '../game/sound';
import {
  BOARD_ANGLE_PRESETS,
  BoardAngleId,
  BoardCoord,
  BoosterType,
  CANDY_HEX,
  CandyColor,
  CellData,
  GameHudState,
  LevelConfig,
  SpecialType,
  VfxEvent,
} from '../game/types';

export interface CandyBoard3DHandle {
  triggerHint: () => void;
  triggerShuffle: (free?: boolean) => void;
  restartLevel: () => void;
  resetCamera: () => void;
}

interface CandyBoard3DProps {
  levelConfig: LevelConfig;
  boardAngle: BoardAngleId;
  activeBooster: BoosterType | null;
  boosters: Record<BoosterType, number>;
  onHudUpdate: (hud: GameHudState) => void;
  onBoosterUsed: (booster: BoosterType) => void;
  onCancelBooster: () => void;
  onCallout: (text: string, subtext: string | undefined, color: string) => void;
  onLevelComplete: (score: number, stars: number) => void;
  onLevelFailed: (score: number) => void;
}

interface CandyVisual {
  id: number;
  group: THREE.Group;
  color: CandyColor;
  special: SpecialType;
  row: number;
  col: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  squash: number;
  popScale: number;
  isDying: boolean;
}

interface ActiveLaser {
  group: THREE.Group;
  age: number;
  duration: number;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  age: number;
  life: number;
  color: THREE.Color;
}

const CELL_SIZE = 1.02;
const MAX_PARTICLES = 260;

// Reusable module-scope math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _boardPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _rayHit = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const COMBO_CALLOUTS: { text: string; color: string }[] = [
  { text: 'Sweet!', color: '#ff66b5' },
  { text: 'Tasty!', color: '#ffb830' },
  { text: 'Delicious!', color: '#38bdf8' },
  { text: 'Divine!', color: '#c084fc' },
  { text: 'Sugar Crush!', color: '#ff4da6' },
];

export const CandyBoard3D = React.forwardRef<CandyBoard3DHandle, CandyBoard3DProps>(
  function CandyBoard3D(
    {
      levelConfig,
      boardAngle,
      activeBooster,
      boosters,
      onHudUpdate,
      onBoosterUsed,
      onCancelBooster,
      onCallout,
      onLevelComplete,
      onLevelFailed,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    // Keep latest props in refs so the single WebGL lifecycle never tears down
    const propsRef = useRef({
      levelConfig,
      boardAngle,
      activeBooster,
      boosters,
      onHudUpdate,
      onBoosterUsed,
      onCancelBooster,
      onCallout,
      onLevelComplete,
      onLevelFailed,
    });
    propsRef.current = {
      levelConfig,
      boardAngle,
      activeBooster,
      boosters,
      onHudUpdate,
      onBoosterUsed,
      onCancelBooster,
      onCallout,
      onLevelComplete,
      onLevelFailed,
    };

    const controllerRef = useRef<{
      loadLevel: (cfg: LevelConfig) => void;
      setCameraPreset: (angleId: BoardAngleId) => void;
      triggerHint: () => void;
      triggerShuffle: (free?: boolean) => void;
      syncBoosterHighlight: (b: BoosterType | null) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      triggerHint: () => controllerRef.current?.triggerHint(),
      triggerShuffle: (free?: boolean) => controllerRef.current?.triggerShuffle(free),
      restartLevel: () => controllerRef.current?.loadLevel(propsRef.current.levelConfig),
      resetCamera: () => controllerRef.current?.setCameraPreset(propsRef.current.boardAngle),
    }));

    // React to levelConfig changes without recreating WebGLRenderer
    useEffect(() => {
      controllerRef.current?.loadLevel(levelConfig);
    }, [levelConfig]);

    // React to board angle preset changes smoothly
    useEffect(() => {
      controllerRef.current?.setCameraPreset(boardAngle);
    }, [boardAngle]);

    useEffect(() => {
      controllerRef.current?.syncBoosterHighlight(activeBooster);
    }, [activeBooster]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();

      // --- 1. Renderer & Scene Setup ---
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1b0b18);
      scene.fog = new THREE.FogExp2(0x1b0b18, 0.024);

      // Mandatory Studio Environment Reflection (RoomEnvironment)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      // Camera & OrbitControls
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 0.05, 11.9);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = false;
      controls.minDistance = 7.6;
      controls.maxDistance = 20;
      controls.maxPolarAngle = Math.PI * 0.72;
      controls.minPolarAngle = Math.PI * 0.14;
      controls.target.set(0, -0.05, 0);
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      controls.enabled = false;

      // Warm Candy Factory 3-Point + Caramel Bounce Studio Lighting
      const hemiLight = new THREE.HemisphereLight(0xdcebff, 0x6b2818, 1.05);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.45);
      keyLight.position.set(5, 9, 12);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.left = -8;
        keyLight.shadow.camera.right = 8;
        keyLight.shadow.camera.top = 8;
        keyLight.shadow.camera.bottom = -8;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xff4db8, 1.65);
      rimLight.position.set(-7, 3, -5);
      scene.add(rimLight);

      const caramelBounce = new THREE.DirectionalLight(0xffa066, 0.85);
      caramelBounce.position.set(0, -5, 9);
      scene.add(caramelBounce);

      // Resource Pools & Candy Factory Backdrop
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
      const candyPool: CandyResourcePool = createCandyResourcePool(isSoftwareGl, maxAnisotropy);
      const factory = createCandyFactoryBackdrop(isSoftwareGl, maxAnisotropy);
      scene.add(factory.group);

      // Scene Groups for Board, Candies, Obstacles, Selection, VFX
      const boardRoot = new THREE.Group();
      scene.add(boardRoot);

      const frameGroup = new THREE.Group();
      const jellyGroup = new THREE.Group();
      const candyLayer = new THREE.Group();
      const obstacleLayer = new THREE.Group();
      const proxyLayer = new THREE.Group();
      const vfxLayer = new THREE.Group();
      boardRoot.add(frameGroup, jellyGroup, candyLayer, obstacleLayer, proxyLayer, vfxLayer);

      // Selection Ring & Hover Highlight
      const selectRingGeo = new THREE.TorusGeometry(0.45, 0.055, 12, 32);
      const selectRingMat = new THREE.MeshBasicMaterial({
        color: 0xffe44d,
        transparent: true,
        opacity: 0.95,
      });
      const selectRing = new THREE.Mesh(selectRingGeo, selectRingMat);
      selectRing.visible = false;
      selectRing.position.z = 0.44;
      boardRoot.add(selectRing);

      const hoverTileGeo = new THREE.RingGeometry(0.39, 0.47, 28);
      const hoverTileMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      });
      const hoverRing = new THREE.Mesh(hoverTileGeo, hoverTileMat);
      hoverRing.visible = false;
      hoverRing.position.z = 0.42;
      boardRoot.add(hoverRing);

      // Shared Board Tile Materials (translucent deep navy glass + bright glowing frosted ice-blue rim!)
      const tileMatA = new THREE.MeshPhysicalMaterial({
        color: 0x1c2b4f,
        emissive: 0x0b1635,
        emissiveIntensity: 0.42,
        roughness: 0.18,
        metalness: 0.14,
        clearcoat: 0.95,
        transparent: true,
        opacity: 0.84,
      });
      const tileMatB = new THREE.MeshPhysicalMaterial({
        color: 0x243966,
        emissive: 0x10224a,
        emissiveIntensity: 0.46,
        roughness: 0.18,
        metalness: 0.14,
        clearcoat: 0.95,
        transparent: true,
        opacity: 0.84,
      });
      const frameBezelMat = new THREE.MeshPhysicalMaterial({
        color: 0xa8e0ff,
        emissive: 0x5ab8ff,
        emissiveIntensity: 0.72,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1.0,
      });
      const tileBoxGeo = new THREE.BoxGeometry(0.95, 0.95, 0.28);
      const bezelBoxGeo = new THREE.BoxGeometry(1.16, 1.16, 0.22);
      const proxyGeo = new THREE.BoxGeometry(0.98, 0.98, 0.72);
      const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

      // --- Instanced Particle Pool (Glossy Sugar Shards) ---
      const particleGeo = new THREE.OctahedronGeometry(0.11, 0);
      const particleMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 1.0,
      });
      const particleInst = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
      particleInst.frustumCulled = false;
      vfxLayer.add(particleInst);

      const particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 0,
        age: 0,
        life: 0.6,
        color: new THREE.Color(0xffffff),
      }));
      let particleCursor = 0;

      // Initialize all instance scales to 0 so unused particles never render
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      for (let i = 0; i < MAX_PARTICLES; i++) {
        particleInst.setMatrixAt(i, _dummy.matrix);
        particleInst.setColorAt(i, particles[i].color);
      }
      particleInst.instanceMatrix.needsUpdate = true;
      if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;

      // Active Lasers & Shockwaves
      const activeLasers: ActiveLaser[] = [];
      const laserCoreGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 12);
      const laserGlowGeo = new THREE.CylinderGeometry(0.32, 0.32, 1, 12);
      const shockRingGeo = new THREE.TorusGeometry(0.5, 0.07, 10, 32);
      const flareStarGeo = new THREE.OctahedronGeometry(0.42, 0);

      // --- Mutable Game State ---
      let currentConfig: LevelConfig = propsRef.current.levelConfig;
      let board: CellData[][] = [];
      let movesLeft = 20;
      let score = 0;
      let collectedObjective = 0;
      let comboCount = 0;
      let gameStatus: 'playing' | 'won' | 'lost' = 'playing';
      let isAnimating = false;
      let selectedCoord: BoardCoord | null = null;
      let hintPair: [BoardCoord, BoardCoord] | null = null;
      let idleSeconds = 0;
      let cameraShake = 0;
      let destroyed = false;

      // Visual Maps
      const candyVisuals = new Map<number, CandyVisual>();
      const jellyMeshes = new Map<string, THREE.Mesh>();
      const frostingMeshes = new Map<string, THREE.Group>();
      const licoriceMeshes = new Map<string, THREE.Group>();
      const proxyMeshes: THREE.Mesh[] = [];

      // Camera Preset Smooth Transition State
      let desiredCamPos = new THREE.Vector3(0, 0.25, 13.6);
      let desiredCamTarget = new THREE.Vector3(0, 0, 0);
      let desiredFov = 40;
      let isTransitioningCamera = false;
      let isOrbitMode = propsRef.current.boardAngle === 'orbit';

      controls.addEventListener('start', () => {
        isTransitioningCamera = false;
      });

      const cellToWorld = (r: number, c: number): [number, number] => {
        const rows = currentConfig.rows;
        const cols = currentConfig.cols;
        const x = (c - (cols - 1) / 2) * CELL_SIZE;
        const y = ((rows - 1) / 2 - r) * CELL_SIZE;
        return [x, y];
      };

      const computeBoardDistanceMultiplier = (): number => {
        const aspect = camera.aspect || 1;
        const maxDim = Math.max(currentConfig.cols, currentConfig.rows);
        const baseScale = maxDim / 8.5;
        const portraitBoost = aspect < 1.15 ? 1.18 / Math.max(0.62, aspect) : 1.0;
        return baseScale * portraitBoost;
      };

      const setCameraPreset = (angleId: BoardAngleId) => {
        const preset =
          BOARD_ANGLE_PRESETS.find((p) => p.id === angleId) || BOARD_ANGLE_PRESETS[0];
        const distMult = computeBoardDistanceMultiplier();
        desiredCamPos.set(
          preset.position[0] * distMult,
          preset.position[1] * distMult,
          preset.position[2] * distMult
        );
        desiredCamTarget.set(preset.target[0], preset.target[1], preset.target[2]);
        desiredFov = preset.fov;
        isTransitioningCamera = true;
        isOrbitMode = angleId === 'orbit';
        controls.enabled = isOrbitMode;
      };

      const emitHud = () => {
        let remaining = 0;
        if (currentConfig.objective.type === 'jelly') {
          remaining = countJelly(board);
        } else if (currentConfig.objective.type === 'frosting') {
          remaining = countFrosting(board);
        } else if (currentConfig.objective.type === 'collect') {
          remaining = Math.max(0, currentConfig.objective.target - collectedObjective);
        } else {
          remaining = Math.max(0, currentConfig.objective.target - score);
        }

        propsRef.current.onHudUpdate({
          levelNumber: currentConfig.levelNumber,
          levelName: currentConfig.name,
          shapeName: currentConfig.shapeName,
          movesLeft,
          score,
          starThresholds: currentConfig.starThresholds,
          objective: currentConfig.objective,
          objectiveRemaining: remaining,
          objectiveCollected: collectedObjective,
          comboCount,
          status: gameStatus,
          activeBooster: propsRef.current.activeBooster,
          boosters: propsRef.current.boosters,
          isAnimating,
        });
      };

      const spawnParticles = (
        wx: number,
        wy: number,
        wz: number,
        hexColor: string,
        count: number,
        speedScale = 1
      ) => {
        for (let i = 0; i < count; i++) {
          const p = particles[particleCursor];
          particleCursor = (particleCursor + 1) % MAX_PARTICLES;
          p.active = true;
          p.pos.set(wx + (Math.random() - 0.5) * 0.25, wy + (Math.random() - 0.5) * 0.25, wz + 0.2);
          const angle = Math.random() * Math.PI * 2;
          const speed = (1.6 + Math.random() * 3.8) * speedScale;
          p.vel.set(
            Math.cos(angle) * speed,
            Math.sin(angle) * speed + 1.5 * speedScale,
            (Math.random() * 2.8 + 0.5) * speedScale
          );
          p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
          p.rotVel.set(
            (Math.random() - 0.5) * 14,
            (Math.random() - 0.5) * 14,
            (Math.random() - 0.5) * 14
          );
          p.scale = 0.65 + Math.random() * 0.9;
          p.age = 0;
          p.life = 0.42 + Math.random() * 0.35;
          p.color.set(hexColor);
        }
      };

      const colorToHex = (c: VfxEvent['color']): string => {
        if (c === 'magenta') return '#ff4da6';
        if (c === 'rainbow') return '#ff66d9';
        if (c === 'cream') return '#fff1d6';
        if (c === 'ice') return '#7dd3fc';
        return CANDY_HEX[c];
      };

      const spawnLaserBeam = (
        wx: number,
        wy: number,
        horizontal: boolean,
        hex: string,
        thickness = 1
      ) => {
        const group = new THREE.Group();
        const span = Math.max(currentConfig.cols, currentConfig.rows) * CELL_SIZE + 2.0;

        const coreMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const glowMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(hex),
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0xff6ee6,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });

        const core = new THREE.Mesh(laserCoreGeo, coreMat);
        core.scale.set(thickness * 1.15, span, thickness * 1.15);
        const glow = new THREE.Mesh(laserGlowGeo, glowMat);
        glow.scale.set(thickness * 1.65, span, thickness * 1.65);
        const halo = new THREE.Mesh(laserGlowGeo, haloMat);
        halo.scale.set(thickness * 2.4, span, thickness * 2.4);

        if (horizontal) {
          core.rotation.z = Math.PI / 2;
          glow.rotation.z = Math.PI / 2;
          halo.rotation.z = Math.PI / 2;
        }

        const star = new THREE.Mesh(flareStarGeo, coreMat);
        star.scale.setScalar(1.6 * thickness);
        group.add(halo, glow, core, star);
        group.position.set(wx, wy, 0.62);
        vfxLayer.add(group);
        activeLasers.push({ group, age: 0, duration: 0.52 });
      };

      const spawnColorBeam = (
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        hex: string
      ) => {
        const group = new THREE.Group();
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (len < 0.05) return;

        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(hex),
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const beam = new THREE.Mesh(laserCoreGeo, mat);
        beam.scale.set(0.65, len, 0.65);
        beam.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.6);
        beam.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;

        group.add(beam);
        vfxLayer.add(group);
        activeLasers.push({ group, age: 0, duration: 0.36 });
      };

      const spawnShockwave = (wx: number, wy: number, hex: string, maxScale = 2.6) => {
        const group = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(hex),
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(shockRingGeo, mat);
        ring.userData.maxScale = maxScale;
        group.add(ring);
        group.position.set(wx, wy, 0.5);
        vfxLayer.add(group);
        activeLasers.push({ group, age: 0, duration: 0.38 });
      };

      const triggerVfxEvents = (events: VfxEvent[]) => {
        let playedLaser = false;
        let playedBlast = false;
        let playedBomb = false;
        let playedCrunch = false;

        for (const ev of events) {
          const [wx, wy] = cellToWorld(ev.row, ev.col);
          const hex = colorToHex(ev.color);

          if (ev.type === 'pop') {
            spawnParticles(wx, wy, 0.2, hex, 7, 1.0);
          } else if (ev.type === 'frosting-break') {
            spawnParticles(wx, wy, 0.25, '#fff3db', 11, 1.15);
            if (!playedCrunch) {
              soundEngine.playCrunch();
              playedCrunch = true;
            }
          } else if (ev.type === 'licorice-break') {
            spawnParticles(wx, wy, 0.3, '#8b4bc7', 10, 1.1);
            if (!playedCrunch) {
              soundEngine.playCrunch();
              playedCrunch = true;
            }
          } else if (ev.type === 'jelly-clear') {
            spawnParticles(wx, wy, 0.1, '#7dd3fc', 8, 0.9);
          } else if (ev.type === 'laser-h') {
            spawnLaserBeam(wx, wy, true, '#ff4da6', 1.0);
            spawnShockwave(wx, wy, '#ff7ac6', 2.4);
            cameraShake = Math.max(cameraShake, 0.18);
            if (!playedLaser) {
              soundEngine.playLaser();
              playedLaser = true;
            }
          } else if (ev.type === 'laser-v') {
            spawnLaserBeam(wx, wy, false, '#ff4da6', 1.0);
            spawnShockwave(wx, wy, '#ff7ac6', 2.4);
            cameraShake = Math.max(cameraShake, 0.18);
            if (!playedLaser) {
              soundEngine.playLaser();
              playedLaser = true;
            }
          } else if (ev.type === 'laser-cross') {
            // Iconic magenta glowing cross-beam from screenshot!
            spawnLaserBeam(wx, wy, true, '#ff3ca8', 1.35);
            spawnLaserBeam(wx, wy, false, '#ff3ca8', 1.35);
            spawnShockwave(wx, wy, '#ffffff', 3.4);
            spawnParticles(wx, wy, 0.3, '#ff66c4', 24, 1.5);
            cameraShake = Math.max(cameraShake, 0.32);
            if (!playedLaser) {
              soundEngine.playLaser();
              playedLaser = true;
            }
          } else if (ev.type === 'laser-mega-cross') {
            for (let d = -1; d <= 1; d++) {
              spawnLaserBeam(wx, wy + d * CELL_SIZE, true, '#ff42b3', 1.15);
              spawnLaserBeam(wx + d * CELL_SIZE, wy, false, '#ff42b3', 1.15);
            }
            spawnShockwave(wx, wy, '#ffffff', 4.6);
            spawnParticles(wx, wy, 0.35, '#ff85d0', 30, 1.8);
            cameraShake = Math.max(cameraShake, 0.42);
            if (!playedLaser) {
              soundEngine.playLaser();
              playedLaser = true;
            }
          } else if (ev.type === 'wrapped-blast') {
            spawnShockwave(wx, wy, hex, 3.6);
            spawnParticles(wx, wy, 0.3, hex, 22, 1.5);
            cameraShake = Math.max(cameraShake, 0.28);
            if (!playedBlast) {
              soundEngine.playBlast();
              playedBlast = true;
            }
          } else if (ev.type === 'color-beam' && ev.targetRow !== undefined && ev.targetCol !== undefined) {
            const [tx, ty] = cellToWorld(ev.targetRow, ev.targetCol);
            spawnColorBeam(wx, wy, tx, ty, hex);
            spawnParticles(tx, ty, 0.25, hex, 6, 1.1);
            cameraShake = Math.max(cameraShake, 0.22);
            if (!playedBomb) {
              soundEngine.playColorBomb();
              playedBomb = true;
            }
          } else if (ev.type === 'shockwave') {
            spawnShockwave(wx, wy, hex, 2.1);
          } else if (ev.type === 'supernova') {
            spawnShockwave(wx, wy, '#ffffff', 7.5);
            spawnShockwave(wx, wy, '#ff4da6', 6.2);
            spawnParticles(wx, wy, 0.4, '#ff77cc', 45, 2.2);
            cameraShake = Math.max(cameraShake, 0.5);
            soundEngine.playColorBomb();
            soundEngine.playBlast();
          }
        }
      };

      const clearGroupChildren = (g: THREE.Group) => {
        while (g.children.length > 0) {
          g.remove(g.children[0]);
        }
      };

      const rebuildBoardVisuals = () => {
        clearGroupChildren(frameGroup);
        clearGroupChildren(jellyGroup);
        clearGroupChildren(candyLayer);
        clearGroupChildren(obstacleLayer);
        clearGroupChildren(proxyLayer);
        candyVisuals.clear();
        jellyMeshes.clear();
        frostingMeshes.clear();
        licoriceMeshes.clear();
        proxyMeshes.length = 0;

        const rows = currentConfig.rows;
        const cols = currentConfig.cols;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cell = board[r][c];
            if (!cell.active) continue;
            const [wx, wy] = cellToWorld(r, c);

            // Outer glowing icy-blue bezel behind each active tile
            const bezel = new THREE.Mesh(bezelBoxGeo, frameBezelMat);
            bezel.position.set(wx, wy, -0.26);
            frameGroup.add(bezel);

            // Inner frosted board tile
            const tile = new THREE.Mesh(tileBoxGeo, (r + c) % 2 === 0 ? tileMatA : tileMatB);
            tile.position.set(wx, wy, -0.14);
            tile.receiveShadow = !isSoftwareGl;
            frameGroup.add(tile);

            // Invisible raycast proxy box
            const proxy = new THREE.Mesh(proxyGeo, proxyMat);
            proxy.position.set(wx, wy, 0.16);
            proxy.userData = { row: r, col: c };
            proxyLayer.add(proxy);
            proxyMeshes.push(proxy);
          }
        }

        syncDynamicCellVisuals(true);
      };

      const syncDynamicCellVisuals = (initialDrop = false) => {
        const rows = currentConfig.rows;
        const cols = currentConfig.cols;
        const seenIds = new Set<number>();

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cell = board[r][c];
            if (!cell.active) continue;
            const k = `${r},${c}`;
            const [wx, wy] = cellToWorld(r, c);

            // Jelly visual sync
            const existingJelly = jellyMeshes.get(k);
            if (cell.jelly > 0) {
              if (!existingJelly || existingJelly.userData.layers !== cell.jelly) {
                if (existingJelly) jellyGroup.remove(existingJelly);
                const jm = candyPool.createJellyMesh(cell.jelly);
                jm.position.set(wx, wy, -0.02);
                jm.userData.layers = cell.jelly;
                jellyGroup.add(jm);
                jellyMeshes.set(k, jm);
              }
            } else if (existingJelly) {
              jellyGroup.remove(existingJelly);
              jellyMeshes.delete(k);
            }

            // Frosting visual sync
            const existingFrost = frostingMeshes.get(k);
            if (cell.frosting > 0) {
              if (!existingFrost || existingFrost.userData.layers !== cell.frosting) {
                if (existingFrost) obstacleLayer.remove(existingFrost);
                const fm = candyPool.createFrostingGroup(cell.frosting);
                fm.position.set(wx, wy, 0.15);
                fm.userData.layers = cell.frosting;
                obstacleLayer.add(fm);
                frostingMeshes.set(k, fm);
              }
            } else if (existingFrost) {
              obstacleLayer.remove(existingFrost);
              frostingMeshes.delete(k);
            }

            // Licorice X-cage sync
            const existingLic = licoriceMeshes.get(k);
            if (cell.licorice) {
              if (!existingLic) {
                const lm = candyPool.createLicoriceCageGroup();
                lm.position.set(wx, wy, 0.12);
                obstacleLayer.add(lm);
                licoriceMeshes.set(k, lm);
              }
            } else if (existingLic) {
              obstacleLayer.remove(existingLic);
              licoriceMeshes.delete(k);
            }

            // Candy visual sync
            if (cell.candy) {
              seenIds.add(cell.candy.id);
              let vis = candyVisuals.get(cell.candy.id);
              if (
                !vis ||
                vis.color !== cell.candy.color ||
                vis.special !== cell.candy.special
              ) {
                if (vis) {
                  candyLayer.remove(vis.group);
                }
                const group = candyPool.createCandyGroup(cell.candy.color, cell.candy.special);
                const startY = initialDrop ? wy + 3.2 + (rows - r) * 0.45 : wy;
                group.position.set(wx, startY, 0.24);
                candyLayer.add(group);
                vis = {
                  id: cell.candy.id,
                  group,
                  color: cell.candy.color,
                  special: cell.candy.special,
                  row: r,
                  col: c,
                  targetX: wx,
                  targetY: wy,
                  targetZ: 0.24,
                  squash: initialDrop ? 0.22 : 0,
                  popScale: 1,
                  isDying: false,
                };
                candyVisuals.set(cell.candy.id, vis);
              } else {
                vis.row = r;
                vis.col = c;
                vis.targetX = wx;
                vis.targetY = wy;
                vis.targetZ = 0.24;
                vis.isDying = false;
              }
            }
          }
        }

        // Remove visuals for candies cleared from board
        for (const [id, vis] of candyVisuals.entries()) {
          if (!seenIds.has(id)) {
            vis.isDying = true;
          }
        }
      };

      const sleep = (ms: number) =>
        new Promise<void>((resolve) => {
          window.setTimeout(() => resolve(), ms);
        });

      const checkObjectiveCompleted = (): boolean => {
        if (currentConfig.objective.type === 'jelly') return countJelly(board) === 0;
        if (currentConfig.objective.type === 'frosting') return countFrosting(board) === 0;
        if (currentConfig.objective.type === 'collect')
          return collectedObjective >= currentConfig.objective.target;
        return score >= currentConfig.objective.target;
      };

      const computeStars = (finalScore: number): number => {
        const [s1, s2, s3] = currentConfig.starThresholds;
        if (finalScore >= s3) return 3;
        if (finalScore >= s2) return 2;
        if (finalScore >= s1) return 1;
        return 1;
      };

      const runCascadeLoop = async (preferredCoords: BoardCoord[] = []) => {
        let localCombo = comboCount;
        let firstPass = true;

        while (!destroyed) {
          const groups = findMatchGroups(board, firstPass ? preferredCoords : []);
          firstPass = false;
          if (groups.length === 0) break;

          localCombo++;
          comboCount = localCombo;
          const res = resolveMatchesOnBoard(board, groups, localCombo);
          score += res.pointsEarned;
          if (
            currentConfig.objective.type === 'collect' &&
            currentConfig.objective.candyColor
          ) {
            collectedObjective += res.collectedColors[currentConfig.objective.candyColor] || 0;
          }

          soundEngine.playMatch(localCombo);
          triggerVfxEvents(res.vfx);

          if (localCombo >= 2 || res.clearedCount >= 6) {
            const badge =
              COMBO_CALLOUTS[Math.min(localCombo - 1, COMBO_CALLOUTS.length - 1)];
            propsRef.current.onCallout(
              badge.text,
              localCombo >= 2 ? `${localCombo}x Cascade · +${res.pointsEarned}` : `+${res.pointsEarned}`,
              badge.color
            );
          }

          syncDynamicCellVisuals(false);
          emitHud();
          await sleep(220);
          if (destroyed) return;

          // Gravity & Refill
          const moves = applyGravityAndRefill(board, currentConfig.colorsCount);
          // Place freshly spawned candies above the top of the board before syncing targets
          for (const mv of moves) {
            if (mv.isNew) {
              const cell = board[mv.toRow][mv.toCol];
              if (cell.candy && cell.candy.id === mv.candyId) {
                const [sx, sy] = cellToWorld(mv.fromRow, mv.fromCol);
                const [tx, ty] = cellToWorld(mv.toRow, mv.toCol);
                const group = candyPool.createCandyGroup(cell.candy.color, cell.candy.special);
                group.position.set(sx, sy + 0.8, 0.24);
                candyLayer.add(group);
                candyVisuals.set(cell.candy.id, {
                  id: cell.candy.id,
                  group,
                  color: cell.candy.color,
                  special: cell.candy.special,
                  row: mv.toRow,
                  col: mv.toCol,
                  targetX: tx,
                  targetY: ty,
                  targetZ: 0.24,
                  squash: 0.24,
                  popScale: 1,
                  isDying: false,
                });
              }
            } else {
              const vis = candyVisuals.get(mv.candyId);
              if (vis) vis.squash = 0.22;
            }
          }

          syncDynamicCellVisuals(false);
          await sleep(280);
        }

        // Check for deadlock and auto-shuffle if still playing
        if (!destroyed && gameStatus === 'playing' && !checkObjectiveCompleted() && movesLeft > 0) {
          if (findValidMoves(board).length === 0) {
            propsRef.current.onCallout('No Moves!', 'Auto Shuffling Board', '#38bdf8');
            await sleep(400);
            shuffleBoardInPlace(board, currentConfig.colorsCount);
            syncDynamicCellVisuals(false);
            await sleep(320);
          }
        }
      };

      const finishTurnCheck = async () => {
        if (destroyed) return;
        if (checkObjectiveCompleted()) {
          gameStatus = 'won';
          // Bonus points for remaining moves!
          if (movesLeft > 0) {
            const bonus = movesLeft * 350;
            score += bonus;
            propsRef.current.onCallout('Sugar Crush!', `+${bonus} Move Bonus`, '#ff4da6');
          } else {
            propsRef.current.onCallout('Level Clear!', undefined, '#22c55e');
          }
          soundEngine.playVictory();
          const stars = computeStars(score);
          emitHud();
          await sleep(650);
          if (!destroyed) {
            propsRef.current.onLevelComplete(score, stars);
          }
          return;
        }

        if (movesLeft <= 0) {
          gameStatus = 'lost';
          soundEngine.playDefeat();
          emitHud();
          await sleep(450);
          if (!destroyed) {
            propsRef.current.onLevelFailed(score);
          }
        }
      };

      const performSwap = async (a: BoardCoord, b: BoardCoord) => {
        if (isAnimating || gameStatus !== 'playing') return;
        if (!canSwapCells(board, a, b)) return;

        isAnimating = true;
        selectedCoord = null;
        selectRing.visible = false;
        hintPair = null;
        idleSeconds = 0;
        comboCount = 0;
        emitHud();

        const isFreeSwapBooster = propsRef.current.activeBooster === 'swap';
        soundEngine.playSwap();

        const cellA = board[a.row][a.col];
        const cellB = board[b.row][b.col];
        const candyA = cellA.candy!;
        const candyB = cellB.candy!;

        // Visual arc swap
        const visA = candyVisuals.get(candyA.id);
        const visB = candyVisuals.get(candyB.id);
        const [ax, ay] = cellToWorld(a.row, a.col);
        const [bx, by] = cellToWorld(b.row, b.col);

        if (visA) {
          visA.targetX = bx;
          visA.targetY = by;
          visA.targetZ = 0.52;
        }
        if (visB) {
          visB.targetX = ax;
          visB.targetY = ay;
          visB.targetZ = 0.08;
        }

        await sleep(185);
        if (destroyed) return;

        // Swap in board data
        cellA.candy = candyB;
        cellB.candy = candyA;
        if (visA) visA.targetZ = 0.24;
        if (visB) visB.targetZ = 0.24;

        const isSpecialCombo = checkSpecialComboSwap(board, a, b);
        const matches = isSpecialCombo ? [] : findMatchGroups(board, [a, b]);

        if (!isSpecialCombo && matches.length === 0 && !isFreeSwapBooster) {
          // Invalid move: bounce smoothly back
          soundEngine.playInvalidSwap();
          cellA.candy = candyA;
          cellB.candy = candyB;
          if (visA) {
            visA.targetX = ax;
            visA.targetY = ay;
            visA.targetZ = 0.24;
          }
          if (visB) {
            visB.targetX = bx;
            visB.targetY = by;
            visB.targetZ = 0.24;
          }
          await sleep(190);
          isAnimating = false;
          emitHud();
          return;
        }

        if (isFreeSwapBooster) {
          propsRef.current.onBoosterUsed('swap');
        } else {
          movesLeft = Math.max(0, movesLeft - 1);
        }

        if (isSpecialCombo) {
          comboCount = 1;
          const res = executeSpecialCombo(board, a, b, 2);
          score += res.pointsEarned;
          if (
            currentConfig.objective.type === 'collect' &&
            currentConfig.objective.candyColor
          ) {
            collectedObjective += res.collectedColors[currentConfig.objective.candyColor] || 0;
          }
          triggerVfxEvents(res.vfx);
          propsRef.current.onCallout('Sugar Blast!', `+${res.pointsEarned}`, '#ff4da6');
          syncDynamicCellVisuals(false);
          emitHud();
          await sleep(270);

          const moves = applyGravityAndRefill(board, currentConfig.colorsCount);
          for (const mv of moves) {
            if (mv.isNew) {
              const cell = board[mv.toRow][mv.toCol];
              if (cell.candy && cell.candy.id === mv.candyId) {
                const [sx, sy] = cellToWorld(mv.fromRow, mv.fromCol);
                const [tx, ty] = cellToWorld(mv.toRow, mv.toCol);
                const group = candyPool.createCandyGroup(cell.candy.color, cell.candy.special);
                group.position.set(sx, sy + 0.8, 0.24);
                candyLayer.add(group);
                candyVisuals.set(cell.candy.id, {
                  id: cell.candy.id,
                  group,
                  color: cell.candy.color,
                  special: cell.candy.special,
                  row: mv.toRow,
                  col: mv.toCol,
                  targetX: tx,
                  targetY: ty,
                  targetZ: 0.24,
                  squash: 0.24,
                  popScale: 1,
                  isDying: false,
                });
              }
            }
          }
          syncDynamicCellVisuals(false);
          await sleep(280);
          await runCascadeLoop();
        } else if (matches.length > 0) {
          await runCascadeLoop([a, b]);
        } else {
          // Free swap without immediate match just commits positions cleanly
          syncDynamicCellVisuals(false);
        }

        isAnimating = false;
        emitHud();
        await finishTurnCheck();
      };

      const performHammer = async (coord: BoardCoord) => {
        if (isAnimating || gameStatus !== 'playing') return;
        const cell = board[coord.row][coord.col];
        if (!cell.active || (!cell.candy && cell.frosting === 0 && !cell.licorice)) return;

        isAnimating = true;
        selectedCoord = null;
        selectRing.visible = false;
        hintPair = null;
        idleSeconds = 0;
        comboCount = 1;
        propsRef.current.onBoosterUsed('hammer');

        soundEngine.playBlast();
        const res = applyHammerAt(board, coord);
        score += res.pointsEarned;
        if (
          currentConfig.objective.type === 'collect' &&
          currentConfig.objective.candyColor
        ) {
          collectedObjective += res.collectedColors[currentConfig.objective.candyColor] || 0;
        }
        triggerVfxEvents(res.vfx);
        propsRef.current.onCallout('Smash!', `+${res.pointsEarned}`, '#ffb830');
        syncDynamicCellVisuals(false);
        emitHud();
        await sleep(240);

        const moves = applyGravityAndRefill(board, currentConfig.colorsCount);
        for (const mv of moves) {
          if (mv.isNew) {
            const c = board[mv.toRow][mv.toCol];
            if (c.candy && c.candy.id === mv.candyId) {
              const [sx, sy] = cellToWorld(mv.fromRow, mv.fromCol);
              const [tx, ty] = cellToWorld(mv.toRow, mv.toCol);
              const group = candyPool.createCandyGroup(c.candy.color, c.candy.special);
              group.position.set(sx, sy + 0.8, 0.24);
              candyLayer.add(group);
              candyVisuals.set(c.candy.id, {
                id: c.candy.id,
                group,
                color: c.candy.color,
                special: c.candy.special,
                row: mv.toRow,
                col: mv.toCol,
                targetX: tx,
                targetY: ty,
                targetZ: 0.24,
                squash: 0.24,
                popScale: 1,
                isDying: false,
              });
            }
          }
        }
        syncDynamicCellVisuals(false);
        await sleep(260);
        await runCascadeLoop();

        isAnimating = false;
        emitHud();
        await finishTurnCheck();
      };

      const loadLevel = (cfg: LevelConfig) => {
        currentConfig = cfg;
        board = createInitialBoard(cfg);
        movesLeft = cfg.moves;
        score = 0;
        collectedObjective = 0;
        comboCount = 0;
        gameStatus = 'playing';
        isAnimating = false;
        selectedCoord = null;
        selectRing.visible = false;
        hintPair = null;
        idleSeconds = 0;

        rebuildBoardVisuals();
        setCameraPreset(propsRef.current.boardAngle);
        emitHud();
      };

      const triggerHint = () => {
        if (isAnimating || gameStatus !== 'playing') return;
        const moves = findValidMoves(board);
        if (moves.length > 0) {
          hintPair = moves[0];
          soundEngine.playSelect();
        }
      };

      const triggerShuffle = async (free = false) => {
        if (isAnimating || gameStatus !== 'playing') return;
        isAnimating = true;
        selectedCoord = null;
        selectRing.visible = false;
        hintPair = null;
        if (!free) propsRef.current.onBoosterUsed('shuffle');
        soundEngine.playColorBomb();
        propsRef.current.onCallout('Shuffled!', 'Fresh Sugar Mix', '#38bdf8');
        shuffleBoardInPlace(board, currentConfig.colorsCount);
        syncDynamicCellVisuals(false);
        // Add celebratory hop to all candies
        for (const vis of candyVisuals.values()) {
          vis.group.position.z += 0.65;
          vis.squash = 0.22;
        }
        await sleep(340);
        isAnimating = false;
        emitHud();
      };

      controllerRef.current = {
        loadLevel,
        setCameraPreset,
        triggerHint,
        triggerShuffle,
        syncBoosterHighlight: (b) => {
          hoverTileMat.color.set(b === 'hammer' ? 0xff4d6d : b === 'swap' ? 0x38bdf8 : 0xffffff);
        },
      };

      // Initialize Level 1 immediately
      loadLevel(propsRef.current.levelConfig);

      // --- Pointer Interaction (Raycasting + 3D Plane Swipe works at EVERY Board Angle!) ---
      const raycaster = new THREE.Raycaster();
      let dragStartCoord: BoardCoord | null = null;
      let dragStartPlanePos = new THREE.Vector3();
      let pointerIsDown = false;
      let lastHoverRaycast = 0;

      const updateNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const raycastBoardCell = (clientX: number, clientY: number): BoardCoord | null => {
        updateNdc(clientX, clientY);
        raycaster.setFromCamera(_ndc, camera);
        const hits = raycaster.intersectObjects(proxyMeshes, false);
        if (hits.length > 0) {
          const { row, col } = hits[0].object.userData as BoardCoord;
          return { row, col };
        }
        return null;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button === 2) {
          // Right-click enables temporary orbit even outside Free 3D mode
          controls.enabled = true;
          return;
        }
        if (gameStatus !== 'playing' || isAnimating) return;

        const cellCoord = raycastBoardCell(e.clientX, e.clientY);
        if (!cellCoord) {
          // Clicked outside board: allow orbiting if in orbit mode, clear selection
          selectedCoord = null;
          selectRing.visible = false;
          if (isOrbitMode) controls.enabled = true;
          return;
        }

        // Clicked a board tile: disable orbit controls temporarily so swipe swaps cleanly
        controls.enabled = false;
        idleSeconds = 0;

        if (propsRef.current.activeBooster === 'hammer') {
          performHammer(cellCoord);
          return;
        }

        const cell = board[cellCoord.row][cellCoord.col];
        if (!cell.candy || cell.licorice || cell.frosting > 0) {
          soundEngine.playInvalidSwap();
          return;
        }

        pointerIsDown = true;
        dragStartCoord = cellCoord;
        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(_ndc, camera);
        raycaster.ray.intersectPlane(_boardPlane, dragStartPlanePos);

        // Click-to-select & click-adjacent-to-swap support
        if (selectedCoord) {
          if (selectedCoord.row === cellCoord.row && selectedCoord.col === cellCoord.col) {
            selectedCoord = null;
            selectRing.visible = false;
            return;
          }
          if (canSwapCells(board, selectedCoord, cellCoord)) {
            const first = selectedCoord;
            pointerIsDown = false;
            dragStartCoord = null;
            performSwap(first, cellCoord);
            return;
          }
        }

        selectedCoord = cellCoord;
        const [wx, wy] = cellToWorld(cellCoord.row, cellCoord.col);
        selectRing.position.set(wx, wy, 0.48);
        selectRing.visible = true;
        soundEngine.playSelect();
      };

      const onPointerMove = (e: PointerEvent) => {
        const now = performance.now();

        if (pointerIsDown && dragStartCoord && !isAnimating && gameStatus === 'playing') {
          updateNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(_ndc, camera);
          if (raycaster.ray.intersectPlane(_boardPlane, _rayHit)) {
            const dx = _rayHit.x - dragStartPlanePos.x;
            const dy = _rayHit.y - dragStartPlanePos.y;
            const threshold = 0.36;
            if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
              let targetRow = dragStartCoord.row;
              let targetCol = dragStartCoord.col;
              if (Math.abs(dx) >= Math.abs(dy)) {
                targetCol += dx > 0 ? 1 : -1;
              } else {
                // +Y in world is UP (row decreases)
                targetRow += dy > 0 ? -1 : 1;
              }
              const start = dragStartCoord;
              pointerIsDown = false;
              dragStartCoord = null;
              if (canSwapCells(board, start, { row: targetRow, col: targetCol })) {
                performSwap(start, { row: targetRow, col: targetCol });
              }
            }
          }
          return;
        }

        // Throttled hover highlight
        if (now - lastHoverRaycast < 45) return;
        lastHoverRaycast = now;
        if (gameStatus !== 'playing' || isAnimating) {
          hoverRing.visible = false;
          return;
        }
        const hovered = raycastBoardCell(e.clientX, e.clientY);
        if (hovered) {
          const [wx, wy] = cellToWorld(hovered.row, hovered.col);
          hoverRing.position.set(wx, wy, 0.44);
          hoverRing.visible = true;
          renderer.domElement.style.cursor =
            propsRef.current.activeBooster === 'hammer' ? 'crosshair' : 'pointer';
        } else {
          hoverRing.visible = false;
          renderer.domElement.style.cursor = isOrbitMode ? 'grab' : 'default';
        }
      };

      const onPointerUp = () => {
        pointerIsDown = false;
        dragStartCoord = null;
        controls.enabled = isOrbitMode;
      };

      const onContextMenu = (e: MouseEvent) => e.preventDefault();

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('contextmenu', onContextMenu);

      // Resize observer
      const onResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (!isOrbitMode) {
          setCameraPreset(propsRef.current.boardAngle);
        }
      };
      window.addEventListener('resize', onResize);

      // Pre-warm shaders on hardware GPUs
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // --- Animation Loop with Software-WebGL afterDraw Pacing ---
      const clock = new THREE.Clock();
      let frameId = 0;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || !gl.fenceSync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (destroyed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (destroyed) return;
        const delta = Math.min(clock.getDelta(), 0.08);
        const elapsed = clock.getElapsedTime();

        // 1. Idle hint timer (auto-highlights a valid move after 5.5s)
        if (gameStatus === 'playing' && !isAnimating) {
          idleSeconds += delta;
          if (idleSeconds > 5.5 && !hintPair) {
            const moves = findValidMoves(board);
            if (moves.length > 0) hintPair = moves[0];
          }
        }

        // 2. Smoothly damp camera toward chosen Board Angle preset
        if (isTransitioningCamera) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 6.2, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 6.2, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 6.2, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredCamTarget.x, 6.2, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredCamTarget.y, 6.2, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredCamTarget.z, 6.2, delta);
          camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 6.2, delta);
          camera.updateProjectionMatrix();

          if (camera.position.distanceToSquared(desiredCamPos) < 0.001) {
            isTransitioningCamera = false;
          }
        }

        // Apply subtle camera shake on explosive blasts
        if (cameraShake > 0.002) {
          cameraShake = THREE.MathUtils.damp(cameraShake, 0, 12, delta);
          boardRoot.position.set(
            (Math.random() - 0.5) * cameraShake,
            (Math.random() - 0.5) * cameraShake,
            0
          );
        } else {
          boardRoot.position.set(0, 0, 0);
        }

        controls.update();

        // 3. Animate Candies (smooth damping + elastic landing squash + special auras + hint pulse)
        for (const [id, vis] of candyVisuals.entries()) {
          if (vis.isDying) {
            vis.popScale = THREE.MathUtils.damp(vis.popScale, 0, 18, delta);
            vis.group.scale.setScalar(Math.max(0.001, vis.popScale));
            vis.group.rotation.z += delta * 10;
            if (vis.popScale < 0.04) {
              candyLayer.remove(vis.group);
              candyVisuals.delete(id);
            }
            continue;
          }

          vis.group.position.x = THREE.MathUtils.damp(vis.group.position.x, vis.targetX, 14, delta);
          vis.group.position.y = THREE.MathUtils.damp(vis.group.position.y, vis.targetY, 13, delta);
          vis.group.position.z = THREE.MathUtils.damp(vis.group.position.z, vis.targetZ, 14, delta);

          // Squash & stretch recovery when landing
          if (Math.abs(vis.group.position.y - vis.targetY) < 0.06 && vis.squash > 0.004) {
            vis.squash = THREE.MathUtils.damp(vis.squash, 0, 11, delta);
          }

          const isSelected =
            selectedCoord && selectedCoord.row === vis.row && selectedCoord.col === vis.col;
          const isHinted =
            hintPair &&
            ((hintPair[0].row === vis.row && hintPair[0].col === vis.col) ||
              (hintPair[1].row === vis.row && hintPair[1].col === vis.col));

          let baseScale = 1.0;
          if (isSelected) {
            baseScale = 1.12 + Math.sin(elapsed * 9) * 0.04;
          } else if (isHinted) {
            baseScale = 1.08 + Math.sin(elapsed * 7.5) * 0.09;
          } else if (vis.special !== 'none') {
            baseScale = 1.02 + Math.sin(elapsed * 4.5 + vis.id) * 0.035;
          }

          const sx = baseScale * (1 + vis.squash * 0.65);
          const sy = baseScale * (1 - vis.squash * 0.55);
          vis.group.scale.set(sx, sy, baseScale);

          // Subtle glossy 3D idle sway & spin on color bombs / auras
          if (vis.special === 'color-bomb') {
            vis.group.rotation.y = elapsed * 1.1 + vis.id;
            vis.group.rotation.x = Math.sin(elapsed * 1.5 + vis.id) * 0.25;
          } else {
            vis.group.rotation.y = Math.sin(elapsed * 1.6 + vis.row * 0.5 + vis.col * 0.4) * 0.14;
            vis.group.rotation.x = Math.cos(elapsed * 1.3 + vis.col * 0.6) * 0.08;
          }

          // Spin special aura rings
          for (const child of vis.group.children) {
            if (child.userData.spinAura) {
              child.rotation.z = elapsed * 2.4;
              child.rotation.x = Math.sin(elapsed * 2.0) * 0.5;
            }
          }
        }

        // Selection ring pulse
        if (selectRing.visible) {
          selectRing.rotation.z = elapsed * 2.5;
          const s = 1 + Math.sin(elapsed * 8) * 0.06;
          selectRing.scale.setScalar(s);
        }

        // 4. Animate Lasers & Shockwaves
        for (let i = activeLasers.length - 1; i >= 0; i--) {
          const item = activeLasers[i];
          item.age += delta;
          const t = item.age / item.duration;
          if (t >= 1) {
            vfxLayer.remove(item.group);
            item.group.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                const mat = obj.material;
                if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
                else mat.dispose();
              }
            });
            activeLasers.splice(i, 1);
          } else {
            const fade = 1 - t * t;
            item.group.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                const mat = obj.material as THREE.MeshBasicMaterial;
                mat.opacity = fade;
                if (obj.userData.maxScale) {
                  const sc = THREE.MathUtils.lerp(0.35, obj.userData.maxScale, 1 - Math.pow(1 - t, 3));
                  obj.scale.setScalar(sc);
                }
              }
            });
          }
        }

        // 5. Update Instanced Sugar Particles
        let anyParticles = false;
        for (let i = 0; i < MAX_PARTICLES; i++) {
          const p = particles[i];
          if (!p.active) continue;
          anyParticles = true;
          p.age += delta;
          if (p.age >= p.life) {
            p.active = false;
            _dummy.scale.setScalar(0);
            _dummy.updateMatrix();
            particleInst.setMatrixAt(i, _dummy.matrix);
          } else {
            p.vel.y -= 9.8 * delta;
            p.pos.addScaledVector(p.vel, delta);
            p.rot.x += p.rotVel.x * delta;
            p.rot.y += p.rotVel.y * delta;
            p.rot.z += p.rotVel.z * delta;
            const sc = p.scale * (1 - p.age / p.life);
            _dummy.position.copy(p.pos);
            _dummy.rotation.copy(p.rot);
            _dummy.scale.setScalar(Math.max(0.001, sc));
            _dummy.updateMatrix();
            particleInst.setMatrixAt(i, _dummy.matrix);
            particleInst.setColorAt(i, p.color);
          }
        }
        if (anyParticles) {
          particleInst.instanceMatrix.needsUpdate = true;
          if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
        }

        // 6. Animate Candy Factory Sparkles
        factory.update(elapsed);

        // Render frame
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      tick();

      return () => {
        destroyed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('contextmenu', onContextMenu);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        controls.dispose();
        candyPool.dispose();
        factory.dispose();
        envTexture.dispose();

        selectRingGeo.dispose();
        selectRingMat.dispose();
        hoverTileGeo.dispose();
        hoverTileMat.dispose();
        tileMatA.dispose();
        tileMatB.dispose();
        frameBezelMat.dispose();
        tileBoxGeo.dispose();
        bezelBoxGeo.dispose();
        proxyGeo.dispose();
        proxyMat.dispose();
        particleGeo.dispose();
        particleMat.dispose();
        laserCoreGeo.dispose();
        laserGlowGeo.dispose();
        shockRingGeo.dispose();
        flareStarGeo.dispose();

        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    return (
      <div className="relative w-full h-full">
        <div ref={mountRef} className="w-full h-full" />
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#1b0b24]/95 z-30">
            <div className="text-center px-6 py-5 rounded-2xl bg-[#2a1238] border border-white/15 max-w-sm">
              <h2 className="font-display text-xl font-bold text-white mb-2">
                3D Graphics Paused
              </h2>
              <p className="text-sm text-pink-100/80">
                Restoring WebGL rendering context. Your level progress is safely preserved.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);
