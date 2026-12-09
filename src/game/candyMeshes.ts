import * as THREE from 'three';
import { CANDY_COLORS, CANDY_HEX, CandyColor, SpecialType } from './types';

export interface CandyResourcePool {
  createCandyGroup(color: CandyColor, special: SpecialType): THREE.Group;
  createFrostingGroup(layers: number): THREE.Group;
  createLicoriceCageGroup(): THREE.Group;
  createJellyMesh(layers: number): THREE.Mesh;
  dispose(): void;
}

function createStripeTexture(
  baseHex: string,
  orientation: 'h' | 'v',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const stripes = 8;
  const band = size / stripes;
  for (let i = 0; i < stripes; i++) {
    if (i % 2 === 0) {
      const grad =
        orientation === 'h'
          ? ctx.createLinearGradient(0, i * band, 0, (i + 1) * band)
          : ctx.createLinearGradient(i * band, 0, (i + 1) * band, 0);
      grad.addColorStop(0, '#ffe6f2');
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(1, '#ffe6f2');
      ctx.fillStyle = grad;
      if (orientation === 'h') {
        ctx.fillRect(0, i * band + band * 0.12, size, band * 0.72);
      } else {
        ctx.fillRect(i * band + band * 0.12, 0, band * 0.72, size);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCandyResourcePool(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  enableShadows = !isSoftwareGl
): CandyResourcePool {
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

  // --- Rich Ultra-Glossy Candy Crush PBR Materials ---
  const candyMats: Record<CandyColor, THREE.MeshPhysicalMaterial> = {} as Record<
    CandyColor,
    THREE.MeshPhysicalMaterial
  >;
  const candyAccentMats: Record<CandyColor, THREE.MeshPhysicalMaterial> = {} as Record<
    CandyColor,
    THREE.MeshPhysicalMaterial
  >;
  const stripedHMats: Record<CandyColor, THREE.MeshPhysicalMaterial> = {} as Record<
    CandyColor,
    THREE.MeshPhysicalMaterial
  >;
  const stripedVMats: Record<CandyColor, THREE.MeshPhysicalMaterial> = {} as Record<
    CandyColor,
    THREE.MeshPhysicalMaterial
  >;

  const vividHex: Record<CandyColor, string> = {
    red: '#e80029',     // deep lush cherry red
    orange: '#ff1282',  // vibrant glossy hot pink
    yellow: '#ffc400',  // rich golden butterscotch yellow
    green: '#1ee008',   // juicy bright lime-emerald green
    blue: '#0090ff',    // glossy sapphire sky blue
    purple: '#8e14ff',  // shiny royal grape purple
  };

  const accentHex: Record<CandyColor, string> = {
    red: '#ff2b52',
    orange: '#ff4da6',
    yellow: '#ffdf38',
    green: '#42f52a',
    blue: '#2eb8ff',
    purple: '#b34dff',
  };

  const sheenHex: Record<CandyColor, string> = {
    red: '#ff5e78',
    orange: '#ff70bd',
    yellow: '#fff066',
    green: '#70ff5e',
    blue: '#66d4ff',
    purple: '#cf80ff',
  };

  const emissiveTints: Record<CandyColor, number> = {
    red: 0x8a0014,
    orange: 0x8c0044,
    yellow: 0x9c6000,
    green: 0x096e00,
    blue: 0x004499,
    purple: 0x47008f,
  };

  for (const color of CANDY_COLORS) {
    const baseColor = new THREE.Color(vividHex[color]);
    const richAccentColor = new THREE.Color(accentHex[color]);
    const jellySheenColor = new THREE.Color(sheenHex[color]);

    candyMats[color] = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: baseColor,
        emissive: emissiveTints[color],
        emissiveIntensity: 0.18,
        roughness: 0.13,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        sheen: 0.45,
        sheenRoughness: 0.34,
        sheenColor: jellySheenColor,
        envMapIntensity: 0.92,
      })
    );

    candyAccentMats[color] = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: richAccentColor,
        emissive: emissiveTints[color],
        emissiveIntensity: 0.14,
        roughness: 0.11,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
        sheen: 0.35,
        sheenRoughness: 0.32,
        sheenColor: jellySheenColor,
        envMapIntensity: 0.88,
      })
    );

    const texH = trackTex(createStripeTexture(vividHex[color], 'h', maxAnisotropy));
    const texV = trackTex(createStripeTexture(vividHex[color], 'v', maxAnisotropy));

    stripedHMats[color] = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: texH,
        emissive: emissiveTints[color],
        emissiveIntensity: 0.22,
        roughness: 0.12,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        sheen: 0.3,
        sheenColor: jellySheenColor,
        envMapIntensity: 0.95,
      })
    );

    stripedVMats[color] = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: texV,
        emissive: emissiveTints[color],
        emissiveIntensity: 0.22,
        roughness: 0.12,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        sheen: 0.3,
        sheenColor: jellySheenColor,
        envMapIntensity: 0.95,
      })
    );
  }

  const specularGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.84,
    })
  );

  const softGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.44,
    })
  );

  const whiteStripeGlowMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0xffd6f0,
      emissiveIntensity: 0.62,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
    })
  );

  const wrapperMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffeef9,
      emissive: 0xff5ec4,
      emissiveIntensity: 0.38,
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 0.44,
      depthWrite: false,
      clearcoat: 1.0,
    })
  );

  const chocolateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b1a0c,
      emissive: 0x1a0802,
      emissiveIntensity: 0.4,
      roughness: 0.34,
      metalness: 0.08,
    })
  );

  // Frosting cupcake swirl sitting in a golden biscuit tray (exact screenshot look!)
  const frostTrayMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe39b4f,
      emissive: 0x3d1c05,
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.08,
      clearcoat: 0.5,
    })
  );

  const frostCreamMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff4e2,
      emissive: 0x452712,
      emissiveIntensity: 0.2,
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.35,
    })
  );

  const frostCaramelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4c287,
      emissive: 0x361606,
      emissiveIntensity: 0.22,
      roughness: 0.3,
      metalness: 0.04,
      clearcoat: 0.55,
    })
  );

  // Dark glossy licorice X-cage (screenshot row 5/6/7)
  const licoriceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x170e20,
      emissive: 0x220a38,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const licoriceRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2470,
      emissive: 0x2d0f4a,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.55,
    })
  );

  // Frosted glowing icy-blue / royal-violet jelly blocks
  const jellyMat1 = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x56c8ff,
      emissive: 0x1d78f2,
      emissiveIntensity: 0.52,
      roughness: 0.1,
      metalness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.68,
    })
  );

  const jellyMat2 = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xb64dff,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.65,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    })
  );

  // --- Plump, Cell-Filling Candy Geometries (balanced tessellation for buttery 60fps) ---
  const seg = isSoftwareGl ? 12 : 16;
  // 1. Red Jelly Bean (plump curved kidney bean)
  const beanCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.2, 0.23, 0),
    new THREE.Vector3(-0.07, 0.0, 0.04),
    new THREE.Vector3(0.2, -0.23, 0),
  ]);
  const beanTubeGeo = trackGeo(new THREE.TubeGeometry(beanCurve, 14, 0.195, 12, false));
  const beanCapGeo = trackGeo(new THREE.SphereGeometry(0.195, 12, 10));
  const glintGeo = trackGeo(new THREE.SphereGeometry(0.065, 8, 6));

  // 2. Orange Plump Oval Lozenge
  const lozengeGeo = trackGeo(new THREE.SphereGeometry(0.39, seg + 2, seg));
  lozengeGeo.scale(0.84, 1.08, 0.72);
  const lozengeRingGeo = trackGeo(new THREE.TorusGeometry(0.3, 0.048, 8, 18));
  lozengeRingGeo.scale(0.85, 1.08, 0.68);

  // 3. Yellow Plump Lemon Drop (classic teardrop)
  const dropPoints: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = (t - 0.47) * 0.84;
    const r = Math.sin(t * Math.PI) * (0.42 - t * 0.16);
    dropPoints.push(new THREE.Vector2(Math.max(0.005, r), y));
  }
  const lemonDropGeo = trackGeo(new THREE.LatheGeometry(dropPoints, 20));
  const lemonBandGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.038, 8, 18));
  lemonBandGeo.rotateX(Math.PI / 2);

  // 4. Green Chicle Cushion Square (big plump rounded square)
  const sqShape = new THREE.Shape();
  const s = 0.29;
  const r = 0.1;
  sqShape.moveTo(-s + r, -s);
  sqShape.lineTo(s - r, -s);
  sqShape.quadraticCurveTo(s, -s, s, -s + r);
  sqShape.lineTo(s, s - r);
  sqShape.quadraticCurveTo(s, s, s - r, s);
  sqShape.lineTo(-s + r, s);
  sqShape.quadraticCurveTo(-s, s, -s, s - r);
  sqShape.lineTo(-s, -s + r);
  sqShape.quadraticCurveTo(-s, -s, -s + r, -s);

  const greenPillowGeo = trackGeo(
    new THREE.ExtrudeGeometry(sqShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.1,
      bevelSegments: 2,
    })
  );
  greenPillowGeo.center();
  const greenInsetGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.37));

  // 5. Blue Glossy Candy Sphere
  const blueSphereGeo = trackGeo(new THREE.SphereGeometry(0.39, seg + 4, seg));
  blueSphereGeo.scale(1, 1, 0.86);
  const blueEquatGeo = trackGeo(new THREE.TorusGeometry(0.37, 0.044, 8, 20));

  // 6. Purple Grape Berry Cluster (7 plump glossy berries)
  const berryLobeGeo = trackGeo(new THREE.SphereGeometry(0.195, 11, 9));
  const berryCenterGeo = trackGeo(new THREE.SphereGeometry(0.205, 11, 9));

  // Striped ball / overlay & Color Bomb
  const stripedOrbGeo = trackGeo(new THREE.SphereGeometry(0.39, seg + 4, seg));
  stripedOrbGeo.scale(1, 1, 0.84);
  const stripeBandGeo = trackGeo(new THREE.TorusGeometry(0.4, 0.036, 8, 20));
  const wrapperBoxGeo = trackGeo(new THREE.BoxGeometry(0.82, 0.78, 0.64));
  const wrapperTwistGeo = trackGeo(new THREE.ConeGeometry(0.2, 0.25, 6));
  const colorBombCoreGeo = trackGeo(new THREE.SphereGeometry(0.4, seg + 2, seg));
  const sprinkleGeo = trackGeo(new THREE.SphereGeometry(0.056, 6, 5));
  const auraRingGeo = trackGeo(new THREE.TorusGeometry(0.44, 0.025, 6, 22));

  // Frosting Square Tray + Cupcake Swirl
  const frostTrayShape = new THREE.Shape();
  const fs = 0.36;
  const fr = 0.09;
  frostTrayShape.moveTo(-fs + fr, -fs);
  frostTrayShape.lineTo(fs - fr, -fs);
  frostTrayShape.quadraticCurveTo(fs, -fs, fs, -fs + fr);
  frostTrayShape.lineTo(fs, fs - fr);
  frostTrayShape.quadraticCurveTo(fs, fs, fs - fr, fs);
  frostTrayShape.lineTo(-fs + fr, fs);
  frostTrayShape.quadraticCurveTo(-fs, fs, -fs, fs - fr);
  frostTrayShape.lineTo(-fs, -fs + fr);
  frostTrayShape.quadraticCurveTo(-fs, -fs, -fs + fr, -fs);
  const frostTrayGeo = trackGeo(
    new THREE.ExtrudeGeometry(frostTrayShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    })
  );
  frostTrayGeo.center();

  const frostSwirl1Geo = trackGeo(new THREE.TorusGeometry(0.25, 0.115, 12, 22));
  const frostSwirl2Geo = trackGeo(new THREE.TorusGeometry(0.15, 0.095, 10, 18));
  const frostPeakGeo = trackGeo(new THREE.ConeGeometry(0.13, 0.2, 12));

  // Licorice X-Cage framing around trapped candy
  const cageBarHGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.1, 0.2));
  const cageBarVGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.9, 0.2));
  const cageDiagGeo = trackGeo(new THREE.BoxGeometry(1.06, 0.115, 0.16));
  const cageCornerGeo = trackGeo(new THREE.SphereGeometry(0.08, 10, 8));

  // Frosted Jelly Cushion Pad
  const jellyShape = new THREE.Shape();
  const js = 0.45;
  const jr = 0.12;
  jellyShape.moveTo(-js + jr, -js);
  jellyShape.lineTo(js - jr, -js);
  jellyShape.quadraticCurveTo(js, -js, js, -js + jr);
  jellyShape.lineTo(js, js - jr);
  jellyShape.quadraticCurveTo(js, js, js - jr, js);
  jellyShape.lineTo(-js + jr, js);
  jellyShape.quadraticCurveTo(-js, js, -js, js - jr);
  jellyShape.lineTo(-js, -js + jr);
  jellyShape.quadraticCurveTo(-js, -js, -js + jr, -js);

  const jellyPadGeo = trackGeo(
    new THREE.ExtrudeGeometry(jellyShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.03,
      bevelSegments: 2,
    })
  );
  jellyPadGeo.center();

  // 34 dense colorful sprinkles for Chocolate Color Bomb
  const sprinkleDirs: THREE.Vector3[] = [];
  const sprinkleCount = 34;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < sprinkleCount; i++) {
    const y = 1 - (i / (sprinkleCount - 1)) * 2;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    sprinkleDirs.push(new THREE.Vector3(Math.cos(theta) * rad, y, Math.sin(theta) * rad));
  }

  function buildCandyBody(color: CandyColor, mat: THREE.Material, accent: THREE.Material): THREE.Group {
    const body = new THREE.Group();

    if (color === 'red') {
      const tube = new THREE.Mesh(beanTubeGeo, mat);
      const capA = new THREE.Mesh(beanCapGeo, mat);
      capA.position.set(-0.2, 0.23, 0);
      const capB = new THREE.Mesh(beanCapGeo, mat);
      capB.position.set(0.2, -0.23, 0);
      const glint = new THREE.Mesh(glintGeo, specularGlintMat);
      glint.position.set(-0.14, 0.2, 0.19);
      glint.scale.set(0.75, 1.55, 0.22);
      const glint2 = new THREE.Mesh(glintGeo, softGlintMat);
      glint2.position.set(0.14, -0.18, 0.19);
      glint2.scale.set(0.45, 0.55, 0.2);
      body.add(tube, capA, capB, glint, glint2);
    } else if (color === 'orange') {
      // Beautiful Hot Pink glossy oval jewel candy
      const main = new THREE.Mesh(lozengeGeo, mat);
      const ridge = new THREE.Mesh(lozengeRingGeo, accent);
      ridge.position.z = 0.05;
      const glint = new THREE.Mesh(glintGeo, specularGlintMat);
      glint.position.set(-0.11, 0.19, 0.28);
      glint.scale.set(0.78, 1.5, 0.22);
      const glint2 = new THREE.Mesh(glintGeo, softGlintMat);
      glint2.position.set(0.11, -0.2, 0.26);
      glint2.scale.set(0.45, 0.5, 0.2);
      body.add(main, ridge, glint, glint2);
    } else if (color === 'yellow') {
      const drop = new THREE.Mesh(lemonDropGeo, mat);
      const band = new THREE.Mesh(lemonBandGeo, accent);
      band.position.y = -0.11;
      const glint = new THREE.Mesh(glintGeo, specularGlintMat);
      glint.position.set(-0.12, 0.07, 0.27);
      glint.scale.set(0.72, 1.55, 0.22);
      const glint2 = new THREE.Mesh(glintGeo, softGlintMat);
      glint2.position.set(0.1, -0.18, 0.26);
      glint2.scale.set(0.45, 0.45, 0.2);
      body.add(drop, band, glint, glint2);
    } else if (color === 'green') {
      const pillow = new THREE.Mesh(greenPillowGeo, mat);
      const inset = new THREE.Mesh(greenInsetGeo, accent);
      inset.rotation.z = Math.PI / 4;
      inset.scale.set(0.7, 0.7, 0.94);
      const glint = new THREE.Mesh(glintGeo, specularGlintMat);
      glint.position.set(-0.15, 0.19, 0.23);
      glint.scale.set(1.05, 0.75, 0.22);
      const glint2 = new THREE.Mesh(glintGeo, softGlintMat);
      glint2.position.set(0.15, -0.17, 0.22);
      glint2.scale.set(0.5, 0.45, 0.2);
      body.add(pillow, inset, glint, glint2);
    } else if (color === 'blue') {
      const sphere = new THREE.Mesh(blueSphereGeo, mat);
      const equat = new THREE.Mesh(blueEquatGeo, accent);
      equat.rotation.y = Math.PI / 6;
      const glint = new THREE.Mesh(glintGeo, specularGlintMat);
      glint.position.set(-0.14, 0.17, 0.32);
      glint.scale.set(1.08, 0.88, 0.22);
      const glint2 = new THREE.Mesh(glintGeo, softGlintMat);
      glint2.position.set(0.15, -0.16, 0.3);
      glint2.scale.set(0.45, 0.45, 0.2);
      body.add(sphere, equat, glint, glint2);
    } else {
      // Shiny Royal Purple grape berry cluster
      const center = new THREE.Mesh(berryCenterGeo, mat);
      center.position.set(0, 0, 0.11);
      body.add(center);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const lobe = new THREE.Mesh(berryLobeGeo, i % 2 === 0 ? mat : accent);
        lobe.position.set(Math.cos(angle) * 0.22, Math.sin(angle) * 0.22, 0);
        body.add(lobe);
      }
      const glint = new THREE.Mesh(glintGeo, specularGlintMat);
      glint.position.set(-0.08, 0.15, 0.31);
      glint.scale.set(0.95, 0.95, 0.22);
      const glint2 = new THREE.Mesh(glintGeo, softGlintMat);
      glint2.position.set(0.14, -0.12, 0.24);
      glint2.scale.set(0.48, 0.48, 0.2);
      body.add(glint, glint2);
    }

    if (enableShadows) {
      body.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh &&
          obj.material !== specularGlintMat &&
          obj.material !== softGlintMat
        ) {
          obj.castShadow = true;
          obj.receiveShadow = false;
        }
      });
    }
    return body;
  }

  return {
    createCandyGroup(color: CandyColor, special: SpecialType): THREE.Group {
      const group = new THREE.Group();
      group.userData.special = special;
      group.userData.color = color;

      if (special === 'color-bomb') {
        const core = new THREE.Mesh(colorBombCoreGeo, chocolateMat);
        core.castShadow = enableShadows;
        group.add(core);

        sprinkleDirs.forEach((dir, i) => {
          const sColor = CANDY_COLORS[i % CANDY_COLORS.length];
          const sprinkle = new THREE.Mesh(sprinkleGeo, candyMats[sColor]);
          sprinkle.position.copy(dir).multiplyScalar(0.39);
          group.add(sprinkle);
        });

        const aura = new THREE.Mesh(auraRingGeo, whiteStripeGlowMat);
        aura.userData.spinAura = true;
        group.add(aura);
        return group;
      }

      if (special === 'striped-h' || special === 'striped-v') {
        // Bold candy-cane striped glossy orb matching the exact red/white striped candies in the screenshot!
        const stripedMat = special === 'striped-h' ? stripedHMats[color] : stripedVMats[color];
        const orb = new THREE.Mesh(stripedOrbGeo, stripedMat);
        orb.castShadow = enableShadows;
        group.add(orb);

        [-0.16, 0, 0.16].forEach((offset) => {
          const band = new THREE.Mesh(stripeBandGeo, whiteStripeGlowMat);
          if (special === 'striped-h') {
            band.rotation.x = Math.PI / 2;
            band.position.y = offset;
            band.scale.setScalar(1 - Math.abs(offset) * 0.9);
          } else {
            band.rotation.y = Math.PI / 2;
            band.position.x = offset;
            band.scale.setScalar(1 - Math.abs(offset) * 0.9);
          }
          group.add(band);
        });
        return group;
      }

      const body = buildCandyBody(color, candyMats[color], candyAccentMats[color]);
      group.add(body);

      if (special === 'wrapped') {
        const sleeve = new THREE.Mesh(wrapperBoxGeo, wrapperMat);
        sleeve.renderOrder = 4;
        const leftTwist = new THREE.Mesh(wrapperTwistGeo, wrapperMat);
        leftTwist.rotation.z = -Math.PI / 2;
        leftTwist.position.x = -0.47;
        leftTwist.renderOrder = 4;
        const rightTwist = new THREE.Mesh(wrapperTwistGeo, wrapperMat);
        rightTwist.rotation.z = Math.PI / 2;
        rightTwist.position.x = 0.47;
        rightTwist.renderOrder = 4;
        const aura = new THREE.Mesh(auraRingGeo, whiteStripeGlowMat);
        aura.userData.spinAura = true;
        group.add(sleeve, leftTwist, rightTwist, aura);
      }

      return group;
    },

    createFrostingGroup(layers: number): THREE.Group {
      const group = new THREE.Group();
      const tray = new THREE.Mesh(frostTrayGeo, frostTrayMat);
      tray.position.z = -0.02;

      const swirl1 = new THREE.Mesh(frostSwirl1Geo, frostCreamMat);
      swirl1.position.z = 0.14;

      const swirl2 = new THREE.Mesh(frostSwirl2Geo, layers >= 2 ? frostCaramelMat : frostCreamMat);
      swirl2.position.z = 0.24;

      const peak = new THREE.Mesh(frostPeakGeo, layers >= 2 ? frostCaramelMat : frostCreamMat);
      peak.rotation.x = Math.PI / 2;
      peak.position.z = 0.34;

      group.add(tray, swirl1, swirl2, peak);
      if (layers >= 2) {
        const cherry = new THREE.Mesh(glintGeo, candyMats.red);
        cherry.position.z = 0.44;
        cherry.scale.setScalar(1.4);
        group.add(cherry);
      }
      return group;
    },

    createLicoriceCageGroup(): THREE.Group {
      const group = new THREE.Group();
      const top = new THREE.Mesh(cageBarHGeo, licoriceMat);
      top.position.set(0, 0.42, 0.38);
      const bot = new THREE.Mesh(cageBarHGeo, licoriceMat);
      bot.position.set(0, -0.42, 0.38);
      const left = new THREE.Mesh(cageBarVGeo, licoriceMat);
      left.position.set(-0.42, 0, 0.38);
      const right = new THREE.Mesh(cageBarVGeo, licoriceMat);
      right.position.set(0.42, 0, 0.38);

      const diag1 = new THREE.Mesh(cageDiagGeo, licoriceMat);
      diag1.rotation.z = Math.PI / 4;
      diag1.position.z = 0.41;

      const diag2 = new THREE.Mesh(cageDiagGeo, licoriceMat);
      diag2.rotation.z = -Math.PI / 4;
      diag2.position.z = 0.43;

      const corners: [number, number][] = [
        [-0.42, -0.42],
        [0.42, -0.42],
        [-0.42, 0.42],
        [0.42, 0.42],
      ];
      for (const [cx, cy] of corners) {
        const rivet = new THREE.Mesh(cageCornerGeo, licoriceRimMat);
        rivet.position.set(cx, cy, 0.43);
        group.add(rivet);
      }

      group.add(top, bot, left, right, diag1, diag2);
      return group;
    },

    createJellyMesh(layers: number): THREE.Mesh {
      const mesh = new THREE.Mesh(jellyPadGeo, layers >= 2 ? jellyMat2 : jellyMat1);
      mesh.renderOrder = 2;
      return mesh;
    },

    dispose(): void {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
