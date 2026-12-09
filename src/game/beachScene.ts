import * as THREE from 'three';

export interface BeachBackdrop {
  group: THREE.Group;
  update(elapsed: number): void;
  dispose(): void;
}

function createTropicalSkyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#0c6ee0');
  grad.addColorStop(0.28, '#28a7f5');
  grad.addColorStop(0.52, '#6ed8ff');
  grad.addColorStop(0.68, '#bff2ff');
  grad.addColorStop(0.78, '#fff1cc');
  grad.addColorStop(1.0, '#ffd99e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm atmospheric haze near the horizon
  const haze = ctx.createRadialGradient(340, 290, 20, 340, 290, 220);
  haze.addColorStop(0, 'rgba(255, 248, 210, 0.55)');
  haze.addColorStop(0.5, 'rgba(255, 232, 175, 0.18)');
  haze.addColorStop(1, 'rgba(255, 232, 175, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createOceanWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Gradient from bright crystal aqua near shore to rich cobalt blue at the horizon
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#075fa8');
  grad.addColorStop(0.32, '#0c88cc');
  grad.addColorStop(0.66, '#14b8d4');
  grad.addColorStop(0.88, '#3de0df');
  grad.addColorStop(1.0, '#8ff5eb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sunlit caustic wave ripples
  for (let i = 0; i < 65; i++) {
    const y = (i / 65) * 512;
    const alpha = 0.05 + (y / 512) * 0.09;
    ctx.strokeStyle = `rgba(225, 255, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.5 + (y / 512) * 2.5;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 24) {
      const waveY = y + Math.sin(x * 0.035 + i * 1.3) * 4.5;
      if (x === 0) ctx.moveTo(x, waveY);
      else ctx.lineTo(x, waveY);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2.5, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createGoldenSandTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Wet golden sand near ocean edge transitioning into warm sunlit beach sand
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#c79752');
  grad.addColorStop(0.24, '#e5ba73');
  grad.addColorStop(0.55, '#f6d48e');
  grad.addColorStop(1.0, '#fae0a5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Gentle wind-sculpted sand ripples
  ctx.strokeStyle = 'rgba(186, 134, 62, 0.14)';
  ctx.lineWidth = 5;
  for (let y = 24; y < 512; y += 26) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const ry = y + Math.sin(x * 0.025 + y * 0.08) * 6;
      if (x === 0) ctx.moveTo(x, ry);
      else ctx.lineTo(x, ry);
    }
    ctx.stroke();
  }

  // Fine sunlit sand grain sparkles
  for (let i = 0; i < 2400; i++) {
    const x = (i * 197.3) % 512;
    const y = (i * 353.7) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 252, 232, 0.35)' : 'rgba(176, 125, 58, 0.22)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPalmBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = '#6c4427';
    ctx.fillRect(0, y, 128, 5);
    ctx.fillStyle = '#a4734d';
    ctx.fillRect(0, y + 5, 128, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createUmbrellaStripeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const stripes = 8;
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ff4f5e' : '#fff8ec';
    ctx.fillRect(i * w, 0, w, 128);
  }
  // Golden scalloped trim along bottom rim
  ctx.fillStyle = '#ffcb47';
  ctx.fillRect(0, 114, 256, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSurfboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#00d2d3');
  grad.addColorStop(0.5, '#1dd1a1');
  grad.addColorStop(1, '#0abde3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Racing center stripe & tropical hibiscus accents
  ctx.fillStyle = '#fff7df';
  ctx.fillRect(54, 0, 20, 256);
  ctx.fillStyle = '#ff6b6b';
  ctx.fillRect(60, 0, 8, 256);

  ctx.fillStyle = '#feca57';
  ctx.beginPath();
  ctx.arc(64, 92, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBeachBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const colors = ['#ff4757', '#ffffff', '#1e90ff', '#ffffff', '#ffd32a', '#ffffff'];
  const w = 256 / colors.length;
  colors.forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.fillRect(idx * w, 0, w + 1, 128);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSunHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, 'rgba(255, 253, 224, 1)');
  grad.addColorStop(0.22, 'rgba(255, 236, 150, 0.85)');
  grad.addColorStop(0.55, 'rgba(255, 214, 102, 0.25)');
  grad.addColorStop(1, 'rgba(255, 214, 102, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPalmFrondGeometry(): THREE.BufferGeometry {
  // Curved arched tropical palm frond built from a subdivided tapered strip
  const segsX = 10;
  const segsZ = 2;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsX; i++) {
    const t = i / segsX; // 0 = crown stem, 1 = drooping frond tip
    const x = t * 3.1;
    const archY = Math.sin(t * Math.PI * 0.82) * 0.72 - t * t * 0.95;
    // Taper width smoothly from stem to lush middle to pointed tip
    const halfW = Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.42 + 0.03 * (1 - t);

    for (let j = 0; j <= segsZ; j++) {
      const s = (j / segsZ) * 2 - 1; // -1, 0, +1
      const z = s * halfW;
      // Subtle central midrib crease so fronds catch sunlit specular highlights
      const y = archY - Math.abs(s) * 0.14 * Math.sin(t * Math.PI);
      positions.push(x, y, z);
    }
  }

  const row = segsZ + 1;
  for (let i = 0; i < segsX; i++) {
    for (let j = 0; j < segsZ; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createStarfishGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 === 0 ? 0.42 : 0.17;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

export function createBeachBackdrop(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): BeachBackdrop {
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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // --- 1. Tropical Sky Dome & Radiant Sun ---
  const skyTex = trackTex(createTropicalSkyTexture(maxAnisotropy));
  const skyGeo = trackGeo(new THREE.SphereGeometry(62, 32, 20));
  const skyMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(0, 2, -6);
  group.add(skyDome);

  // Glowing golden sun & soft radial flare in upper-right sky
  const sunGroup = new THREE.Group();
  sunGroup.position.set(8.5, 9.6, -28);
  const sunCoreGeo = trackGeo(new THREE.SphereGeometry(1.75, 24, 24));
  const sunCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff8d1,
      fog: false,
    })
  );
  sunGroup.add(new THREE.Mesh(sunCoreGeo, sunCoreMat));

  const sunHaloTex = trackTex(createSunHaloTexture());
  const sunHaloGeo = trackGeo(new THREE.PlaneGeometry(11.5, 11.5));
  const sunHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sunHaloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  const sunHalo = new THREE.Mesh(sunHaloGeo, sunHaloMat);
  sunHalo.position.z = 0.2;
  sunGroup.add(sunHalo);
  group.add(sunGroup);

  // --- 2. Animated Tropical Ocean & Surging Seafoam ---
  const oceanTex = trackTex(createOceanWaterTexture(maxAnisotropy));
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(110, 56, 36, 18));
  oceanGeo.rotateX(-Math.PI / 2);

  const oceanPosAttr = oceanGeo.attributes.position as THREE.BufferAttribute;
  const oceanBaseY = new Float32Array(oceanPosAttr.count);
  for (let i = 0; i < oceanPosAttr.count; i++) {
    oceanBaseY[i] = oceanPosAttr.getY(i);
  }

  const oceanMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: oceanTex,
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, -4.62, -29.5);
  group.add(oceanMesh);

  // Frothy white shoreline seafoam wave strip lapping onto the golden beach
  const foamGeo = trackGeo(new THREE.PlaneGeometry(58, 2.3, 28, 2));
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf4ffff,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    })
  );
  const foamWave1 = new THREE.Mesh(foamGeo, foamMat);
  foamWave1.position.set(0, -4.51, -2.55);
  group.add(foamWave1);

  const foamMat2 = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdffcff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const foamWave2 = new THREE.Mesh(foamGeo, foamMat2);
  foamWave2.scale.set(1, 1, 0.72);
  foamWave2.position.set(0, -4.53, -3.55);
  group.add(foamWave2);

  // --- 3. Golden Sandy Beach Floor & Flanking Coastal Dunes ---
  const sandTex = trackTex(createGoldenSandTexture(maxAnisotropy));
  const beachGeo = trackGeo(new THREE.PlaneGeometry(78, 18, 28, 8));
  beachGeo.rotateX(-Math.PI / 2);
  const bPos = beachGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const z = bPos.getZ(i);
    // Gentle slope rising away from the shoreline (+z) and soft dunes toward the edges
    const shoreSlope = Math.max(0, (z + 9) * 0.045);
    const sideDune = Math.sin(x * 0.18) * 0.22 + Math.min(1.6, Math.abs(x) * 0.065);
    bPos.setY(i, shoreSlope + sideDune * 0.45);
  }
  beachGeo.computeVertexNormals();

  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sandTex,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const beachFloor = new THREE.Mesh(beachGeo, sandMat);
  beachFloor.position.set(0, -4.92, 4.4);
  beachFloor.receiveShadow = !isSoftwareGl;
  group.add(beachFloor);

  // Sculpted warm sand mounds framing the outer sides
  const duneGeo = trackGeo(new THREE.SphereGeometry(7.2, 24, 16));
  const duneLeft = new THREE.Mesh(duneGeo, sandMat);
  duneLeft.scale.set(1.35, 0.32, 0.9);
  duneLeft.position.set(-9.4, -5.0, -0.5);

  const duneRight = new THREE.Mesh(duneGeo, sandMat);
  duneRight.scale.set(1.4, 0.34, 0.9);
  duneRight.position.set(9.6, -4.95, -0.8);
  group.add(duneLeft, duneRight);

  // Soft warm sand contact shadow beneath the 3D Candy board
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(128, 64, 14, 128, 64, 120);
  sGrad.addColorStop(0, 'rgba(92, 56, 18, 0.46)');
  sGrad.addColorStop(0.6, 'rgba(130, 86, 30, 0.18)');
  sGrad.addColorStop(1, 'rgba(130, 86, 30, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 128);
  const shadowTex = trackTex(new THREE.CanvasTexture(shadowCanvas));
  const contactGeo = trackGeo(new THREE.PlaneGeometry(11.4, 4.0));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.position.set(0, -4.46, 0.1);
  group.add(contactShadow);

  // --- 4. Distant Lush Tropical Islands on the Horizon ---
  const islandFoliageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2ba866, roughness: 0.78, metalness: 0.02 })
  );
  const islandFoliageMat2 = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3bc476, roughness: 0.74, metalness: 0.02 })
  );
  const islandGeo = trackGeo(new THREE.SphereGeometry(6.5, 22, 14));

  const buildIsland = (x: number, z: number, sx: number, sy: number) => {
    const isl = new THREE.Group();
    isl.position.set(x, -4.8, z);

    const beachBase = new THREE.Mesh(islandGeo, sandMat);
    beachBase.scale.set(sx * 1.15, sy * 0.25, 0.85);
    isl.add(beachBase);

    const peakMain = new THREE.Mesh(islandGeo, islandFoliageMat);
    peakMain.scale.set(sx * 0.78, sy * 0.65, 0.65);
    peakMain.position.set(-sx * 0.5, sy * 0.8, 0);
    isl.add(peakMain);

    const peakSide = new THREE.Mesh(islandGeo, islandFoliageMat2);
    peakSide.scale.set(sx * 0.56, sy * 0.45, 0.55);
    peakSide.position.set(sx * 1.6, sy * 0.45, 0.4);
    isl.add(peakSide);

    group.add(isl);
  };
  buildIsland(-15.5, -26, 1.5, 1.05);
  buildIsland(16.5, -29, 1.85, 1.25);

  // --- 5. Composite 3D Leaning Tropical Palm Trees ---
  const barkTex = trackTex(createPalmBarkTexture(maxAnisotropy));
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const frondMat1 = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2ec25c,
      roughness: 0.54,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const frondMat2 = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x45d966,
      roughness: 0.5,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const coconutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c361a,
      roughness: 0.48,
      metalness: 0.04,
    })
  );

  const frondGeo = trackGeo(createPalmFrondGeometry());
  const coconutGeo = trackGeo(new THREE.SphereGeometry(0.24, 14, 12));

  const palmCrowns: { group: THREE.Group; phase: number }[] = [];

  const buildPalmTree = (
    x: number,
    y: number,
    z: number,
    leanX: number,
    height: number,
    scale: number,
    phase: number
  ) => {
    const palm = new THREE.Group();
    palm.position.set(x, y, z);
    palm.scale.setScalar(scale);

    // Curved trunk using CatmullRomCurve3 + TubeGeometry
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanX * 0.35, height * 0.35, 0.15),
      new THREE.Vector3(leanX * 0.78, height * 0.72, 0.32),
      new THREE.Vector3(leanX, height, 0.42),
    ]);
    const trunkGeo = trackGeo(new THREE.TubeGeometry(curve, 18, 0.28, 10, false));
    // Taper trunk from thicker base to slimmer crown
    const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
    const center = new THREE.Vector3();
    for (let i = 0; i < tPos.count; i++) {
      const ringIdx = Math.floor(i / 11);
      const frac = Math.min(1, ringIdx / 18);
      curve.getPointAt(frac, center);
      const radiusMult = THREE.MathUtils.lerp(1.45, 0.55, frac);
      tPos.setXYZ(
        i,
        center.x + (tPos.getX(i) - center.x) * radiusMult,
        center.y + (tPos.getY(i) - center.y) * radiusMult,
        center.z + (tPos.getZ(i) - center.z) * radiusMult
      );
    }
    trunkGeo.computeVertexNormals();

    const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
    palm.add(trunkMesh);

    // Crown group (sways gently in the ocean breeze)
    const crown = new THREE.Group();
    crown.position.set(leanX, height, 0.42);
    palm.add(crown);

    // 3 clustered coconuts
    for (let c = 0; c < 3; c++) {
      const ang = (c * Math.PI * 2) / 3 + 0.4;
      const nut = new THREE.Mesh(coconutGeo, coconutMat);
      nut.scale.set(1, 1.15, 1);
      nut.position.set(Math.cos(ang) * 0.24, -0.22, Math.sin(ang) * 0.24);
      crown.add(nut);
    }

    // 8 lush radiating arched fronds
    const frondCount = 8;
    for (let f = 0; f < frondCount; f++) {
      const yaw = (f / frondCount) * Math.PI * 2 + phase * 0.4;
      const frondMesh = new THREE.Mesh(frondGeo, f % 2 === 0 ? frondMat1 : frondMat2);
      frondMesh.rotation.y = yaw;
      frondMesh.rotation.z = 0.08 + (f % 3) * 0.09;
      frondMesh.scale.setScalar(0.88 + (f % 2) * 0.16);
      crown.add(frondMesh);
    }

    palmCrowns.push({ group: crown, phase });
    group.add(palm);
  };

  // Left & right coastal palm trees framing the 3D Candy board gracefully
  buildPalmTree(-7.4, -4.65, -2.9, 1.65, 9.6, 1.05, 0.2);
  buildPalmTree(-9.6, -4.75, -5.8, 2.2, 8.2, 0.92, 1.7);
  buildPalmTree(7.5, -4.65, -3.1, -1.7, 9.8, 1.08, 3.1);
  buildPalmTree(9.9, -4.75, -6.2, -2.1, 8.0, 0.9, 4.6);

  // --- 6. Composite 3D Striped Beach Umbrella (Right Shore) ---
  const umbrellaGroup = new THREE.Group();
  umbrellaGroup.position.set(6.55, -4.58, -1.55);
  umbrellaGroup.rotation.z = 0.18;
  umbrellaGroup.rotation.x = 0.08;

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 10));
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6d3b3, roughness: 0.45, metalness: 0.12 })
  );
  const poleMesh = new THREE.Mesh(poleGeo, poleMat);
  poleMesh.position.y = 1.7;
  umbrellaGroup.add(poleMesh);

  const umbrellaTex = trackTex(createUmbrellaStripeTexture(maxAnisotropy));
  const canopyGeo = trackGeo(new THREE.ConeGeometry(2.15, 0.85, 16, 1, true));
  const canopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: umbrellaTex,
      roughness: 0.65,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.y = 3.25;
  umbrellaGroup.add(canopyMesh);

  const finialGeo = trackGeo(new THREE.SphereGeometry(0.11, 12, 10));
  const finialMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.25, metalness: 0.55 })
  );
  const finialMesh = new THREE.Mesh(finialGeo, finialMat);
  finialMesh.position.y = 3.72;
  umbrellaGroup.add(finialMesh);
  group.add(umbrellaGroup);

  // --- 7. Glossy 3D Tropical Surfboard (Left Shore) ---
  const surfGroup = new THREE.Group();
  surfGroup.position.set(-6.35, -3.55, -1.6);
  surfGroup.rotation.set(0.08, 0.42, -0.18);

  const surfTex = trackTex(createSurfboardTexture(maxAnisotropy));
  const surfGeo = trackGeo(new THREE.CapsuleGeometry(0.46, 2.25, 10, 18));
  const surfMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: surfTex,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    })
  );
  const surfMesh = new THREE.Mesh(surfGeo, surfMat);
  surfMesh.scale.set(1.0, 1.0, 0.22);
  surfGroup.add(surfMesh);
  group.add(surfGroup);

  // --- 8. Glossy 3D Beach Ball & Shoreline Starfish ---
  const ballTex = trackTex(createBeachBallTexture(maxAnisotropy));
  const ballGeo = trackGeo(new THREE.SphereGeometry(0.52, 20, 16));
  const ballMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: ballTex,
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 0.9,
    })
  );
  const beachBall = new THREE.Mesh(ballGeo, ballMat);
  beachBall.position.set(4.1, -4.18, -1.25);
  group.add(beachBall);

  const starfishGeo = trackGeo(createStarfishGeometry());
  const coralStarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xff6b57, roughness: 0.68, metalness: 0.02 })
  );
  const pinkStarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xff5ca8, roughness: 0.65, metalness: 0.02 })
  );
  const starPlacements: [number, number, number, number, boolean][] = [
    [-2.8, -4.48, 0.85, 0.4, true],
    [1.85, -4.5, 1.15, -0.8, false],
    [-4.9, -4.46, -0.5, 1.2, false],
    [5.2, -4.42, 0.4, 2.1, true],
  ];
  starPlacements.forEach(([sx, sy, sz, rotY, isCoral]) => {
    const star = new THREE.Mesh(starfishGeo, isCoral ? coralStarMat : pinkStarMat);
    star.position.set(sx, sy, sz);
    star.rotation.y = rotY;
    group.add(star);
  });

  // --- 9. Composite Animated 3D Sailboat Gliding Across the Bay ---
  const sailboat = new THREE.Group();
  sailboat.position.set(-5.2, -4.52, -13.5);

  const hullGeo = trackGeo(new THREE.CylinderGeometry(0.52, 0.34, 2.35, 12));
  hullGeo.rotateZ(Math.PI / 2);
  const hullMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.05 })
  );
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.scale.set(1, 0.55, 0.72);
  hullMesh.position.y = 0.25;
  sailboat.add(hullMesh);

  const stripeGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.14, 0.78));
  const stripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xff4d6d, roughness: 0.35 })
  );
  const stripeMesh = new THREE.Mesh(stripeGeo, stripeMat);
  stripeMesh.position.y = 0.36;
  sailboat.add(stripeMesh);

  const mastGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 8));
  const mastMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdcb482, roughness: 0.5 }));
  const mastMesh = new THREE.Mesh(mastGeo, mastMat);
  mastMesh.position.set(0.05, 1.68, 0);
  sailboat.add(mastMesh);

  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(1.15, 0.1);
  sailShape.quadraticCurveTo(0.55, 1.25, 0, 2.35);
  sailShape.closePath();
  const mainSailGeo = trackGeo(new THREE.ShapeGeometry(sailShape));
  const sailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffdf5,
      roughness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  const mainSail = new THREE.Mesh(mainSailGeo, sailMat);
  mainSail.position.set(0.1, 0.65, 0);
  sailboat.add(mainSail);

  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(-0.85, 0.05);
  jibShape.lineTo(0, 1.85);
  jibShape.closePath();
  const jibGeo = trackGeo(new THREE.ShapeGeometry(jibShape));
  const jibMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      roughness: 0.62,
      side: THREE.DoubleSide,
    })
  );
  const jibSail = new THREE.Mesh(jibGeo, jibMat);
  jibSail.position.set(0.0, 0.72, 0.02);
  sailboat.add(jibSail);
  group.add(sailboat);

  // --- 10. Fluffy 3D Drifting Tropical Clouds ---
  const cloudGeo = trackGeo(new THREE.SphereGeometry(1, 16, 12));
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdff6ff,
      emissiveIntensity: 0.22,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const clouds: { group: THREE.Group; baseX: number; speed: number; span: number }[] = [];
  const cloudDefs: [number, number, number, number, number][] = [
    [-11, 8.8, -21, 1.25, 0.22],
    [-2.5, 9.8, -24, 1.4, 0.16],
    [5.5, 8.4, -20, 1.05, 0.25],
    [13.5, 9.5, -23, 1.3, 0.18],
    [-6.5, 6.8, -19, 0.85, 0.28],
  ];
  cloudDefs.forEach(([cx, cy, cz, sc, speed]) => {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(sc);

    const puffs: [number, number, number, number][] = [
      [0, 0.25, 0, 1.15],
      [-1.05, 0.0, 0.1, 0.88],
      [1.05, 0.05, -0.05, 0.92],
      [-0.45, 0.45, 0.2, 0.78],
      [0.52, 0.42, 0.15, 0.82],
    ];
    puffs.forEach(([px, py, pz, r]) => {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.position.set(px, py, pz);
      puff.scale.set(r * 1.18, r * 0.76, r * 0.8);
      cg.add(puff);
    });

    clouds.push({ group: cg, baseX: cx, speed, span: 34 });
    group.add(cg);
  });

  // --- 11. Graceful Soaring 3D Seagulls ---
  const wingGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.04, 0.16));
  const gullMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  const gulls: {
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    phase: number;
    radius: number;
    centerY: number;
    centerZ: number;
  }[] = [];

  for (let g = 0; g < 3; g++) {
    const gg = new THREE.Group();
    const leftWing = new THREE.Mesh(wingGeo, gullMat);
    leftWing.position.x = -0.22;
    const rightWing = new THREE.Mesh(wingGeo, gullMat);
    rightWing.position.x = 0.22;
    gg.add(leftWing, rightWing);
    group.add(gg);
    gulls.push({
      group: gg,
      leftWing,
      rightWing,
      phase: g * 2.1,
      radius: 5.5 + g * 2.4,
      centerY: 6.8 + g * 1.15,
      centerZ: -15 - g * 3.5,
    });
  }

  return {
    group,
    update(elapsed: number) {
      // 1. Gentle sunlit ocean wave undulation & UV shimmer
      oceanTex.offset.x = (elapsed * 0.015) % 1;
      for (let i = 0; i < oceanPosAttr.count; i++) {
        const x = oceanPosAttr.getX(i);
        const z = oceanPosAttr.getZ(i);
        const wave =
          Math.sin(x * 0.22 + elapsed * 1.25) * 0.16 +
          Math.cos(z * 0.34 + elapsed * 1.55) * 0.14;
        oceanPosAttr.setY(i, oceanBaseY[i] + wave);
      }
      oceanPosAttr.needsUpdate = true;

      // 2. Rhythmic shoreline seafoam surging onto the sand
      const surge1 = Math.sin(elapsed * 1.35);
      foamWave1.position.z = -2.45 + surge1 * 0.45;
      foamMat.opacity = 0.48 + (surge1 * 0.5 + 0.5) * 0.32;

      const surge2 = Math.sin(elapsed * 1.35 - 1.4);
      foamWave2.position.z = -3.45 + surge2 * 0.38;
      foamMat2.opacity = 0.24 + (surge2 * 0.5 + 0.5) * 0.28;

      // 3. Tropical palm fronds swaying in the warm ocean breeze
      for (let i = 0; i < palmCrowns.length; i++) {
        const pc = palmCrowns[i];
        pc.group.rotation.z = Math.sin(elapsed * 1.35 + pc.phase) * 0.065;
        pc.group.rotation.x = Math.cos(elapsed * 1.05 + pc.phase) * 0.045;
      }

      // 4. Sailboat gently gliding & bobbing on the bay
      sailboat.position.x = Math.sin(elapsed * 0.075) * 8.5;
      sailboat.position.y = -4.5 + Math.sin(elapsed * 1.7) * 0.08;
      sailboat.rotation.z = Math.sin(elapsed * 1.45) * 0.055;
      sailboat.rotation.y = Math.cos(elapsed * 0.075) >= 0 ? 0.12 : Math.PI - 0.12;

      // 5. Beach ball subtle warm breeze rock
      beachBall.rotation.z = Math.sin(elapsed * 0.9) * 0.12;
      beachBall.rotation.y = elapsed * 0.14;

      // 6. Clouds slowly drifting across the sunlit sky
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const shifted = ((c.baseX + elapsed * c.speed + c.span * 0.5) % c.span) - c.span * 0.5;
        c.group.position.x = shifted;
      }

      // 7. Seagulls gliding & flapping across the sky
      for (let i = 0; i < gulls.length; i++) {
        const gull = gulls[i];
        const t = elapsed * 0.32 + gull.phase;
        gull.group.position.set(
          Math.cos(t) * gull.radius,
          gull.centerY + Math.sin(t * 2.1) * 0.4,
          gull.centerZ + Math.sin(t) * 2.2
        );
        gull.group.rotation.y = -t;
        const flap = Math.sin(elapsed * 5.8 + gull.phase) * 0.42;
        gull.leftWing.rotation.z = flap;
        gull.rightWing.rotation.z = -flap;
      }

      // 8. Soft sun halo shimmer
      const haloScale = 1 + Math.sin(elapsed * 1.2) * 0.04;
      sunHalo.scale.setScalar(haloScale);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
