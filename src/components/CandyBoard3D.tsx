import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCandyResourcePool, CandyResourcePool } from '../game/candyMeshes';
import {
  applyGravityAndRefill,
  applyHammerAt,
  canSwapCells,
  checkSpecialComboSwap,
  countFrosting,
  countJelly,
  countLicorice,
  createInitialBoard,
  executeSpecialCombo,
  findMatchGroups,
  findValidMoves,
  ResolutionResult,
  resolveMatchesOnBoard,
  shuffleBoardInPlace,
} from '../game/engine';
import { createCandyFactoryBackdrop } from '../game/factoryScene';
import { soundEngine } from '../game/sound';
import {
  BOARD_ANGLE_PRESETS,
  BoardAngleId,
  BoardCoord,
  BoardGlassStyle,
  BoosterType,
  CANDY_HEX,
  CandyColor,
  CellData,
  GameHudState,
  LevelConfig,
  SceneThemeId,
  SpecialType,
  VfxEvent,
} from '../game/types';

export interface CandyBoard3DHandle {
  triggerHint: () => void;
  triggerShuffle: (free?: boolean) => void;
  restartLevel: () => void;
  resetCamera: () => void;
  addExtraMoves: (count: number) => void;
}

interface CandyBoard3DProps {
  levelConfig: LevelConfig;
  boardAngle: BoardAngleId;
  sceneTheme: SceneThemeId;
  glassStyle: BoardGlassStyle;
  fullScreenZoom: boolean;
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
  dragX: number;
  dragY: number;
  squash: number;
  popScale: number;
  popPhase: number;
  isDying: boolean;
  spinAura: THREE.Object3D | null;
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
      sceneTheme,
      glassStyle,
      fullScreenZoom,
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
      sceneTheme,
      glassStyle,
      fullScreenZoom,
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
      sceneTheme,
      glassStyle,
      fullScreenZoom,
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
      setSceneTheme: (theme: SceneThemeId) => void;
      refreshBoardStyle: () => void;
      triggerHint: () => void;
      triggerShuffle: (free?: boolean) => void;
      addExtraMoves: (count: number) => void;
      syncBoosterHighlight: (b: BoosterType | null) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      triggerHint: () => controllerRef.current?.triggerHint(),
      triggerShuffle: (free?: boolean) => controllerRef.current?.triggerShuffle(free),
      restartLevel: () => controllerRef.current?.loadLevel(propsRef.current.levelConfig),
      resetCamera: () => controllerRef.current?.setCameraPreset(propsRef.current.boardAngle),
      addExtraMoves: (count: number) => controllerRef.current?.addExtraMoves(count),
    }));

    // React to levelConfig changes without recreating WebGLRenderer
    useEffect(() => {
      controllerRef.current?.loadLevel(levelConfig);
    }, [levelConfig]);

    // React to board angle preset or fullscreen zoom changes smoothly
    useEffect(() => {
      controllerRef.current?.setCameraPreset(boardAngle);
    }, [boardAngle, fullScreenZoom]);

    useEffect(() => {
      controllerRef.current?.setSceneTheme(sceneTheme);
    }, [sceneTheme]);

    useEffect(() => {
      controllerRef.current?.refreshBoardStyle();
    }, [glassStyle]);

    useEffect(() => {
      controllerRef.current?.syncBoosterHighlight(activeBooster);
    }, [activeBooster]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const isMobile =
        (typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: coarse)').matches) ||
        Math.min(window.innerWidth, window.innerHeight) < 768;
      const enableShadows = !isSoftwareGl && !isMobile;

      // --- 1. Renderer & Scene Setup ---
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        stencil: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1.1;
      const maxDpr = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.shadowMap.enabled = enableShadows;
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
      scene.background = new THREE.Color(0x23092b);
      // No fog haze over the board so every candy and tile stays 100% crisp and vibrant
      scene.fog = null;

      // Custom High-Contrast Candy Studio Softbox Environment (crisp curved specular catchlights with zero milky washout!)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const studioEnvScene = new THREE.Scene();
      studioEnvScene.background = new THREE.Color(0x160824);
      const envBoxGeo = new THREE.PlaneGeometry(1, 1);
      const addSoftbox = (
        pos: [number, number, number],
        scale: [number, number],
        colorHex: number,
        intensity: number
      ) => {
        const c = new THREE.Color(colorHex).multiplyScalar(intensity);
        const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(envBoxGeo, m);
        mesh.position.set(pos[0], pos[1], pos[2]);
        mesh.scale.set(scale[0], scale[1], 1);
        mesh.lookAt(0, 0, 0);
        studioEnvScene.add(mesh);
        return m;
      };
      const envMats = [
        // Crisp overhead-left white softbox for iconic candy crescent highlights
        addSoftbox([-6, 8, 9], [6.5, 3.2], 0xffffff, 2.3),
        // Upper-right cool sky rim strip
        addSoftbox([8, 6, 6], [4.5, 2.4], 0xcfeaff, 1.5),
        // Warm lower-right caramel bounce card for lush candy underside depth
        addSoftbox([4, -7, 8], [6.0, 2.2], 0xffcc88, 0.9),
        // Soft magenta-pink rear halo accent
        addSoftbox([-8, -2, -5], [5.5, 4.0], 0xff66cc, 1.0),
      ];
      const envTexture = pmremGenerator.fromScene(studioEnvScene, 0.035).texture;
      scene.environment = envTexture;
      envBoxGeo.dispose();
      envMats.forEach((m) => m.dispose());
      pmremGenerator.dispose();

      // Camera & OrbitControls
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 150);
      camera.position.set(0, 0.05, 11.9);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = false;
      controls.minDistance = 7.6;
      controls.maxDistance = 60;
      controls.maxPolarAngle = Math.PI * 0.72;
      controls.minPolarAngle = Math.PI * 0.14;
      controls.target.set(0, -0.05, 0);
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      controls.enabled = false;

      // Calibrated 3-Point Studio Candy Rig (rich saturated hues + razor-sharp glossy catchlights)
      const hemiLight = new THREE.HemisphereLight(0xfff6fc, 0x3c1038, 0.85);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.85);
      keyLight.position.set(5, 9, 13);
      if (enableShadows) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(512, 512);
        keyLight.shadow.camera.left = -8;
        keyLight.shadow.camera.right = 8;
        keyLight.shadow.camera.top = 8;
        keyLight.shadow.camera.bottom = -8;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      // Front-left crisp specular catchlight for glossy liquid-candy dome reflections
      const frontSpecLight = new THREE.DirectionalLight(0xffffff, 0.62);
      frontSpecLight.position.set(-4.5, 5.5, 12);
      scene.add(frontSpecLight);

      const rimLight = new THREE.DirectionalLight(0xff42be, 1.25);
      rimLight.position.set(-7, 3, -4);
      scene.add(rimLight);

      const caramelBounce = new THREE.DirectionalLight(0xffb347, 0.68);
      caramelBounce.position.set(2, -5, 9);
      scene.add(caramelBounce);

      // Resource Pools & Dual 3D Backdrops (Candy Factory + Sunny Candy Meadow)
      const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      const candyPool: CandyResourcePool = createCandyResourcePool(
        isSoftwareGl,
        maxAnisotropy,
        enableShadows
      );
      const factory = createCandyFactoryBackdrop(!enableShadows, maxAnisotropy);
      scene.add(factory.group);

      // Sunny Candy Meadow Backdrop (matching pastel green/teal sky & pink marshmallow trees from Images 3 & 4!)
      const meadowGroup = new THREE.Group();
      const meadowGeos: THREE.BufferGeometry[] = [];
      const meadowMats: THREE.Material[] = [];
      const trackMGeo = <T extends THREE.BufferGeometry>(g: T): T => {
        meadowGeos.push(g);
        return g;
      };
      const trackMMat = <T extends THREE.Material>(m: T): T => {
        meadowMats.push(m);
        return m;
      };

      const meadowHillMat1 = trackMMat(
        new THREE.MeshStandardMaterial({ color: 0x70c79e, roughness: 0.72, metalness: 0.02 })
      );
      const meadowHillMat2 = trackMMat(
        new THREE.MeshStandardMaterial({ color: 0x3b8686, roughness: 0.78, metalness: 0.02 })
      );
      const pinkPillarMat = trackMMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xffa6d0,
          emissive: 0x5c1a3c,
          emissiveIntensity: 0.2,
          roughness: 0.25,
          clearcoat: 0.8,
        })
      );
      const mintLeafMat = trackMMat(
        new THREE.MeshStandardMaterial({ color: 0x56a388, roughness: 0.65 })
      );

      // Soft rolling hills behind & below the board
      const hillGeo = trackMGeo(new THREE.SphereGeometry(9, 28, 18));
      const hillLeft = new THREE.Mesh(hillGeo, meadowHillMat1);
      hillLeft.scale.set(1.6, 0.55, 0.7);
      hillLeft.position.set(-7, -6.5, -5.5);

      const hillRight = new THREE.Mesh(hillGeo, meadowHillMat1);
      hillRight.scale.set(1.7, 0.6, 0.7);
      hillRight.position.set(7.2, -6.4, -5.8);

      const bushFrontL = new THREE.Mesh(hillGeo, meadowHillMat2);
      bushFrontL.scale.set(1.1, 0.42, 0.4);
      bushFrontL.position.set(-4.5, -6.2, -2.8);

      const bushFrontR = new THREE.Mesh(hillGeo, meadowHillMat2);
      bushFrontR.scale.set(1.2, 0.44, 0.4);
      bushFrontR.position.set(4.8, -6.2, -2.8);

      // Pastel pink marshmallow spire trees on the left/right edges (just like Image 3 & 4!)
      const spireGeo = trackMGeo(new THREE.CapsuleGeometry(0.85, 2.2, 10, 16));
      const tipGeo = trackMGeo(new THREE.ConeGeometry(0.32, 0.8, 12));
      const spire1 = new THREE.Mesh(spireGeo, pinkPillarMat);
      spire1.position.set(-6.1, 0.4, -3.4);
      const tip1 = new THREE.Mesh(tipGeo, mintLeafMat);
      tip1.position.set(-6.1, 2.55, -3.4);

      const spire2 = new THREE.Mesh(spireGeo, pinkPillarMat);
      spire2.scale.setScalar(0.8);
      spire2.position.set(-7.6, -1.2, -3.8);
      const tip2 = new THREE.Mesh(tipGeo, mintLeafMat);
      tip2.scale.setScalar(0.8);
      tip2.position.set(-7.6, 0.55, -3.8);

      const spire3 = new THREE.Mesh(spireGeo, pinkPillarMat);
      spire3.scale.setScalar(0.9);
      spire3.position.set(6.7, -0.3, -3.6);
      const tip3 = new THREE.Mesh(tipGeo, mintLeafMat);
      tip3.scale.setScalar(0.9);
      tip3.position.set(6.7, 1.65, -3.6);

      meadowGroup.add(hillLeft, hillRight, bushFrontL, bushFrontR, spire1, tip1, spire2, tip2, spire3, tip3);
      scene.add(meadowGroup);

      const applySceneTheme = (theme: SceneThemeId) => {
        const isMeadow = theme === 'meadow';
        factory.group.visible = !isMeadow;
        meadowGroup.visible = isMeadow;
        scene.fog = null;
        if (isMeadow) {
          scene.background = new THREE.Color(0x42c99e);
          hemiLight.color.set(0xffffff);
          hemiLight.groundColor.set(0x269974);
          hemiLight.intensity = 0.95;
          rimLight.color.set(0x38bdf8);
          rimLight.intensity = 1.0;
          caramelBounce.color.set(0xffe066);
          caramelBounce.intensity = 0.62;
        } else {
          scene.background = new THREE.Color(0x23092b);
          hemiLight.color.set(0xfff6fc);
          hemiLight.groundColor.set(0x3c1038);
          hemiLight.intensity = 0.85;
          rimLight.color.set(0xff42be);
          rimLight.intensity = 1.25;
          caramelBounce.color.set(0xffb347);
          caramelBounce.intensity = 0.68;
        }
      };
      applySceneTheme(propsRef.current.sceneTheme);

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

      // Procedural Frosted Crystal Glass Micro-Blur Roughness & Edge Glaze Texture
      const createFrostedGlassRoughness = () => {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#525252';
        ctx.fillRect(0, 0, 128, 128);
        // Subtle frosted glass crystalline micro-grain
        for (let i = 0; i < 2400; i++) {
          const x = Math.random() * 128;
          const y = Math.random() * 128;
          const v = 55 + Math.floor(Math.random() * 85);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
        // Soft glossy glass center sheen fade
        const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
        grad.addColorStop(0, 'rgba(30,30,30,0.45)');
        grad.addColorStop(0.7, 'rgba(105,105,105,0.2)');
        grad.addColorStop(1, 'rgba(185,185,185,0.5)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
      };
      const frostedRoughTex = createFrostedGlassRoughness();

      // Single glossy instanced tile material (per-tile jewel checkerboard tint applied via setColorAt)
      const tileInstMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: 0x3b125c,
        emissiveIntensity: 0.24,
        roughness: 0.14,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 0.95,
        transparent: false,
        opacity: 1.0,
      });

      // Clear Crisp Tile Border Frame Material (defines every cell sharply with glossy highlights!)
      const glassFrostBackMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: 0x7dd3fc,
        emissiveIntensity: 0.55,
        roughness: 0.1,
        metalness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: false,
        opacity: 1.0,
      });

      const frameBezelMat = new THREE.MeshPhysicalMaterial({
        color: 0x38d9ff,
        emissive: 0x008cff,
        emissiveIntensity: 0.85,
        roughness: 0.1,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: false,
        opacity: 1.0,
      });

      const trimMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: 0xff4da6,
        emissiveIntensity: 0.6,
        roughness: 0.1,
        metalness: 0.22,
        clearcoat: 1.0,
        transparent: false,
        opacity: 1.0,
      });

      const gemMats: THREE.MeshPhysicalMaterial[] = [
        '#ffd000',
        '#ff1493',
        '#00aeff',
        '#32eb14',
      ].map(
        (hex) =>
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(hex),
            emissive: new THREE.Color(hex),
            emissiveIntensity: 0.8,
            roughness: 0.05,
            metalness: 0.25,
            clearcoat: 1.0,
          })
      );

      const makeRoundedRectGeo = (half: number, rad: number, depth: number, bevel: number) => {
        const sh = new THREE.Shape();
        sh.moveTo(-half + rad, -half);
        sh.lineTo(half - rad, -half);
        sh.quadraticCurveTo(half, -half, half, -half + rad);
        sh.lineTo(half, half - rad);
        sh.quadraticCurveTo(half, half, half - rad, half);
        sh.lineTo(-half + rad, half);
        sh.quadraticCurveTo(-half, half, -half, half - rad);
        sh.lineTo(-half, -half + rad);
        sh.quadraticCurveTo(-half, -half, -half + rad, -half);
        const geo = new THREE.ExtrudeGeometry(sh, {
          depth,
          bevelEnabled: true,
          bevelThickness: bevel,
          bevelSize: bevel,
          bevelSegments: 2,
        });
        geo.center();
        return geo;
      };

      // Sculpted colourful tile sitting inside a clear luminous border lip
      const tileBoxGeo = makeRoundedRectGeo(0.415, 0.11, 0.16, 0.042);
      const glassPaneGeo = makeRoundedRectGeo(0.475, 0.125, 0.13, 0.032);
      const bezelBoxGeo = makeRoundedRectGeo(0.555, 0.16, 0.14, 0.055);
      const trimBoxGeo = makeRoundedRectGeo(0.585, 0.18, 0.07, 0.04);
      const cornerGemGeo = new THREE.OctahedronGeometry(0.115, 0);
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

      // Visual Maps & Static Board Caches (zero per-frame traversal overhead)
      const candyVisuals = new Map<number, CandyVisual>();
      const jellyMeshes = new Map<string, THREE.Mesh>();
      const frostingMeshes = new Map<string, THREE.Group>();
      const licoriceMeshes = new Map<string, THREE.Group>();
      const proxyMeshes: THREE.Mesh[] = [];
      const cornerGems: THREE.Mesh[] = [];
      let tileInstMesh: THREE.InstancedMesh | null = null;
      let queuedSwap: [BoardCoord, BoardCoord] | null = null;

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

      const computeBoardCameraFit = (
        preset: (typeof BOARD_ANGLE_PRESETS)[number]
      ): { distMult: number; yOffset: number } => {
        const vw = container.clientWidth || window.innerWidth;
        const vh = container.clientHeight || window.innerHeight;
        const aspect = Math.max(0.3, vw / Math.max(1, vh));
        const maxDim = Math.max(currentConfig.cols, currentConfig.rows);
        const baseScale = maxDim / 9.0;
        const basePresetDist = Math.max(
          1,
          Math.hypot(preset.position[0], preset.position[1], preset.position[2])
        );

        const isMobileViewport = vw < 768 || vh < 560 || aspect < 1.0;

        // Exact outer geometric half-dimensions of the board (cells + bezel/trim)
        const boardHalfW = ((currentConfig.cols - 1) / 2) * CELL_SIZE + 0.58;
        const boardHalfH = ((currentConfig.rows - 1) / 2) * CELL_SIZE + 0.58;
        const tanHalfV = Math.tan(THREE.MathUtils.degToRad(preset.fov) / 2);
        const tanHalfH = tanHalfV * aspect;

        if (!isMobileViewport) {
          // Keep desktop framing identical while ensuring wide boards never clip horizontally
          const minDistForWidth = (boardHalfW + 0.35) / tanHalfH + 0.45;
          const widthMult = minDistForWidth / basePresetDist;
          const standardMult = baseScale * (aspect < 1.12 ? 1.16 / Math.max(0.42, aspect) : 0.96);
          const fullScreenBoost = propsRef.current.fullScreenZoom ? 0.92 : 1.0;
          return {
            distMult: Math.max(standardMult, widthMult) * fullScreenBoost,
            yOffset: 0,
          };
        }

        // Responsive mobile framing: big, bold board filling ~96% of screen width with zero clipping
        const horizontalFill = propsRef.current.fullScreenZoom ? 0.985 : 0.96;
        const topHudPx = vh < 500 ? 64 : propsRef.current.fullScreenZoom ? 68 : 88;
        const bottomHudPx = vh < 500 ? 58 : 72;
        const safeVerticalFrac = Math.max(0.48, (vh - topHudPx - bottomHudPx) / Math.max(1, vh));
        const verticalFill = safeVerticalFrac * 0.96;
        const angleMargin = preset.id === 'classic' ? 1.0 : 1.05;

        const distForWidth = ((boardHalfW / horizontalFill) / tanHalfH + 0.25) * angleMargin;
        const distForHeight = ((boardHalfH / verticalFill) / tanHalfV + 0.25) * angleMargin;
        const requiredDist = Math.max(distForWidth, distForHeight);

        // Gently center the board inside the open space between the top header and bottom dock
        const visibleHeightAtBoard = 2 * Math.max(1, requiredDist - 0.25) * tanHalfV;
        const hudShiftFrac = (topHudPx - bottomHudPx) / (2 * Math.max(1, vh));
        const yOffset = hudShiftFrac * visibleHeightAtBoard;

        return {
          distMult: requiredDist / basePresetDist,
          yOffset,
        };
      };

      const setCameraPreset = (angleId: BoardAngleId, immediate = false) => {
        const preset =
          BOARD_ANGLE_PRESETS.find((p) => p.id === angleId) || BOARD_ANGLE_PRESETS[0];
        const { distMult, yOffset } = computeBoardCameraFit(preset);
        desiredCamPos.set(
          preset.position[0] * distMult,
          preset.position[1] * distMult + yOffset,
          preset.position[2] * distMult
        );
        desiredCamTarget.set(preset.target[0], preset.target[1] + yOffset, preset.target[2]);
        desiredFov = preset.fov;
        isOrbitMode = angleId === 'orbit';
        controls.enabled = isOrbitMode;
        controls.maxDistance = Math.max(40, desiredCamPos.distanceTo(desiredCamTarget) * 1.45);

        if (immediate) {
          camera.position.copy(desiredCamPos);
          controls.target.copy(desiredCamTarget);
          camera.fov = desiredFov;
          camera.updateProjectionMatrix();
          camera.lookAt(desiredCamTarget);
          controls.update();
          isTransitioningCamera = false;
        } else {
          isTransitioningCamera = true;
        }
      };

      const emitHud = () => {
        let remaining = 0;
        const objType = currentConfig.objective.type;
        if (objType === 'jelly') {
          remaining = countJelly(board);
        } else if (objType === 'frosting') {
          remaining = countFrosting(board);
        } else if (objType === 'licorice') {
          remaining = countLicorice(board);
        } else if (objType === 'collect' || objType === 'striped' || objType === 'special') {
          remaining = Math.max(0, currentConfig.objective.target - collectedObjective);
        } else {
          remaining = Math.max(0, currentConfig.objective.target - score);
        }

        propsRef.current.onHudUpdate({
          levelNumber: currentConfig.levelNumber,
          levelName: currentConfig.name,
          shapeName: currentConfig.shapeName,
          difficulty: currentConfig.difficulty,
          paletteName: currentConfig.boardPalette.name,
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
        let playedJelly = false;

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
            if (!playedJelly) {
              soundEngine.playJellyClear();
              playedJelly = true;
            }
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

      const applyBoardGlassMaterials = () => {
        const pal = currentConfig.boardPalette;
        const baseA = new THREE.Color(pal.tileAHex);
        const baseB = new THREE.Color(pal.tileBHex);
        const palBezel = new THREE.Color(pal.bezelHex);
        const palEmissive = new THREE.Color(pal.tileEmissive);
        const palAccent = new THREE.Color(pal.accentHex);

        tileInstMat.emissive.copy(palEmissive);
        tileInstMat.emissiveIntensity = 0.28;
        tileInstMat.needsUpdate = true;

        // Update instanced checkerboard jewel colors if tiles are already built
        if (tileInstMesh) {
          let idx = 0;
          const tmpColor = new THREE.Color();
          for (let r = 0; r < currentConfig.rows; r++) {
            for (let c = 0; c < currentConfig.cols; c++) {
              if (!board[r]?.[c]?.active) continue;
              const colorSlot = (r + c + currentConfig.levelNumber) % 6;
              const isEven = colorSlot % 2 === 0;
              tmpColor.copy(isEven ? baseA : baseB);
              if (colorSlot % 3 === 1) {
                tmpColor.lerp(palAccent, 0.14);
              }
              tileInstMesh.setColorAt(idx, tmpColor);
              idx++;
            }
          }
          if (tileInstMesh.instanceColor) tileInstMesh.instanceColor.needsUpdate = true;
        }

        // Crisp luminous jewel-tinted cell borders framing every tile sharply (never flat chalky white!)
        glassFrostBackMat.color.copy(palBezel).lerp(new THREE.Color('#ffffff'), 0.24);
        glassFrostBackMat.emissive.set(pal.bezelEmissive);
        glassFrostBackMat.emissiveIntensity = 0.42;
        glassFrostBackMat.needsUpdate = true;

        // Sculpted glossy colourful outer board bezel
        frameBezelMat.color.set(pal.bezelHex);
        frameBezelMat.emissive.set(pal.bezelEmissive);
        frameBezelMat.needsUpdate = true;

        // Pearl-tinted luminous outer candy trim lip
        trimMat.color.set(pal.trimHex);
        trimMat.emissive.set(pal.bezelEmissive);
        trimMat.emissiveIntensity = 0.48;
        trimMat.needsUpdate = true;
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
        cornerGems.length = 0;
        tileInstMesh = null;

        const rows = currentConfig.rows;
        const cols = currentConfig.cols;

        const activeCoords: [number, number][] = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (board[r][c].active) activeCoords.push([r, c]);
          }
        }
        const cellCount = activeCoords.length;

        // 4 GPU-instanced static board layers = 4 draw calls total instead of ~280!
        const trimInst = new THREE.InstancedMesh(trimBoxGeo, trimMat, cellCount);
        const bezelInst = new THREE.InstancedMesh(bezelBoxGeo, frameBezelMat, cellCount);
        const borderInst = new THREE.InstancedMesh(glassPaneGeo, glassFrostBackMat, cellCount);
        const tilesInst = new THREE.InstancedMesh(tileBoxGeo, tileInstMat, cellCount);
        tilesInst.receiveShadow = enableShadows;
        tileInstMesh = tilesInst;

        const isActiveAt = (rr: number, cc: number) =>
          rr >= 0 && rr < rows && cc >= 0 && cc < cols && board[rr][cc].active;

        let gemCounter = 0;
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);

        for (let i = 0; i < cellCount; i++) {
          const [r, c] = activeCoords[i];
          const [wx, wy] = cellToWorld(r, c);

          _dummy.position.set(wx, wy, -0.37);
          _dummy.updateMatrix();
          trimInst.setMatrixAt(i, _dummy.matrix);

          _dummy.position.set(wx, wy, -0.28);
          _dummy.updateMatrix();
          bezelInst.setMatrixAt(i, _dummy.matrix);

          _dummy.position.set(wx, wy, -0.155);
          _dummy.updateMatrix();
          borderInst.setMatrixAt(i, _dummy.matrix);

          _dummy.position.set(wx, wy, -0.095);
          _dummy.updateMatrix();
          tilesInst.setMatrixAt(i, _dummy.matrix);

          // Add sparkling rainbow jewel-studs at exposed outer corners of the shaped board
          const topEmpty = !isActiveAt(r - 1, c);
          const botEmpty = !isActiveAt(r + 1, c);
          const leftEmpty = !isActiveAt(r, c - 1);
          const rightEmpty = !isActiveAt(r, c + 1);

          const cornerOffsets: [boolean, number, number][] = [
            [topEmpty && leftEmpty, -0.52, 0.52],
            [topEmpty && rightEmpty, 0.52, 0.52],
            [botEmpty && leftEmpty, -0.52, -0.52],
            [botEmpty && rightEmpty, 0.52, -0.52],
          ];
          for (const [show, ox, oy] of cornerOffsets) {
            if (show) {
              const gem = new THREE.Mesh(cornerGemGeo, gemMats[gemCounter % gemMats.length]);
              gemCounter++;
              gem.position.set(wx + ox, wy + oy, -0.13);
              frameGroup.add(gem);
              cornerGems.push(gem);
            }
          }

          // Invisible raycast proxy box
          const proxy = new THREE.Mesh(proxyGeo, proxyMat);
          proxy.position.set(wx, wy, 0.16);
          proxy.userData = { row: r, col: c };
          proxyLayer.add(proxy);
          proxyMeshes.push(proxy);
        }

        trimInst.instanceMatrix.needsUpdate = true;
        bezelInst.instanceMatrix.needsUpdate = true;
        borderInst.instanceMatrix.needsUpdate = true;
        tilesInst.instanceMatrix.needsUpdate = true;
        trimInst.computeBoundingSphere();
        bezelInst.computeBoundingSphere();
        borderInst.computeBoundingSphere();
        tilesInst.computeBoundingSphere();
        frameGroup.add(trimInst, bezelInst, borderInst, tilesInst);

        // Apply the level's signature colourful jewel palette to the instanced tiles & bezel!
        applyBoardGlassMaterials();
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
                const startY = initialDrop ? wy + 2.8 + (rows - r) * 0.36 : wy;
                group.position.set(wx, startY, 0.24);
                candyLayer.add(group);
                const spinAura = group.children.find((ch) => ch.userData.spinAura) || null;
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
                  dragX: 0,
                  dragY: 0,
                  squash: initialDrop ? 0.2 : 0,
                  popScale: 1,
                  popPhase: 0,
                  isDying: false,
                  spinAura,
                };
                candyVisuals.set(cell.candy.id, vis);
              } else {
                vis.row = r;
                vis.col = c;
                vis.targetX = wx;
                vis.targetY = wy;
                vis.targetZ = 0.24;
                vis.dragX = 0;
                vis.dragY = 0;
                vis.isDying = false;
              }
            }
          }
        }

        // Remove visuals for candies cleared from board
        for (const [, vis] of candyVisuals.entries()) {
          if (!seenIds.has(vis.id)) {
            vis.isDying = true;
            vis.dragX = 0;
            vis.dragY = 0;
          }
        }
      };

      const sleep = (ms: number) =>
        new Promise<void>((resolve) => {
          window.setTimeout(() => resolve(), ms);
        });

      const applyResolutionToObjective = (res: ResolutionResult) => {
        const obj = currentConfig.objective;
        if (obj.type === 'collect' && obj.candyColor) {
          collectedObjective += res.collectedColors[obj.candyColor] || 0;
        } else if (obj.type === 'striped') {
          collectedObjective += res.stripedTriggered;
        } else if (obj.type === 'special') {
          collectedObjective += res.specialsTriggered;
        }
      };

      const checkObjectiveCompleted = (): boolean => {
        const objType = currentConfig.objective.type;
        if (objType === 'jelly') return countJelly(board) === 0;
        if (objType === 'frosting') return countFrosting(board) === 0;
        if (objType === 'licorice') return countLicorice(board) === 0;
        if (objType === 'collect' || objType === 'striped' || objType === 'special') {
          return collectedObjective >= currentConfig.objective.target;
        }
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
          const earned = Math.round(res.pointsEarned * currentConfig.scoreMultiplier);
          score += earned;
          applyResolutionToObjective(res);

          soundEngine.playMatch(localCombo);
          const createdSpecial = groups.find((g) => g.spawnSpecial !== 'none')?.spawnSpecial;
          if (createdSpecial && createdSpecial !== 'none') {
            soundEngine.playSpecialCreate(createdSpecial);
          }
          triggerVfxEvents(res.vfx);

          if (localCombo >= 2 || res.clearedCount >= 6) {
            const tierIdx = Math.min(localCombo - 1, COMBO_CALLOUTS.length - 1);
            const badge = COMBO_CALLOUTS[tierIdx];
            soundEngine.playComboCallout(tierIdx);
            propsRef.current.onCallout(
              badge.text,
              localCombo >= 2 ? `${localCombo}x Cascade · +${earned}` : `+${earned}`,
              badge.color
            );
          }

          syncDynamicCellVisuals(false);
          emitHud();
          await sleep(155);
          if (destroyed) return;

          // Gravity & Refill
          const moves = applyGravityAndRefill(board, currentConfig.colorsCount);
          if (moves.length > 0) {
            soundEngine.playDrop(moves.length);
          }
          // Place freshly spawned candies above the top of the board before syncing targets
          for (const mv of moves) {
            if (mv.isNew) {
              const cell = board[mv.toRow][mv.toCol];
              if (cell.candy && cell.candy.id === mv.candyId) {
                const [sx, sy] = cellToWorld(mv.fromRow, mv.fromCol);
                const [tx, ty] = cellToWorld(mv.toRow, mv.toCol);
                const group = candyPool.createCandyGroup(cell.candy.color, cell.candy.special);
                group.position.set(sx, sy + 0.65, 0.24);
                candyLayer.add(group);
                const spinAura = group.children.find((ch) => ch.userData.spinAura) || null;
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
                  dragX: 0,
                  dragY: 0,
                  squash: 0.22,
                  popScale: 1,
                  popPhase: 0,
                  isDying: false,
                  spinAura,
                });
              }
            } else {
              const vis = candyVisuals.get(mv.candyId);
              if (vis) vis.squash = 0.2;
            }
          }

          syncDynamicCellVisuals(false);
          await sleep(205);
        }

        // Check for deadlock and auto-shuffle if still playing
        if (!destroyed && gameStatus === 'playing' && !checkObjectiveCompleted() && movesLeft > 0) {
          if (findValidMoves(board).length === 0) {
            propsRef.current.onCallout('No Moves!', 'Auto Shuffling Board', '#38bdf8');
            await sleep(320);
            shuffleBoardInPlace(board, currentConfig.colorsCount);
            syncDynamicCellVisuals(false);
            await sleep(260);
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
          visA.dragX = 0;
          visA.dragY = 0;
          visA.targetX = bx;
          visA.targetY = by;
          visA.targetZ = 0.5;
        }
        if (visB) {
          visB.dragX = 0;
          visB.dragY = 0;
          visB.targetX = ax;
          visB.targetY = ay;
          visB.targetZ = 0.08;
        }

        await sleep(140);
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
          await sleep(140);
          isAnimating = false;
          emitHud();
          if (queuedSwap) {
            const next = queuedSwap;
            queuedSwap = null;
            if (canSwapCells(board, next[0], next[1])) {
              void performSwap(next[0], next[1]);
            }
          }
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
          applyResolutionToObjective(res);
          triggerVfxEvents(res.vfx);
          propsRef.current.onCallout('Sugar Blast!', `+${res.pointsEarned}`, '#ff4da6');
          syncDynamicCellVisuals(false);
          emitHud();
          await sleep(215);

          const moves = applyGravityAndRefill(board, currentConfig.colorsCount);
          for (const mv of moves) {
            if (mv.isNew) {
              const cell = board[mv.toRow][mv.toCol];
              if (cell.candy && cell.candy.id === mv.candyId) {
                const [sx, sy] = cellToWorld(mv.fromRow, mv.fromCol);
                const [tx, ty] = cellToWorld(mv.toRow, mv.toCol);
                const group = candyPool.createCandyGroup(cell.candy.color, cell.candy.special);
                group.position.set(sx, sy + 0.65, 0.24);
                candyLayer.add(group);
                const spinAura = group.children.find((ch) => ch.userData.spinAura) || null;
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
                  dragX: 0,
                  dragY: 0,
                  squash: 0.22,
                  popScale: 1,
                  popPhase: 0,
                  isDying: false,
                  spinAura,
                });
              }
            }
          }
          syncDynamicCellVisuals(false);
          await sleep(210);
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

        // Execute any buffered swipe immediately so fast play feels silky-smooth
        if (!destroyed && gameStatus === 'playing' && !isAnimating && queuedSwap) {
          const next = queuedSwap;
          queuedSwap = null;
          if (canSwapCells(board, next[0], next[1])) {
            void performSwap(next[0], next[1]);
          }
        }
      };

      const performHammer = async (coord: BoardCoord) => {
        if (isAnimating || gameStatus !== 'playing') return;
        const cell = board[coord.row][coord.col];
        if (!cell.active || (!cell.candy && cell.frosting === 0 && !cell.licorice)) return;

        isAnimating = true;
        queuedSwap = null;
        selectedCoord = null;
        selectRing.visible = false;
        hintPair = null;
        idleSeconds = 0;
        comboCount = 1;
        propsRef.current.onBoosterUsed('hammer');

        soundEngine.playBlast();
        const res = applyHammerAt(board, coord);
        score += res.pointsEarned;
        applyResolutionToObjective(res);
        triggerVfxEvents(res.vfx);
        propsRef.current.onCallout('Smash!', `+${res.pointsEarned}`, '#ffb830');
        syncDynamicCellVisuals(false);
        emitHud();
        await sleep(190);

        const moves = applyGravityAndRefill(board, currentConfig.colorsCount);
        for (const mv of moves) {
          if (mv.isNew) {
            const c = board[mv.toRow][mv.toCol];
            if (c.candy && c.candy.id === mv.candyId) {
              const [sx, sy] = cellToWorld(mv.fromRow, mv.fromCol);
              const [tx, ty] = cellToWorld(mv.toRow, mv.toCol);
              const group = candyPool.createCandyGroup(c.candy.color, c.candy.special);
              group.position.set(sx, sy + 0.65, 0.24);
              candyLayer.add(group);
              const spinAura = group.children.find((ch) => ch.userData.spinAura) || null;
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
                dragX: 0,
                dragY: 0,
                squash: 0.22,
                popScale: 1,
                popPhase: 0,
                isDying: false,
                spinAura,
              });
            }
          }
        }
        syncDynamicCellVisuals(false);
        await sleep(200);
        await runCascadeLoop();

        isAnimating = false;
        emitHud();
        await finishTurnCheck();
      };

      let hasInitializedCamera = false;
      const loadLevel = (cfg: LevelConfig) => {
        currentConfig = cfg;
        board = createInitialBoard(cfg);
        movesLeft = cfg.moves;
        score = 0;
        collectedObjective = 0;
        comboCount = 0;
        gameStatus = 'playing';
        isAnimating = false;
        queuedSwap = null;
        selectedCoord = null;
        selectRing.visible = false;
        hintPair = null;
        idleSeconds = 0;

        rebuildBoardVisuals();
        setCameraPreset(propsRef.current.boardAngle, !hasInitializedCamera);
        hasInitializedCamera = true;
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

      const addExtraMoves = (count: number) => {
        if (destroyed || count <= 0) return;
        movesLeft += count;
        gameStatus = 'playing';
        isAnimating = false;
        queuedSwap = null;
        idleSeconds = 0;
        soundEngine.playVictory();
        propsRef.current.onCallout(`+${count} Moves!`, 'Keep Crushing!', '#4ade80');
        emitHud();
      };

      controllerRef.current = {
        loadLevel,
        setCameraPreset,
        setSceneTheme: applySceneTheme,
        refreshBoardStyle: applyBoardGlassMaterials,
        triggerHint,
        triggerShuffle,
        addExtraMoves,
        syncBoosterHighlight: (b) => {
          hoverTileMat.color.set(b === 'hammer' ? 0xff4d6d : b === 'swap' ? 0x38bdf8 : 0xffffff);
        },
      };

      // Initialize Level 1 immediately
      loadLevel(propsRef.current.levelConfig);

      // --- Pointer Interaction (Zero-Layout-Thrash Raycasting + Instant Tactile Swipe + Input Buffer) ---
      const raycaster = new THREE.Raycaster();
      let dragStartCoord: BoardCoord | null = null;
      let dragStartCandyId: number | null = null;
      let dragStartPlanePos = new THREE.Vector3();
      let pointerIsDown = false;
      let lastHoverRaycast = 0;
      let cachedCanvasRect = renderer.domElement.getBoundingClientRect();

      const clearDragOffset = () => {
        if (dragStartCandyId !== null) {
          const vis = candyVisuals.get(dragStartCandyId);
          if (vis) {
            vis.dragX = 0;
            vis.dragY = 0;
          }
          dragStartCandyId = null;
        }
      };

      const updateNdc = (clientX: number, clientY: number) => {
        const w = cachedCanvasRect.width || 1;
        const h = cachedCanvasRect.height || 1;
        _ndc.x = ((clientX - cachedCanvasRect.left) / w) * 2 - 1;
        _ndc.y = -((clientY - cachedCanvasRect.top) / h) * 2 + 1;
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
          controls.enabled = true;
          return;
        }
        if (gameStatus !== 'playing') return;

        cachedCanvasRect = renderer.domElement.getBoundingClientRect();
        const cellCoord = raycastBoardCell(e.clientX, e.clientY);
        if (!cellCoord) {
          selectedCoord = null;
          selectRing.visible = false;
          if (isOrbitMode) controls.enabled = true;
          return;
        }

        controls.enabled = false;
        idleSeconds = 0;

        if (propsRef.current.activeBooster === 'hammer') {
          if (!isAnimating) performHammer(cellCoord);
          return;
        }

        const cell = board[cellCoord.row][cellCoord.col];
        if (!cell.candy || cell.licorice || cell.frosting > 0) {
          if (!isAnimating) soundEngine.playInvalidSwap();
          return;
        }

        pointerIsDown = true;
        dragStartCoord = cellCoord;
        dragStartCandyId = cell.candy.id;
        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(_ndc, camera);
        raycaster.ray.intersectPlane(_boardPlane, dragStartPlanePos);

        if (isAnimating) {
          // Allow swipes started near the end of a cascade to buffer cleanly!
          return;
        }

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
            clearDragOffset();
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
        if (pointerIsDown && dragStartCoord && gameStatus === 'playing') {
          updateNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(_ndc, camera);
          if (raycaster.ray.intersectPlane(_boardPlane, _rayHit)) {
            const dx = _rayHit.x - dragStartPlanePos.x;
            const dy = _rayHit.y - dragStartPlanePos.y;
            const threshold = 0.24;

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
              clearDragOffset();

              const dest = { row: targetRow, col: targetCol };
              if (isAnimating) {
                queuedSwap = [start, dest];
              } else if (canSwapCells(board, start, dest)) {
                performSwap(start, dest);
              }
            } else if (!isAnimating && dragStartCandyId !== null) {
              // Subtle live elastic nudge toward the player's finger before swap triggers
              const vis = candyVisuals.get(dragStartCandyId);
              if (vis) {
                vis.dragX = THREE.MathUtils.clamp(dx * 0.55, -0.16, 0.16);
                vis.dragY = THREE.MathUtils.clamp(dy * 0.55, -0.16, 0.16);
              }
            }
          }
          return;
        }

        // Skip hover raycast completely on touch devices to save CPU/battery
        if (e.pointerType === 'touch') return;

        // Throttled hover highlight for mouse users
        const now = performance.now();
        if (now - lastHoverRaycast < 55) return;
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
        clearDragOffset();
        controls.enabled = isOrbitMode;
      };

      const onContextMenu = (e: MouseEvent) => e.preventDefault();

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', onPointerUp, { passive: true });
      window.addEventListener('pointercancel', onPointerUp, { passive: true });
      renderer.domElement.addEventListener('contextmenu', onContextMenu);

      // Resize observer (handles mobile orientation changes & viewport chrome resizing)
      const onResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        if (w <= 0 || h <= 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        cachedCanvasRect = renderer.domElement.getBoundingClientRect();
        if (!isOrbitMode) {
          setCameraPreset(propsRef.current.boardAngle, true);
        }
      };
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => onResize());
        resizeObserver.observe(container);
      }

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
        const delta = Math.min(clock.getDelta(), 0.05);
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
          camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 7.5, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 7.5, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 7.5, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredCamTarget.x, 7.5, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredCamTarget.y, 7.5, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredCamTarget.z, 7.5, delta);
          camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 7.5, delta);
          camera.updateProjectionMatrix();

          if (camera.position.distanceToSquared(desiredCamPos) < 0.001) {
            isTransitioningCamera = false;
          }
        }

        // Apply subtle camera shake on explosive blasts
        if (cameraShake > 0.002) {
          cameraShake = THREE.MathUtils.damp(cameraShake, 0, 14, delta);
          boardRoot.position.set(
            (Math.random() - 0.5) * cameraShake,
            (Math.random() - 0.5) * cameraShake,
            0
          );
        } else if (boardRoot.position.x !== 0 || boardRoot.position.y !== 0) {
          boardRoot.position.set(0, 0, 0);
        }

        if (isOrbitMode || isTransitioningCamera) {
          controls.update();
        }

        // 3. Animate Candies (silky 60fps damping + elastic squash + juicy pop-burst + cached aura)
        for (const [id, vis] of candyVisuals.entries()) {
          if (vis.isDying) {
            vis.popPhase += delta * 7.5;
            if (vis.popPhase < 0.28) {
              // Quick juicy pop-swell before vanishing
              const swell = 1 + Math.sin((vis.popPhase / 0.28) * Math.PI * 0.5) * 0.22;
              vis.group.scale.setScalar(swell);
            } else {
              vis.popScale = THREE.MathUtils.damp(vis.popScale, 0, 24, delta);
              vis.group.scale.setScalar(Math.max(0.001, vis.popScale));
              vis.group.rotation.z += delta * 11;
              if (vis.popScale < 0.05) {
                candyLayer.remove(vis.group);
                candyVisuals.delete(id);
              }
            }
            continue;
          }

          const goalX = vis.targetX + vis.dragX;
          const goalY = vis.targetY + vis.dragY;
          vis.group.position.x = THREE.MathUtils.damp(vis.group.position.x, goalX, 20, delta);
          vis.group.position.y = THREE.MathUtils.damp(vis.group.position.y, goalY, 18, delta);
          vis.group.position.z = THREE.MathUtils.damp(vis.group.position.z, vis.targetZ, 20, delta);

          // Squash & stretch recovery when landing
          if (Math.abs(vis.group.position.y - goalY) < 0.08 && vis.squash > 0.004) {
            vis.squash = THREE.MathUtils.damp(vis.squash, 0, 14, delta);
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

          const sx = baseScale * (1 + vis.squash * 0.6);
          const sy = baseScale * (1 - vis.squash * 0.5);
          vis.group.scale.set(sx, sy, baseScale);

          // Subtle glossy 3D idle sway & spin on color bombs / auras
          if (vis.special === 'color-bomb') {
            vis.group.rotation.y = elapsed * 1.1 + vis.id;
            vis.group.rotation.x = Math.sin(elapsed * 1.5 + vis.id) * 0.25;
          } else {
            vis.group.rotation.y = Math.sin(elapsed * 1.6 + vis.row * 0.5 + vis.col * 0.4) * 0.12;
            vis.group.rotation.x = Math.cos(elapsed * 1.3 + vis.col * 0.6) * 0.07;
          }

          // Spin cached special aura ring directly (zero children loop!)
          if (vis.spinAura) {
            vis.spinAura.rotation.z = elapsed * 2.4;
            vis.spinAura.rotation.x = Math.sin(elapsed * 2.0) * 0.5;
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

        // 6. Animate Candy Factory Sparkles & Board Rim/Gem Shimmer
        if (factory.group.visible) {
          factory.update(elapsed);
        }
        const rimPulse =
          currentConfig.difficulty === 'super-hard'
            ? 0.92 + Math.sin(elapsed * 4.5) * 0.25
            : currentConfig.difficulty === 'hard'
              ? 0.85 + Math.sin(elapsed * 3.0) * 0.16
              : 0.72 + Math.sin(elapsed * 1.8) * 0.1;
        frameBezelMat.emissiveIntensity = rimPulse;

        for (let i = 0; i < cornerGems.length; i++) {
          const obj = cornerGems[i];
          obj.rotation.z = elapsed * 1.4;
          obj.rotation.x = elapsed * 0.9;
        }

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
        window.removeEventListener('orientationchange', onResize);
        resizeObserver?.disconnect();
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('contextmenu', onContextMenu);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        controls.dispose();
        candyPool.dispose();
        factory.dispose();
        meadowGeos.forEach((g) => g.dispose());
        meadowMats.forEach((m) => m.dispose());
        envTexture.dispose();

        selectRingGeo.dispose();
        selectRingMat.dispose();
        hoverTileGeo.dispose();
        hoverTileMat.dispose();
        frostedRoughTex.dispose();
        tileInstMat.dispose();
        glassFrostBackMat.dispose();
        frameBezelMat.dispose();
        trimMat.dispose();
        gemMats.forEach((m) => m.dispose());
        tileBoxGeo.dispose();
        glassPaneGeo.dispose();
        bezelBoxGeo.dispose();
        trimBoxGeo.dispose();
        cornerGemGeo.dispose();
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
