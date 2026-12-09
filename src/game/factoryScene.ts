import * as THREE from 'three';
import { CANDY_COLORS, CANDY_HEX } from './types';

export interface FactoryBackdrop {
  group: THREE.Group;
  update(elapsed: number): void;
  dispose(): void;
}

function createCandyPipeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9c4ec9';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#ffe3f6';
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 28, 0);
    ctx.lineTo(i + 28 + 256, 256);
    ctx.lineTo(i + 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCaramelTableTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich warm golden-caramel tabletop glow directly matching the screenshot foreground
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 360);
  grad.addColorStop(0, '#c86c3c');
  grad.addColorStop(0.45, '#8a3d24');
  grad.addColorStop(0.8, '#461a1b');
  grad.addColorStop(1, '#1e0a1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Warm glazed caramel highlights
  ctx.strokeStyle = 'rgba(255, 214, 170, 0.08)';
  ctx.lineWidth = 14;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.arc(256, 256, 46 + i * 32, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCandyFactoryBackdrop(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): FactoryBackdrop {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- 1. Warm Golden-Caramel Tabletop Ground Plane ---
  const tableTex = createCaramelTableTexture(maxAnisotropy);
  textures.push(tableTex);
  const tableGeo = trackGeo(new THREE.CircleGeometry(38, 48));
  tableGeo.rotateX(-Math.PI / 2);
  const tableMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tableTex,
      roughness: 0.34,
      metalness: 0.08,
    })
  );
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.set(0, -4.35, -1.5);
  tableMesh.receiveShadow = !isSoftwareGl;
  group.add(tableMesh);

  // Soft contact shadow directly under the board
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(128, 64, 16, 128, 64, 122);
  sGrad.addColorStop(0, 'rgba(38, 12, 54, 0.78)');
  sGrad.addColorStop(0.55, 'rgba(80, 28, 110, 0.35)');
  sGrad.addColorStop(1, 'rgba(20, 6, 30, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  textures.push(shadowTex);

  const contactGeo = trackGeo(new THREE.PlaneGeometry(11.6, 4.2));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  const contactMesh = new THREE.Mesh(contactGeo, contactMat);
  contactMesh.position.set(0, -4.32, 0.15);
  group.add(contactMesh);

  // --- Shared Factory Materials ---
  const pinkEnamelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe64d9c,
      emissive: 0x3b0b28,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    })
  );

  const plumMetalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x9b4ba8,
      emissive: 0x260c36,
      emissiveIntensity: 0.3,
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.65,
    })
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0ad4e,
      emissive: 0x3b2104,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.85,
    })
  );

  const glassDomeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff0fa,
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.26 : 0.3,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );

  const pipeTex = createCandyPipeTexture(maxAnisotropy);
  textures.push(pipeTex);
  const stripedPipeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: pipeTex,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.9,
    })
  );

  // --- 2. Left Background Hero Prop: Pink & Brass Gumball Dispenser Machine ---
  const gumballMachine = new THREE.Group();
  gumballMachine.position.set(-6.15, -4.35, -1.75);
  gumballMachine.rotation.y = 0.22;

  const gbFoot = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.55, 1.9, 0.7, 24)),
    pinkEnamelMat
  );
  gbFoot.position.y = 0.35;

  const gbBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.22, 1.6, 2.65, 24)),
    pinkEnamelMat
  );
  gbBody.position.y = 2.0;

  const gbCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.3, 0.15, 12, 24)),
    brassMat
  );
  gbCollar.rotation.x = Math.PI / 2;
  gbCollar.position.y = 3.32;

  const gbDial = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 0.22, 22)),
    brassMat
  );
  gbDial.rotation.x = Math.PI / 2;
  gbDial.position.set(0.15, 1.85, 1.42);

  const gbKnob = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.58, 0.14, 0.26)),
    brassMat
  );
  gbKnob.position.set(0.15, 1.85, 1.56);

  const gbGlobe = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(2.0, 24, 20)),
    glassDomeMat
  );
  gbGlobe.position.y = 5.2;
  gbGlobe.renderOrder = 5;

  const gbCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.7, 1.1, 0.4, 20)),
    pinkEnamelMat
  );
  gbCap.position.y = 7.12;

  const gbFinial = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.32, 14, 12)),
    pinkEnamelMat
  );
  gbFinial.position.y = 7.48;

  // Dense colorful gumballs packed inside the glass globe
  const gumballCount = 60;
  const gumballGeo = trackGeo(new THREE.SphereGeometry(0.29, 12, 10));
  const gumballMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1.0,
    })
  );
  const gumballInst = new THREE.InstancedMesh(gumballGeo, gumballMat, gumballCount);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < gumballCount; i++) {
    const layer = Math.floor(i / 14);
    const angle = i * 2.39996;
    const rad = 0.2 + (((i * 37) % 100) / 100) * 1.25;
    const y = 3.85 + layer * 0.4 + (((i * 19) % 10) / 10) * 0.24;
    const clampedRad = Math.min(
      rad,
      Math.sqrt(Math.max(0.05, 1.65 * 1.65 - (y - 5.2) * (y - 5.2)))
    );
    dummy.position.set(Math.cos(angle) * clampedRad, y, Math.sin(angle) * clampedRad);
    const sc = 0.88 + ((i * 13) % 10) * 0.025;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    gumballInst.setMatrixAt(i, dummy.matrix);
    tmpColor.set(CANDY_HEX[CANDY_COLORS[i % CANDY_COLORS.length]]);
    gumballInst.setColorAt(i, tmpColor);
  }
  gumballInst.instanceMatrix.needsUpdate = true;
  if (gumballInst.instanceColor) gumballInst.instanceColor.needsUpdate = true;
  gumballInst.computeBoundingSphere();

  gumballMachine.add(
    gbFoot,
    gbBody,
    gbCollar,
    gbDial,
    gbKnob,
    gumballInst,
    gbGlobe,
    gbCap,
    gbFinial
  );
  group.add(gumballMachine);

  // --- 3. Right Background Hero Prop: Candy Factory Dispenser Tower & Spiral Striped Pipe ---
  const tower = new THREE.Group();
  tower.position.set(6.15, -4.35, -1.9);
  tower.rotation.y = -0.25;

  const tBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.45, 1.7, 0.65, 22)),
    plumMetalMat
  );
  tBase.position.y = 0.32;

  const tTank = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.26, 1.32, 4.5, 24)),
    plumMetalMat
  );
  tTank.position.y = 2.85;

  const tRim1 = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.32, 0.14, 10, 24)),
    brassMat
  );
  tRim1.rotation.x = Math.PI / 2;
  tRim1.position.y = 5.05;

  const tDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1.26, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2)),
    brassMat
  );
  tDome.position.y = 5.1;

  const tSpire = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.36, 0.72, 14)),
    pinkEnamelMat
  );
  tSpire.position.y = 6.55;

  const tWindow = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 0.28, 18)),
    pinkEnamelMat
  );
  tWindow.rotation.x = Math.PI / 2;
  tWindow.position.set(-0.2, 3.2, 1.2);

  // Iconic sweeping purple-white striped pipe curling down to the right caramel tabletop!
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.3, 3.4, 0.7),
    new THREE.Vector3(1.1, 2.7, 1.5),
    new THREE.Vector3(1.5, 1.4, 2.3),
    new THREE.Vector3(0.4, 0.45, 2.9),
    new THREE.Vector3(-0.5, 0.3, 3.2),
  ]);
  const tPipe = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(pipeCurve, 32, 0.5, 16, false)),
    stripedPipeMat
  );

  tower.add(tBase, tTank, tRim1, tDome, tSpire, tWindow, tPipe);
  group.add(tower);

  // --- 4. Prominent Foreground Glossy Scattered Candies (framing the bottom caramel edge) ---
  const scatterPositions: {
    x: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rot: number;
    colorIdx: number;
  }[] = [
    { x: -6.8, z: 3.7, sx: 1.05, sy: 0.65, sz: 0.95, rot: 0.3, colorIdx: 5 },
    { x: -4.5, z: 3.4, sx: 0.68, sy: 0.38, sz: 0.44, rot: 0.85, colorIdx: 1 },
    { x: -3.2, z: 3.8, sx: 0.65, sy: 0.4, sz: 0.65, rot: 0.2, colorIdx: 5 },
    { x: -1.6, z: 4.1, sx: 0.52, sy: 0.3, sz: 0.52, rot: 0.5, colorIdx: 0 },
    { x: 1.8, z: 4.0, sx: 0.62, sy: 0.38, sz: 0.62, rot: 0.4, colorIdx: 5 },
    { x: 3.9, z: 3.5, sx: 0.64, sy: 0.36, sz: 0.48, rot: 1.1, colorIdx: 1 },
    { x: 5.8, z: 3.1, sx: 0.95, sy: 0.52, sz: 0.95, rot: 0.5, colorIdx: 0 },
    { x: 7.2, z: 3.8, sx: 1.1, sy: 0.72, sz: 1.0, rot: 0.2, colorIdx: 4 },
    { x: -5.5, z: 1.9, sx: 0.54, sy: 0.3, sz: 0.54, rot: 0.1, colorIdx: 4 },
    { x: 5.3, z: 1.7, sx: 0.56, sy: 0.32, sz: 0.56, rot: 0.8, colorIdx: 2 },
  ];

  const scatterGeo = trackGeo(new THREE.SphereGeometry(1, 16, 12));
  const scatterInst = new THREE.InstancedMesh(scatterGeo, gumballMat, scatterPositions.length);
  scatterPositions.forEach((p, idx) => {
    dummy.position.set(p.x, -4.35 + p.sy * 0.6, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    scatterInst.setMatrixAt(idx, dummy.matrix);
    tmpColor.set(CANDY_HEX[CANDY_COLORS[p.colorIdx]]);
    scatterInst.setColorAt(idx, tmpColor);
  });
  scatterInst.instanceMatrix.needsUpdate = true;
  if (scatterInst.instanceColor) scatterInst.instanceColor.needsUpdate = true;
  scatterInst.computeBoundingSphere();
  group.add(scatterInst);

  // --- 5. Subtle Warm Floating Sugar Sparkles ---
  const sparkleCount = 42;
  const sparkleGeo = trackGeo(new THREE.OctahedronGeometry(0.06, 0));
  const sparkleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd1f4,
      transparent: true,
      opacity: 0.55,
    })
  );
  const sparkleInst = new THREE.InstancedMesh(sparkleGeo, sparkleMat, sparkleCount);
  sparkleInst.frustumCulled = false;

  const sparkleSeeds = Array.from({ length: sparkleCount }, (_, i) => ({
    x: (((i * 73) % 100) / 100 - 0.5) * 18,
    y: (((i * 41) % 100) / 100 - 0.5) * 9 + 0.5,
    z: -3.2 - (((i * 29) % 100) / 100) * 5,
    phase: i * 0.7,
    speed: 0.4 + ((i * 17) % 10) * 0.06,
  }));
  group.add(sparkleInst);

  return {
    group,
    update(elapsed: number) {
      for (let i = 0; i < sparkleCount; i++) {
        const s = sparkleSeeds[i];
        dummy.position.set(
          s.x + Math.sin(elapsed * s.speed + s.phase) * 0.3,
          s.y + Math.cos(elapsed * s.speed * 0.8 + s.phase) * 0.3,
          s.z
        );
        dummy.rotation.set(elapsed * 0.7 + s.phase, elapsed * 0.9, 0);
        const pulse = 0.65 + Math.sin(elapsed * 2.2 + s.phase) * 0.35;
        dummy.scale.setScalar(pulse);
        dummy.updateMatrix();
        sparkleInst.setMatrixAt(i, dummy.matrix);
      }
      sparkleInst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
