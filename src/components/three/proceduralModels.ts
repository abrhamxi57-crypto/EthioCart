import * as THREE from 'three';
import type { VariantConfig3D } from '../../lib/api';

export interface ProceduralProductRig {
  root: THREE.Group;
  primaryMaterials: THREE.MeshPhysicalMaterial[];
  accentMaterials: THREE.MeshPhysicalMaterial[];
  trimMaterials: THREE.MeshPhysicalMaterial[];
  shawlObjects: THREE.Object3D[];
  sleeveObjects: THREE.Object3D[];
  capeObjects: THREE.Object3D[];
  styleGroups: { styles: string[]; object: THREE.Object3D }[];
  tibebRedraws: ((accentHex: string, trimHex: string) => void)[];
  explodableParts: { object: THREE.Object3D; basePos: THREE.Vector3; explodeOffset: THREE.Vector3 }[];
  dispose: () => void;
}

// ============================================================================
// PROCEDURAL CANVAS TEXTURES (ZERO EXTERNAL 404s, SRGB + MAX ANISOTROPY)
// ============================================================================

function makeKevlarWeaveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b1d1f';
  ctx.fillRect(0, 0, 256, 256);

  const step = 16;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const alt = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = alt ? '#2e3135' : '#181a1c';
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      ctx.fillStyle = alt ? '#3c4045' : '#24272b';
      ctx.fillRect(x + 2, y + 2, step - 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeGaugeDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  ctx.fillStyle = '#f4f2ec';
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1a1c1d';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Green 9-bar sweet spot arc
  ctx.strokeStyle = '#1F4E46';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, Math.PI * 1.15, Math.PI * 1.48);
  ctx.stroke();

  // Ticks
  for (let i = 0; i <= 30; i++) {
    const angle = Math.PI * 0.75 + (i / 30) * Math.PI * 1.5;
    const isMajor = i % 5 === 0;
    const r0 = isMajor ? 168 : 186;
    const r1 = 212;
    ctx.strokeStyle = '#181a1b';
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.stroke();
  }

  ctx.fillStyle = '#181a1b';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('9 BAR', cx, cy - 42);
  ctx.font = '22px monospace';
  ctx.fillText('EXTRACTION', cx, cy + 96);

  // Needle pointing at 9 bar
  const needleAngle = Math.PI * 1.32;
  ctx.strokeStyle = '#b9382c';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleAngle) * 32, cy - Math.sin(needleAngle) * 32);
  ctx.lineTo(cx + Math.cos(needleAngle) * 165, cy + Math.sin(needleAngle) * 165);
  ctx.stroke();

  ctx.fillStyle = '#181a1b';
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeWatchDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  ctx.fillStyle = '#202221';
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fill();

  // Minute track
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? '#e7e8dc' : '#7a7d78';
    ctx.lineWidth = major ? 6 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (major ? 190 : 212), cy + Math.sin(a) * (major ? 190 : 212));
    ctx.lineTo(cx + Math.cos(a) * 234, cy + Math.sin(a) * 234);
    ctx.stroke();
  }

  // Three recessed subdials (tricompax)
  const subs = [
    [cx - 88, cy],
    [cx + 88, cy],
    [cx, cy + 88],
  ];
  for (const [sx, sy] of subs) {
    ctx.fillStyle = '#181a19';
    ctx.beginPath();
    ctx.arc(sx, sy, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#686b67';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#dce1d5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - 38);
    ctx.stroke();
  }

  ctx.fillStyle = '#d5d8ce';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHRONOS Ti-5', cx, cy - 86);
  ctx.font = '14px monospace';
  ctx.fillStyle = '#9aa097';
  ctx.fillText('AUTOMATIC · 100M', cx, cy - 62);

  // Hour & minute hands
  ctx.strokeStyle = '#eef2e3';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - 82, cy - 68);
  ctx.stroke();

  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 125, cy - 92);
  ctx.stroke();

  ctx.strokeStyle = '#c89d4c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 36);
  ctx.lineTo(cx, cy - 175);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeWoodGrainTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(38, 22, 10, 0.22)';
  for (let i = 0; i < 64; i++) {
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y = (i / 64) * 256;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 5, 170, y - Math.cos(i) * 5, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeShemmaCottonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f2ea';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle handwoven cotton warp/weft slub lines
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(180, 172, 156, 0.16)' : 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(165, 158, 142, 0.12)' : 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(x, 0, 2, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeTibebBorderTexture(
  accentHex: string,
  trimHex: string,
  maxAnisotropy: number
): { texture: THREE.CanvasTexture; redraw: (aHex: string, tHex: string) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;

  const redraw = (aHex: string, tHex: string) => {
    ctx.fillStyle = '#f6f3ec';
    ctx.fillRect(0, 0, 512, 128);

    // Outer satin guard stripes
    ctx.fillStyle = tHex;
    ctx.fillRect(0, 8, 512, 10);
    ctx.fillRect(0, 110, 512, 10);

    // Primary woven Tibeb band
    ctx.fillStyle = aHex;
    ctx.fillRect(0, 24, 512, 80);

    // Interlocking Ethiopian geometric diamonds & crosses
    const step = 48;
    for (let x = 0; x < 512 + step; x += step) {
      ctx.fillStyle = tHex;
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 34);
      ctx.lineTo(x + 48, 64);
      ctx.lineTo(x + 24, 94);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f8f5ee';
      ctx.beginPath();
      ctx.moveTo(x + 11, 64);
      ctx.lineTo(x + 24, 48);
      ctx.lineTo(x + 37, 64);
      ctx.lineTo(x + 24, 80);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = aHex;
      ctx.fillRect(x + 21, 56, 6, 16);
      ctx.fillRect(x + 16, 61, 16, 6);
    }

    tex.needsUpdate = true;
  };

  redraw(accentHex, trimHex);
  return { texture: tex, redraw };
}

function makeMesobWeaveTexture(
  accentHex: string,
  trimHex: string,
  maxAnisotropy: number
): { texture: THREE.CanvasTexture; redraw: (aHex: string, tHex: string) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;

  const redraw = (aHex: string, tHex: string) => {
    ctx.fillStyle = '#d9bf86';
    ctx.fillRect(0, 0, 512, 256);

    // Coiled basketry horizontal ribs
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(130, 95, 42, 0.28)' : 'rgba(255, 244, 214, 0.25)';
      ctx.fillRect(0, y, 512, 4);
    }

    // Geometric Harari Mesob zigzag / diamond bands
    const rows = [48, 128, 208];
    for (const ry of rows) {
      for (let x = 0; x < 512; x += 64) {
        ctx.fillStyle = aHex;
        ctx.beginPath();
        ctx.moveTo(x, ry);
        ctx.lineTo(x + 32, ry - 26);
        ctx.lineTo(x + 64, ry);
        ctx.lineTo(x + 32, ry + 26);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = tHex;
        ctx.beginPath();
        ctx.moveTo(x + 14, ry);
        ctx.lineTo(x + 32, ry - 14);
        ctx.lineTo(x + 50, ry);
        ctx.lineTo(x + 32, ry + 14);
        ctx.closePath();
        ctx.fill();
      }
    }
    tex.needsUpdate = true;
  };

  redraw(accentHex, trimHex);
  return { texture: tex, redraw };
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

// ============================================================================
// COMPOSITE 6–12 PART PROCEDURAL PRODUCT BUILDERS
// ============================================================================

export function buildProceduralProduct(
  modelKey: string,
  config: VariantConfig3D,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): ProceduralProductRig {
  const root = new THREE.Group();
  const primaryMaterials: THREE.MeshPhysicalMaterial[] = [];
  const accentMaterials: THREE.MeshPhysicalMaterial[] = [];
  const trimMaterials: THREE.MeshPhysicalMaterial[] = [];
  const shawlObjects: THREE.Object3D[] = [];
  const sleeveObjects: THREE.Object3D[] = [];
  const capeObjects: THREE.Object3D[] = [];
  const styleGroups: { styles: string[]; object: THREE.Object3D }[] = [];
  const tibebRedraws: ((accentHex: string, trimHex: string) => void)[] = [];
  const explodableParts: ProceduralProductRig['explodableParts'] = [];
  const textures: THREE.Texture[] = [];

  const registerPart = (obj: THREE.Object3D, explodeOffset: THREE.Vector3) => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = !isSoftwareGl;
        child.receiveShadow = !isSoftwareGl;
      }
    });
    explodableParts.push({
      object: obj,
      basePos: obj.position.clone(),
      explodeOffset,
    });
    root.add(obj);
  };

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.primaryHex || '#7A7E7B'),
    metalness: config.metalness ?? 0.8,
    roughness: config.roughness ?? 0.34,
    clearcoat: 0.15,
    clearcoatRoughness: 0.35,
  });
  primaryMaterials.push(primaryMat);

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.accentHex || '#C2A35B'),
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.2,
  });
  accentMaterials.push(accentMat);

  const darkMatteMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1e,
    metalness: 0.15,
    roughness: 0.78,
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8dddf,
    metalness: 0.96,
    roughness: 0.14,
  });

  if (modelKey === 'habesha_kemis' || modelKey === 'habesha_mens_kuta' || modelKey === 'netela_shawl') {
    const cottonTex = makeShemmaCottonTexture(maxAnisotropy);
    textures.push(cottonTex);
    const tibeb = makeTibebBorderTexture(
      config.accentHex || '#1F4E46',
      config.trimHex || '#C89D3C',
      maxAnisotropy
    );
    textures.push(tibeb.texture);
    tibebRedraws.push(tibeb.redraw);

    const fabricMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.primaryHex || '#F6F3EC'),
      map: cottonTex,
      metalness: 0.02,
      roughness: config.roughness ?? 0.84,
      sheen: 0.45,
      sheenRoughness: 0.65,
    });
    primaryMaterials.push(fabricMat);

    const tibebMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFFFFF'),
      map: tibeb.texture,
      metalness: 0.12,
      roughness: 0.56,
      sheen: 0.3,
    });

    const trimSolidMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.trimHex || '#C89D3C'),
      metalness: 0.42,
      roughness: 0.36,
    });
    trimMaterials.push(trimSolidMat);

    const mannequinMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#D8CFC2'),
      metalness: 0.04,
      roughness: 0.68,
    });

    // 1. Studio Tailor Mannequin Stand & Articulated Body Form
    const mannequinGroup = new THREE.Group();
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.05, 40), darkMatteMat);
    baseDisc.position.set(0, 0.025, 0);
    mannequinGroup.add(baseDisc);

    const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.85, 20), accentMat);
    standPole.position.set(0, 0.45, -0.04);
    mannequinGroup.add(standPole);

    // Sculpted head & neck finial
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.16, 24), mannequinMat);
    neck.position.set(0, 1.88, 0);
    mannequinGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 32, 24), mannequinMat);
    head.scale.set(0.86, 1.12, 0.94);
    head.position.set(0, 2.07, 0.01);
    mannequinGroup.add(head);

    // Arms & hands (poseable silhouette)
    for (const side of [-1, 1]) {
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.38, 18), mannequinMat);
      upperArm.position.set(side * 0.31, 1.5, 0);
      upperArm.rotation.z = side * 0.18;
      mannequinGroup.add(upperArm);

      const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, 0.36, 18), mannequinMat);
      foreArm.position.set(side * 0.37, 1.18, 0.06);
      foreArm.rotation.z = side * 0.08;
      foreArm.rotation.x = -0.22;
      mannequinGroup.add(foreArm);
    }
    registerPart(mannequinGroup, new THREE.Vector3(0, -0.22, -0.28));

    if (modelKey === 'habesha_kemis') {
      const currentStyle = config.garmentStyle || 'kemis_netela';
      const accentSolidMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(config.accentHex || '#5C1824'),
        metalness: 0.08,
        roughness: 0.72,
        sheen: 0.4,
      });
      accentMaterials.push(accentSolidMat);

      const addStylePart = (styles: string[], obj: THREE.Object3D, explodeOffset: THREE.Vector3) => {
        obj.visible = styles.includes(currentStyle);
        styleGroups.push({ styles, object: obj });
        registerPart(obj, explodeOffset);
      };

      // A. Classic / Pleated Rose-Gold / Ceremonial / Modern Kemis Silhouette
      const classicStyles = ['kemis_netela', 'kemis_ceremonial', 'kemis_modern'];

      const bodiceGroup = new THREE.Group();
      const bodicePoints = [
        new THREE.Vector2(0.15, 0),
        new THREE.Vector2(0.19, 0.18),
        new THREE.Vector2(0.24, 0.38),
        new THREE.Vector2(0.27, 0.48),
        new THREE.Vector2(0.13, 0.56),
      ];
      const bodice = new THREE.Mesh(new THREE.LatheGeometry(bodicePoints, 40), fabricMat);
      bodice.scale.set(1.08, 1, 0.72);
      bodice.position.set(0, 1.24, 0);
      bodiceGroup.add(bodice);

      const chestTibeb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.035), tibebMat);
      chestTibeb.position.set(0, 1.61, 0.17);
      chestTibeb.rotation.x = -0.14;
      bodiceGroup.add(chestTibeb);
      addStylePart(classicStyles, bodiceGroup, new THREE.Vector3(0, 0.18, 0.18));

      // Classic sleeves (hidden in kemis_modern)
      const sleevesGroup = new THREE.Group();
      for (const side of [-1, 1]) {
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.105, 0.5, 24), fabricMat);
        sleeve.position.set(side * 0.33, 1.42, 0.02);
        sleeve.rotation.z = side * 0.18;
        sleevesGroup.add(sleeve);

        const cuffBand = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.11, 0.075, 24), tibebMat);
        cuffBand.position.set(side * 0.37, 1.19, 0.035);
        cuffBand.rotation.z = side * 0.18;
        sleevesGroup.add(cuffBand);
      }
      sleevesGroup.visible =
        classicStyles.includes(currentStyle) && currentStyle !== 'kemis_modern';
      sleeveObjects.push(sleevesGroup);
      registerPart(sleevesGroup, new THREE.Vector3(0, 0.22, 0.28));

      // Classic pleated skirt with double horizontal Tibeb hem bands
      const skirtGroup = new THREE.Group();
      const skirtPoints = [
        new THREE.Vector2(0.51, 0),
        new THREE.Vector2(0.46, 0.24),
        new THREE.Vector2(0.36, 0.62),
        new THREE.Vector2(0.24, 0.96),
        new THREE.Vector2(0.16, 1.16),
      ];
      const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPoints, 56), fabricMat);
      skirt.scale.set(1.06, 1, 0.86);
      skirt.position.set(0, 0.12, 0);
      skirtGroup.add(skirt);

      const hemBand = new THREE.Mesh(
        new THREE.LatheGeometry([new THREE.Vector2(0.515, 0), new THREE.Vector2(0.47, 0.22)], 56),
        tibebMat
      );
      hemBand.scale.set(1.065, 1, 0.865);
      hemBand.position.set(0, 0.12, 0);
      skirtGroup.add(hemBand);

      const upperBand = new THREE.Mesh(
        new THREE.LatheGeometry([new THREE.Vector2(0.45, 0.32), new THREE.Vector2(0.43, 0.38)], 56),
        tibebMat
      );
      upperBand.scale.set(1.065, 1, 0.865);
      upperBand.position.set(0, 0.12, 0);
      skirtGroup.add(upperBand);

      const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.09, 40), tibebMat);
      waistBelt.scale.set(1.08, 1, 0.78);
      waistBelt.position.set(0, 1.24, 0);
      skirtGroup.add(waistBelt);
      addStylePart(classicStyles, skirtGroup, new THREE.Vector3(0, -0.05, 0.24));

      // B. Crimson Sweetheart Sleeveless Embroidered Kemis ('kemis_sweetheart')
      const sweetheartGroup = new THREE.Group();
      const swBodice = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.16, 0.44, 40),
        fabricMat
      );
      swBodice.scale.set(1.08, 1, 0.72);
      swBodice.position.set(0, 1.46, 0);
      sweetheartGroup.add(swBodice);

      const swChestTibeb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.244, 0.165, 0.24, 40),
        tibebMat
      );
      swChestTibeb.scale.set(1.09, 1, 0.74);
      swChestTibeb.position.set(0, 1.49, 0);
      sweetheartGroup.add(swChestTibeb);

      // Shoulder straps
      for (const sx of [-0.14, 0.14]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.24), tibebMat);
        strap.position.set(sx, 1.73, 0);
        sweetheartGroup.add(strap);
      }

      const swBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.185, 0.13, 40), tibebMat);
      swBelt.scale.set(1.08, 1, 0.76);
      swBelt.position.set(0, 1.24, 0);
      sweetheartGroup.add(swBelt);

      const swSkirtPts = [
        new THREE.Vector2(0.58, 0),
        new THREE.Vector2(0.49, 0.34),
        new THREE.Vector2(0.36, 0.72),
        new THREE.Vector2(0.17, 1.14),
      ];
      const swSkirt = new THREE.Mesh(new THREE.LatheGeometry(swSkirtPts, 56), fabricMat);
      swSkirt.scale.set(1.06, 1, 0.88);
      swSkirt.position.set(0, 0.1, 0);
      sweetheartGroup.add(swSkirt);

      // Multi-tier wide Aksum embroidered bands at lower third
      for (const [r0, h0, r1, h1] of [
        [0.585, 0.0, 0.54, 0.18],
        [0.525, 0.22, 0.48, 0.38],
        [0.465, 0.42, 0.43, 0.52],
      ]) {
        const tier = new THREE.Mesh(
          new THREE.LatheGeometry([new THREE.Vector2(r0, h0), new THREE.Vector2(r1, h1)], 56),
          tibebMat
        );
        tier.scale.set(1.065, 1, 0.885);
        tier.position.set(0, 0.1, 0);
        sweetheartGroup.add(tier);
      }
      addStylePart(['kemis_sweetheart'], sweetheartGroup, new THREE.Vector3(0, 0.08, 0.25));

      // C. Maroon & Gold Chiffon-Sleeve Gown ('kemis_maroon_gown')
      const maroonGroup = new THREE.Group();
      const mgBodice = new THREE.Mesh(
        new THREE.LatheGeometry(bodicePoints, 40),
        fabricMat
      );
      mgBodice.scale.set(1.08, 1, 0.72);
      mgBodice.position.set(0, 1.24, 0);
      maroonGroup.add(mgBodice);

      for (const side of [-1, 1]) {
        const mgSleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.095, 0.62, 24),
          accentSolidMat
        );
        mgSleeve.position.set(side * 0.34, 1.36, 0.025);
        mgSleeve.rotation.z = side * 0.18;
        maroonGroup.add(mgSleeve);

        const mgCuff = new THREE.Mesh(
          new THREE.CylinderGeometry(0.096, 0.102, 0.07, 24),
          trimSolidMat
        );
        mgCuff.position.set(side * 0.39, 1.07, 0.04);
        mgCuff.rotation.z = side * 0.18;
        maroonGroup.add(mgCuff);
      }

      const mgUpperSkirt = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.42, 0.34),
            new THREE.Vector2(0.32, 0.7),
            new THREE.Vector2(0.16, 1.15),
          ],
          56
        ),
        fabricMat
      );
      mgUpperSkirt.scale.set(1.06, 1, 0.86);
      mgUpperSkirt.position.set(0, 0.12, 0);
      maroonGroup.add(mgUpperSkirt);

      const mgLowerBorder = new THREE.Mesh(
        new THREE.LatheGeometry([new THREE.Vector2(0.55, 0), new THREE.Vector2(0.425, 0.35)], 56),
        accentSolidMat
      );
      mgLowerBorder.scale.set(1.065, 1, 0.865);
      mgLowerBorder.position.set(0, 0.12, 0);
      maroonGroup.add(mgLowerBorder);

      const mgGoldTrim = new THREE.Mesh(
        new THREE.LatheGeometry([new THREE.Vector2(0.555, 0), new THREE.Vector2(0.54, 0.05)], 56),
        trimSolidMat
      );
      mgGoldTrim.scale.set(1.068, 1, 0.868);
      mgGoldTrim.position.set(0, 0.12, 0);
      maroonGroup.add(mgGoldTrim);
      addStylePart(['kemis_maroon_gown'], maroonGroup, new THREE.Vector3(0, 0.08, 0.25));

      // D. Emerald Woven-Bodice Tiered Ruffle Kemis ('kemis_emerald_ruffle')
      const ruffleGroup = new THREE.Group();
      const emBodice = new THREE.Mesh(
        new THREE.CylinderGeometry(0.245, 0.165, 0.46, 40),
        tibebMat
      );
      emBodice.scale.set(1.08, 1, 0.72);
      emBodice.position.set(0, 1.47, 0);
      ruffleGroup.add(emBodice);

      for (const side of [-1, 1]) {
        const bishopSleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.11, 0.54, 24),
          fabricMat
        );
        bishopSleeve.position.set(side * 0.34, 1.4, 0.02);
        bishopSleeve.rotation.z = side * 0.18;
        ruffleGroup.add(bishopSleeve);

        const emCuff = new THREE.Mesh(
          new THREE.CylinderGeometry(0.088, 0.082, 0.12, 24),
          tibebMat
        );
        emCuff.position.set(side * 0.39, 1.12, 0.035);
        emCuff.rotation.z = side * 0.18;
        ruffleGroup.add(emCuff);
      }

      // 3 Tiered Ruffled Skirt Layers
      for (const [rBottom, rTop, yPos, h] of [
        [0.54, 0.42, 0.1, 0.38],
        [0.45, 0.33, 0.45, 0.38],
        [0.36, 0.17, 0.8, 0.46],
      ]) {
        const tier = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop, rBottom, h, 48),
          fabricMat
        );
        tier.scale.set(1.06, 1, 0.86);
        tier.position.set(0, yPos + h / 2, 0);
        ruffleGroup.add(tier);

        const ruffleRing = new THREE.Mesh(
          new THREE.TorusGeometry(rBottom * 0.98, 0.018, 10, 48),
          fabricMat
        );
        ruffleRing.rotation.x = Math.PI / 2;
        ruffleRing.scale.set(1.06, 0.86, 1);
        ruffleRing.position.set(0, yPos + 0.02, 0);
        ruffleGroup.add(ruffleRing);
      }
      addStylePart(['kemis_emerald_ruffle'], ruffleGroup, new THREE.Vector3(0, 0.08, 0.25));

      // 5. Draped Netela Shawl Overlay (toggleable across dresses)
      const shawlGroup = new THREE.Group();
      const drapeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.24, 1.78, 0.16),
        new THREE.Vector3(0.02, 1.46, 0.23),
        new THREE.Vector3(0.28, 1.14, 0.16),
        new THREE.Vector3(0.31, 0.86, -0.08),
        new THREE.Vector3(0.12, 1.48, -0.21),
        new THREE.Vector3(-0.22, 1.76, -0.13),
      ]);
      const netelaDrape = new THREE.Mesh(
        new THREE.TubeGeometry(drapeCurve, 48, 0.085, 14, true),
        currentStyle === 'kemis_maroon_gown' ? accentSolidMat : fabricMat
      );
      netelaDrape.scale.set(1.05, 1.0, 0.72);
      shawlGroup.add(netelaDrape);

      const shawlTip = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.56, 0.03),
        currentStyle === 'kemis_maroon_gown' ? accentSolidMat : fabricMat
      );
      shawlTip.position.set(-0.26, 1.24, -0.18);
      shawlTip.rotation.z = 0.16;
      shawlGroup.add(shawlTip);

      const shawlTibeb = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.13, 0.035), tibebMat);
      shawlTibeb.position.set(-0.3, 0.96, -0.18);
      shawlTibeb.rotation.z = 0.16;
      shawlGroup.add(shawlTibeb);

      shawlGroup.visible = config.hasShawl !== false;
      shawlObjects.push(shawlGroup);
      registerPart(shawlGroup, new THREE.Vector3(-0.22, 0.34, 0.38));

      root.position.y = -1.04;
    } else if (modelKey === 'habesha_mens_kuta') {
      const currentStyle = config.garmentStyle || 'kuta_tunic';

      // 2. Collarless Ceremonial Shemma Tunic
      const tunicGroup = new THREE.Group();
      const tunicGeo = new THREE.CylinderGeometry(0.23, 0.27, 0.88, 36);
      const tunic = new THREE.Mesh(tunicGeo, fabricMat);
      tunic.scale.set(1.12, 1, 0.72);
      tunic.position.set(0, 1.35, 0);
      tunicGroup.add(tunic);

      const collarBand = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 12, 32), tibebMat);
      collarBand.rotation.x = Math.PI / 2;
      collarBand.position.set(0, 1.79, 0.01);
      tunicGroup.add(collarBand);

      // Classic centered vertical placket
      const centerPlacket = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.42, 0.03), tibebMat);
      centerPlacket.position.set(0, 1.54, 0.175);
      centerPlacket.visible = currentStyle !== 'mens_cross_tunic';
      styleGroups.push({ styles: ['kuta_tunic', 'bernos_cloak'], object: centerPlacket });
      tunicGroup.add(centerPlacket);

      // Asymmetrical Cross-Embroidered Placket + Chest Cross ('mens_cross_tunic')
      const crossDetails = new THREE.Group();
      const diagPlacket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.86, 0.03), tibebMat);
      diagPlacket.position.set(-0.04, 1.34, 0.182);
      diagPlacket.rotation.z = 0.08;
      crossDetails.add(diagPlacket);

      const shoulderTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.085, 0.032), tibebMat);
      shoulderTrim.position.set(0.12, 1.72, 0.17);
      shoulderTrim.rotation.z = -0.35;
      crossDetails.add(shoulderTrim);

      // Lalibela gold cross emblem on chest
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.032), trimSolidMat);
      crossV.position.set(0.14, 1.38, 0.185);
      crossDetails.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.032), trimSolidMat);
      crossH.position.set(0.14, 1.4, 0.185);
      crossDetails.add(crossH);

      crossDetails.visible = currentStyle === 'mens_cross_tunic';
      styleGroups.push({ styles: ['mens_cross_tunic'], object: crossDetails });
      tunicGroup.add(crossDetails);

      const hemStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.268, 0.274, 0.08, 36), tibebMat);
      hemStripe.scale.set(1.12, 1, 0.72);
      hemStripe.position.set(0, 0.96, 0);
      tunicGroup.add(hemStripe);

      for (const side of [-1, 1]) {
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.072, 0.56, 20), fabricMat);
        sleeve.position.set(side * 0.33, 1.4, 0.02);
        sleeve.rotation.z = side * 0.18;
        tunicGroup.add(sleeve);

        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.078, 0.07, 20), tibebMat);
        cuff.position.set(side * 0.37, 1.15, 0.035);
        cuff.rotation.z = side * 0.18;
        tunicGroup.add(cuff);
      }
      registerPart(tunicGroup, new THREE.Vector3(0, 0.16, 0.22));

      // 3. Tailored Shemma Cotton Trousers
      const trouserGroup = new THREE.Group();
      for (const side of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.078, 0.88, 24), fabricMat);
        leg.position.set(side, 0.56, 0);
        trouserGroup.add(leg);
      }
      registerPart(trouserGroup, new THREE.Vector3(0, -0.14, 0.12));

      // 4. Draped Men's Kuta Shawl (toggleable)
      const kutaGroup = new THREE.Group();
      const kutaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.26, 1.76, 0.16),
        new THREE.Vector3(0.06, 1.48, 0.24),
        new THREE.Vector3(0.28, 1.16, 0.16),
        new THREE.Vector3(0.24, 1.56, -0.2),
        new THREE.Vector3(-0.22, 1.76, -0.14),
      ]);
      const kutaSash = new THREE.Mesh(new THREE.TubeGeometry(kutaCurve, 44, 0.095, 14, true), fabricMat);
      kutaGroup.add(kutaSash);

      const kutaBorder = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.04), tibebMat);
      kutaBorder.position.set(-0.28, 1.1, -0.18);
      kutaGroup.add(kutaBorder);

      kutaGroup.visible = config.hasShawl !== false;
      shawlObjects.push(kutaGroup);
      registerPart(kutaGroup, new THREE.Vector3(-0.24, 0.32, 0.36));

      // 5. Optional Heavy Wool Bernos Cloak
      const bernosGroup = new THREE.Group();
      const cloakGeo = new THREE.CylinderGeometry(0.26, 0.46, 1.15, 36, 1, true, Math.PI * 0.2, Math.PI * 1.6);
      const cloakMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#222423'),
        roughness: 0.9,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      const cloak = new THREE.Mesh(cloakGeo, cloakMat);
      cloak.position.set(0, 1.24, -0.02);
      bernosGroup.add(cloak);
      const goldBraid = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 10, 32), trimSolidMat);
      goldBraid.rotation.x = Math.PI / 2;
      goldBraid.position.set(0, 1.81, -0.02);
      bernosGroup.add(goldBraid);
      bernosGroup.visible = config.garmentStyle === 'bernos_cloak';
      capeObjects.push(bernosGroup);
      registerPart(bernosGroup, new THREE.Vector3(0, 0.25, -0.4));

      root.position.y = -1.04;
    } else {
      // 'netela_shawl' — Draped Double-Layer Netela / Gabi Bust Display
      const bust = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.68, 36), mannequinMat);
      bust.scale.set(1.15, 1, 0.72);
      bust.position.set(0, 1.38, 0);
      registerPart(bust, new THREE.Vector3(0, -0.1, -0.18));

      const shawlBody = new THREE.Group();
      const wrapPoints = [
        new THREE.Vector2(0.38, 0),
        new THREE.Vector2(0.34, 0.35),
        new THREE.Vector2(0.29, 0.68),
        new THREE.Vector2(0.22, 0.88),
      ];
      const wrapMesh = new THREE.Mesh(new THREE.LatheGeometry(wrapPoints, 48), fabricMat);
      wrapMesh.scale.set(1.12, 1, 0.78);
      wrapMesh.position.set(0, 0.92, 0);
      shawlBody.add(wrapMesh);

      const borderHem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.365, 0.385, 0.14, 48),
        tibebMat
      );
      borderHem.scale.set(1.12, 1, 0.78);
      borderHem.position.set(0, 0.98, 0);
      shawlBody.add(borderHem);

      const shoulderThrow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.045), fabricMat);
      shoulderThrow.position.set(0.24, 1.35, 0.17);
      shoulderThrow.rotation.z = -0.22;
      shoulderThrow.rotation.y = 0.28;
      shawlBody.add(shoulderThrow);

      const throwTibeb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.05), tibebMat);
      throwTibeb.position.set(0.31, 1.02, 0.17);
      throwTibeb.rotation.z = -0.22;
      throwTibeb.rotation.y = 0.28;
      shawlBody.add(throwTibeb);

      shawlObjects.push(shawlBody);
      registerPart(shawlBody, new THREE.Vector3(0, 0.22, 0.32));

      root.position.y = -1.04;
    }
  } else if (modelKey === 'jebena_coffee_set') {
    const clayMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.primaryHex || '#1C1D1E'),
      metalness: 0.08,
      roughness: config.roughness ?? 0.26,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    });
    primaryMaterials.push(clayMat);

    const woodTex = makeWoodGrainTexture(config.accentHex || '#6B4226', maxAnisotropy);
    textures.push(woodTex);
    const rekebotMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.accentHex || '#6B4226'),
      map: woodTex,
      roughness: 0.56,
      metalness: 0.04,
    });
    accentMaterials.push(rekebotMat);

    const strawMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.trimHex || '#C8A55B'),
      roughness: 0.85,
      metalness: 0.02,
    });
    trimMaterials.push(strawMat);

    const ciniMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FAF9F5'),
      roughness: 0.16,
      metalness: 0.02,
      clearcoat: 0.8,
    });

    // 1. Carved Wooden Rekebot Serving Stand
    const rekebotGroup = new THREE.Group();
    const trayTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.15), rekebotMat);
    trayTop.position.set(0, 0.34, 0);
    rekebotGroup.add(trayTop);
    for (const lx of [-0.74, 0.74]) {
      for (const lz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.34, 16), rekebotMat);
        leg.position.set(lx, 0.17, lz);
        rekebotGroup.add(leg);
      }
    }
    registerPart(rekebotGroup, new THREE.Vector3(0, -0.3, 0));

    // 2. Woven Straw Matot Ring Base
    const matot = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 16, 36), strawMat);
    matot.rotation.x = Math.PI / 2;
    matot.position.set(-0.42, 0.42, 0);
    registerPart(matot, new THREE.Vector3(-0.35, 0.02, 0.15));

    // 3. Burnished Black Clay Jebena Pot (Belly, Neck, Lip, Spout, Handle)
    const jebenaGroup = new THREE.Group();
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 40, 32), clayMat);
    belly.position.set(0, 0.34, 0);
    jebenaGroup.add(belly);

    const neckPoints = [
      new THREE.Vector2(0.085, 0),
      new THREE.Vector2(0.072, 0.25),
      new THREE.Vector2(0.088, 0.48),
      new THREE.Vector2(0.135, 0.62),
      new THREE.Vector2(0.115, 0.64),
    ];
    const neck = new THREE.Mesh(new THREE.LatheGeometry(neckPoints, 32), clayMat);
    neck.position.set(0, 0.64, 0);
    jebenaGroup.add(neck);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.022, 12, 28), clayMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.68, 0);
    jebenaGroup.add(collar);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 0.98, 0),
      new THREE.Vector3(-0.32, 0.88, 0),
      new THREE.Vector3(-0.3, 0.48, 0),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 24, 0.028, 12, false), clayMat);
    jebenaGroup.add(handle);

    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.24, 0.44, 0),
      new THREE.Vector3(0.38, 0.64, 0),
      new THREE.Vector3(0.45, 0.78, 0),
    ]);
    const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 18, 0.032, 14, false), clayMat);
    jebenaGroup.add(spout);

    jebenaGroup.position.set(-0.42, 0.39, 0);
    registerPart(jebenaGroup, new THREE.Vector3(-0.4, 0.48, 0));

    // 4. Four Porcelain Cini Handleless Cups
    const cupsGroup = new THREE.Group();
    const cupPts = [
      new THREE.Vector2(0.04, 0),
      new THREE.Vector2(0.068, 0.09),
      new THREE.Vector2(0.075, 0.14),
    ];
    const cupGeo = new THREE.LatheGeometry(cupPts, 24);
    for (const [cx, cz] of [
      [0.2, -0.22],
      [0.48, -0.22],
      [0.2, 0.14],
      [0.48, 0.14],
    ]) {
      const cup = new THREE.Mesh(cupGeo, ciniMat);
      cup.position.set(cx, 0.38, cz);
      cupsGroup.add(cup);
    }
    registerPart(cupsGroup, new THREE.Vector3(0.36, 0.28, 0.24));

    // 5. Brass Etanch Incense Burner
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.trimHex || '#C8A55B'),
      metalness: 0.88,
      roughness: 0.24,
    });
    trimMaterials.push(brassMat);
    const burner = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 0.16, 20), brassMat);
    stem.position.set(0, 0.08, 0);
    burner.add(stem);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.09, 24), brassMat);
    bowl.position.set(0, 0.19, 0);
    burner.add(bowl);
    burner.position.set(0.66, 0.38, 0.32);
    registerPart(burner, new THREE.Vector3(0.55, 0.25, 0.32));

    root.position.y = -0.62;
  } else if (modelKey === 'mesob_basket') {
    const mesobWeave = makeMesobWeaveTexture(
      config.accentHex || '#9B2424',
      config.trimHex || '#1F4E46',
      maxAnisotropy
    );
    textures.push(mesobWeave.texture);
    tibebRedraws.push(mesobWeave.redraw);

    const wovenMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.primaryHex || '#FFFFFF'),
      map: mesobWeave.texture,
      roughness: 0.78,
      metalness: 0.02,
      sheen: 0.2,
    });
    primaryMaterials.push(wovenMat);

    // 1. Hourglass Coiled Base Pedestal
    const basePts = [
      new THREE.Vector2(0.46, 0),
      new THREE.Vector2(0.32, 0.24),
      new THREE.Vector2(0.24, 0.52),
      new THREE.Vector2(0.36, 0.76),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 48), wovenMat);
    registerPart(base, new THREE.Vector3(0, -0.35, 0));

    // 2. Wide Serving Bowl & Rim
    const bowlPts = [
      new THREE.Vector2(0.36, 0.76),
      new THREE.Vector2(0.68, 0.96),
      new THREE.Vector2(0.74, 1.16),
      new THREE.Vector2(0.68, 1.18),
      new THREE.Vector2(0.35, 0.84),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 48), wovenMat);
    registerPart(bowl, new THREE.Vector3(0, 0.08, 0));

    // 3. Fitted Conical Lid + Braided Finial
    const lidGroup = new THREE.Group();
    const lidPts = [
      new THREE.Vector2(0.73, 0),
      new THREE.Vector2(0.48, 0.34),
      new THREE.Vector2(0.16, 0.62),
      new THREE.Vector2(0.06, 0.72),
    ];
    const lid = new THREE.Mesh(new THREE.LatheGeometry(lidPts, 48), wovenMat);
    lidGroup.add(lid);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 16), accentMat);
    finial.position.set(0, 0.76, 0);
    lidGroup.add(finial);
    lidGroup.position.set(0, 1.15, 0);
    registerPart(lidGroup, new THREE.Vector3(0, 0.68, 0));

    root.position.y = -0.88;
  } else if (modelKey === 'kebero_drum') {
    const woodTex = makeWoodGrainTexture(config.primaryHex || '#5C3822', maxAnisotropy);
    textures.push(woodTex);
    const wanzaMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.primaryHex || '#5C3822'),
      map: woodTex,
      roughness: 0.48,
      metalness: 0.05,
    });
    primaryMaterials.push(wanzaMat);

    const hideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#EAE1CE'),
      roughness: 0.72,
      metalness: 0.02,
      sheen: 0.25,
    });

    const lacingMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.accentHex || '#8A5632'),
      roughness: 0.76,
      metalness: 0.02,
    });
    accentMaterials.push(lacingMat);

    // 1. Carved Tapered Wanza Wood Shell
    const shellPts = [
      new THREE.Vector2(0.32, 0),
      new THREE.Vector2(0.44, 0.68),
      new THREE.Vector2(0.56, 1.38),
      new THREE.Vector2(0.52, 1.44),
    ];
    const shell = new THREE.Mesh(new THREE.LatheGeometry(shellPts, 44), wanzaMat);
    registerPart(shell, new THREE.Vector3(0, 0, 0));

    // 2. Top & Bottom Parchment Drumheads
    const topHead = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.045, 44), hideMat);
    topHead.position.set(0, 1.44, 0);
    registerPart(topHead, new THREE.Vector3(0, 0.42, 0));

    const bottomHead = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 40), hideMat);
    bottomHead.position.set(0, 0.01, 0);
    registerPart(bottomHead, new THREE.Vector3(0, -0.38, 0));

    // 3. Rawhide Tension Lacing Network
    const laceGroup = new THREE.Group();
    const count = 16;
    for (let i = 0; i < count; i++) {
      const a1 = (i / count) * Math.PI * 2;
      const a2 = ((i + 0.5) / count) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a1) * 0.34, 0.03, Math.sin(a1) * 0.34),
        new THREE.Vector3(Math.cos(a2) * 0.48, 0.72, Math.sin(a2) * 0.48),
        new THREE.Vector3(Math.cos(a1) * 0.58, 1.42, Math.sin(a1) * 0.58),
      ]);
      laceGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.014, 8, false), lacingMat));
    }
    registerPart(laceGroup, new THREE.Vector3(0, 0.12, 0.25));

    root.position.y = -0.72;
  } else if (modelKey === 'aether_espresso') {
    // 1. Main chassis body (beveled ExtrudeGeometry)
    const bodyGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.55, 1.38, 0.08), {
      depth: 1.25,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 4,
    });
    bodyGeo.center();
    const body = new THREE.Mesh(bodyGeo, primaryMat);
    body.position.set(0, 0.76, -0.18);
    registerPart(body, new THREE.Vector3(0, 0.05, -0.35));

    // 2. Brushed stainless front fascia
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 0.16), chromeMat);
    fascia.position.set(0, 1.08, 0.44);
    registerPart(fascia, new THREE.Vector3(0, 0.18, 0.42));

    // 3. Drip tray stainless deck & grate
    const dripBase = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.18, 1.02), chromeMat);
    dripBase.position.set(0, 0.12, 0.18);
    registerPart(dripBase, new THREE.Vector3(0, -0.22, 0.32));

    const grate = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.025, 0.68), darkMatteMat);
    grate.position.set(0, 0.22, 0.32);
    registerPart(grate, new THREE.Vector3(0, -0.05, 0.42));

    // 4. Top walnut cup warmer rail
    const woodTex = makeWoodGrainTexture(config.accentHex || '#6E472B', maxAnisotropy);
    textures.push(woodTex);
    const woodMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.accentHex || '#6E472B'),
      map: woodTex,
      metalness: 0.05,
      roughness: 0.58,
      clearcoat: 0.12,
    });
    accentMaterials.push(woodMat);

    const topTray = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 0.96), woodMat);
    topTray.position.set(0, 1.54, -0.14);
    registerPart(topTray, new THREE.Vector3(0, 0.52, 0));

    // 5. Analog 15-bar pressure gauge with procedural dial
    const gaugeGroup = new THREE.Group();
    const gaugeRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.09, 36),
      chromeMat
    );
    gaugeRim.rotation.x = Math.PI / 2;
    gaugeGroup.add(gaugeRim);

    const dialTex = makeGaugeDialTexture(maxAnisotropy);
    textures.push(dialTex);
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.185, 36),
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.25, metalness: 0.05 })
    );
    dialFace.position.z = 0.048;
    gaugeGroup.add(dialFace);
    gaugeGroup.position.set(0.08, 1.12, 0.53);
    registerPart(gaugeGroup, new THREE.Vector3(0.05, 0.24, 0.72));

    // 6. Toggle switches bank
    const switchBank = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const toggle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.06), chromeMat);
      toggle.position.set(-0.52 + i * 0.14, 1.12, 0.55);
      toggle.rotation.x = i === 0 ? -0.25 : 0.2;
      switchBank.add(toggle);
    }
    registerPart(switchBank, new THREE.Vector3(-0.25, 0.22, 0.65));

    // 7. Saturated 58mm grouphead + walnut portafilter
    const pfGroup = new THREE.Group();
    const groupHead = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.22, 32), chromeMat);
    groupHead.position.set(0, 0.68, 0.36);
    pfGroup.add(groupHead);

    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.16, 32), chromeMat);
    basket.position.set(0, 0.54, 0.36);
    pfGroup.add(basket);

    const handlePoints = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.048, 0.06),
      new THREE.Vector2(0.068, 0.42),
      new THREE.Vector2(0.052, 0.54),
      new THREE.Vector2(0.01, 0.56),
    ];
    const handleGeo = new THREE.LatheGeometry(handlePoints, 24);
    const handle = new THREE.Mesh(handleGeo, woodMat);
    handle.rotation.x = Math.PI / 2 + 0.15;
    handle.rotation.z = 0.36;
    handle.position.set(-0.08, 0.55, 0.45);
    pfGroup.add(handle);
    registerPart(pfGroup, new THREE.Vector3(-0.18, -0.05, 0.62));

    // 8. Articulating steam wand (TubeGeometry)
    const wandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.54, 0.78, 0.4),
      new THREE.Vector3(0.58, 0.58, 0.5),
      new THREE.Vector3(0.54, 0.32, 0.56),
    ]);
    const wand = new THREE.Mesh(new THREE.TubeGeometry(wandCurve, 24, 0.028, 16, false), chromeMat);
    registerPart(wand, new THREE.Vector3(0.45, 0.05, 0.45));

    // 9. Side walnut steam rotary knob
    const steamKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 28), woodMat);
    steamKnob.rotation.z = Math.PI / 2;
    steamKnob.position.set(0.84, 1.18, 0.25);
    registerPart(steamKnob, new THREE.Vector3(0.52, 0.18, 0.15));

    // Center vertically so base sits on y = 0
    root.position.y = -0.78;
  } else if (modelKey === 'helios_lamp') {
    // 1. Weighted cylindrical CNC base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.34, 48), primaryMat);
    base.position.set(0.46, 0.17, 0);
    registerPart(base, new THREE.Vector3(0.15, -0.25, 0));

    // 2. Knurled solid brass rotary dimmer dial
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 36), accentMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0.32, 0.17, 0.43);
    registerPart(dial, new THREE.Vector3(0.15, -0.15, 0.48));

    // 3. Lower brass turret joint
    const lowerJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 24), accentMat);
    lowerJoint.position.set(0.46, 0.42, 0);
    registerPart(lowerJoint, new THREE.Vector3(0.15, 0.05, 0));

    // 4. Lower dual-truss articulated rods
    const lowerArm = new THREE.Group();
    const rodGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.18, 16);
    for (const offset of [-0.055, 0.055]) {
      const rod = new THREE.Mesh(rodGeo, primaryMat);
      rod.position.set(0.68 + offset * 0.6, 0.96, offset * 0.8);
      rod.rotation.z = -0.34;
      lowerArm.add(rod);
    }
    registerPart(lowerArm, new THREE.Vector3(0.38, 0.25, 0));

    // 5. Elbow pivot hub
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 24), accentMat);
    elbow.rotation.x = Math.PI / 2;
    elbow.position.set(0.88, 1.5, 0);
    registerPart(elbow, new THREE.Vector3(0.45, 0.45, 0));

    // 6. Upper cantilever linkage
    const upperArm = new THREE.Group();
    const uRodGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.38, 16);
    for (const dy of [-0.045, 0.045]) {
      const rod = new THREE.Mesh(uRodGeo, primaryMat);
      rod.position.set(0.24, 1.46 + dy, 0);
      rod.rotation.z = Math.PI / 2 + 0.08;
      upperArm.add(rod);
    }
    registerPart(upperArm, new THREE.Vector3(-0.05, 0.5, 0));

    // 7. Spun aluminum conical reflector shade + warm emitter lens
    const shadeGroup = new THREE.Group();
    const shadePoints = [
      new THREE.Vector2(0.13, 0.48),
      new THREE.Vector2(0.19, 0.34),
      new THREE.Vector2(0.34, 0),
    ];
    const shadeGeo = new THREE.LatheGeometry(shadePoints, 48);
    const shade = new THREE.Mesh(shadeGeo, primaryMat);
    shadeGroup.add(shade);

    const diffuser = new THREE.Mesh(
      new THREE.CircleGeometry(0.31, 36),
      new THREE.MeshStandardMaterial({
        color: 0xfff3d6,
        emissive: 0xffdca0,
        emissiveIntensity: 0.7,
        roughness: 0.35,
      })
    );
    diffuser.rotation.x = Math.PI / 2;
    diffuser.position.y = 0.04;
    shadeGroup.add(diffuser);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 20), accentMat);
    neck.rotation.z = Math.PI / 2;
    neck.position.set(0.22, 0.3, 0);
    shadeGroup.add(neck);

    shadeGroup.position.set(-0.62, 1.16, 0);
    shadeGroup.rotation.z = -0.34;
    registerPart(shadeGroup, new THREE.Vector3(-0.58, 0.42, 0));

    root.position.y = -0.82;
  } else if (modelKey === 'chronos_watch') {
    // 1. Bead-blasted Grade 5 Titanium main case & sculpted lugs
    const caseBody = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.66, 0.24, 64), primaryMat);
    caseBody.position.set(0, 0.24, 0);
    registerPart(caseBody, new THREE.Vector3(0, 0, 0));

    // 2. Four chamfered lugs
    const lugsGroup = new THREE.Group();
    const lugGeo = new THREE.BoxGeometry(0.16, 0.18, 0.42);
    for (const sx of [-0.34, 0.34]) {
      for (const sz of [-0.66, 0.66]) {
        const lug = new THREE.Mesh(lugGeo, primaryMat);
        lug.position.set(sx, 0.22, sz);
        lug.rotation.x = sz > 0 ? 0.14 : -0.14;
        lugsGroup.add(lug);
      }
    }
    registerPart(lugsGroup, new THREE.Vector3(0, -0.08, 0));

    // 3. Engraved tachymeter bezel ring
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.068, 20, 64), primaryMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, 0.37, 0);
    registerPart(bezel, new THREE.Vector3(0, 0.34, 0));

    // 4. Tricompax dial with high-resolution procedural CanvasTexture
    const dialTex = makeWatchDialTexture(maxAnisotropy);
    textures.push(dialTex);
    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(0.58, 64),
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.45, metalness: 0.15 })
    );
    dial.rotation.x = -Math.PI / 2;
    dial.position.set(0, 0.372, 0);
    registerPart(dial, new THREE.Vector3(0, 0.18, 0));

    // 5. Domed sapphire crystal (software-GL safe transparency)
    const crystal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.59, 0.035, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.05,
        roughness: 0.04,
        transmission: isSoftwareGl ? 0 : 0.9,
        transparent: true,
        opacity: isSoftwareGl ? 0.24 : 1,
        ior: 1.76,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    crystal.renderOrder = 4;
    crystal.position.set(0, 0.41, 0);
    registerPart(crystal, new THREE.Vector3(0, 0.56, 0));

    // 6. Knurled crown + twin piston chronograph pushers
    const controlsGroup = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 28), primaryMat);
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0.74, 0.25, 0);
    controlsGroup.add(crown);

    for (const pz of [-0.36, 0.36]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 18), primaryMat);
      stem.rotation.z = Math.PI / 2;
      stem.position.set(0.68, 0.25, pz);
      stem.rotation.y = pz > 0 ? -0.45 : 0.45;
      controlsGroup.add(stem);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 20), primaryMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(0.75, 0.25, pz * 1.12);
      cap.rotation.y = pz > 0 ? -0.45 : 0.45;
      controlsGroup.add(cap);
    }
    registerPart(controlsGroup, new THREE.Vector3(0.45, 0.08, 0));

    // 7. Curved saddle leather strap halves
    const leatherMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.accentHex || '#4E3424'),
      metalness: 0.04,
      roughness: 0.72,
      sheen: 0.35,
    });
    accentMaterials.push(leatherMat);

    for (const dir of [-1, 1]) {
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.22, dir * 0.72),
        new THREE.Vector3(0, 0.16, dir * 1.12),
        new THREE.Vector3(0, 0.03, dir * 1.48),
      ]);
      const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 20, 0.08, 12, false), leatherMat);
      strap.scale.set(3.2, 0.45, 1);
      registerPart(strap, new THREE.Vector3(0, -0.05, dir * 0.45));
    }

    // 8. Exhibition caseback plate
    const caseback = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.06, 48), chromeMat);
    caseback.position.set(0, 0.1, 0);
    registerPart(caseback, new THREE.Vector3(0, -0.35, 0));

    root.position.y = -0.2;
    root.rotation.x = 0.45;
  } else if (modelKey === 'solis_chair') {
    // 1. Laminated European white oak bentwood side arm rails
    const woodTex = makeWoodGrainTexture(config.accentHex || '#C9A87C', maxAnisotropy);
    textures.push(woodTex);
    const oakMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.accentHex || '#C9A87C'),
      map: woodTex,
      metalness: 0.04,
      roughness: 0.54,
    });
    accentMaterials.push(oakMat);

    const leatherMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.primaryHex || '#9C5B34'),
      metalness: 0.05,
      roughness: 0.62,
      sheen: 0.4,
    });
    primaryMaterials.push(leatherMat);

    const railPoints = [
      new THREE.Vector3(0, 0.05, 0.52),
      new THREE.Vector3(0, 0.72, 0.56),
      new THREE.Vector3(0, 0.88, 0.18),
      new THREE.Vector3(0, 0.74, -0.32),
      new THREE.Vector3(0, 1.38, -0.62),
    ];
    for (const side of [-0.62, 0.62]) {
      const curve = new THREE.CatmullRomCurve3(
        railPoints.map((p) => new THREE.Vector3(side, p.y, p.z))
      );
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 44, 0.055, 16, false), oakMat);
      rail.scale.set(0.68, 1, 1);
      registerPart(rail, new THREE.Vector3(side * 0.55, 0.08, 0));
    }

    // 2. Front oak stretcher bar
    const stretcher = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.08), oakMat);
    stretcher.position.set(0, 0.44, 0.54);
    registerPart(stretcher, new THREE.Vector3(0, -0.05, 0.42));

    // 3. Blackened tubular steel cantilever base
    const baseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62, 0.05, 0.5),
      new THREE.Vector3(-0.62, 0.05, -0.58),
      new THREE.Vector3(0.62, 0.05, -0.58),
      new THREE.Vector3(0.62, 0.05, 0.5),
    ]);
    const steelBase = new THREE.Mesh(new THREE.TubeGeometry(baseCurve, 48, 0.036, 14, false), darkMatteMat);
    registerPart(steelBase, new THREE.Vector3(0, -0.36, 0));

    // 4. Rear steel diagonal tension struts
    const strutGroup = new THREE.Group();
    for (const sx of [-0.28, 0.28]) {
      const sCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.2, 0.06, -0.55),
        new THREE.Vector3(sx, 0.56, -0.36),
      ]);
      strutGroup.add(new THREE.Mesh(new THREE.TubeGeometry(sCurve, 12, 0.02, 10, false), darkMatteMat));
    }
    registerPart(strutGroup, new THREE.Vector3(0, -0.18, -0.38));

    // 5. Tension-suspended saddle leather seat & backrest sling
    const seatGeo = new THREE.BoxGeometry(1.12, 0.055, 0.74);
    const seat = new THREE.Mesh(seatGeo, leatherMat);
    seat.position.set(0, 0.56, 0.14);
    seat.rotation.x = 0.16;
    registerPart(seat, new THREE.Vector3(0, 0.28, 0.22));

    const backGeo = new THREE.BoxGeometry(1.12, 0.94, 0.055);
    const back = new THREE.Mesh(backGeo, leatherMat);
    back.position.set(0, 1.0, -0.38);
    back.rotation.x = -0.38;
    registerPart(back, new THREE.Vector3(0, 0.36, -0.28));

    root.position.y = -0.68;
  } else {
    // DEFAULT: 'monolith_monitor' — Precision 10-part Billet-Milled Reference Studio Monitor
    // 1. Main CNC milled aluminum enclosure (rounded bevel ExtrudeGeometry)
    const cabGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.18, 1.82, 0.08), {
      depth: 1.06,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.04,
      bevelSegments: 5,
    });
    cabGeo.center();
    const cabinet = new THREE.Mesh(cabGeo, primaryMat);
    cabinet.position.set(0, 0.98, 0);
    registerPart(cabinet, new THREE.Vector3(0, 0, -0.22));

    // 2. Machined elliptical tweeter waveguide recess & silk dome
    const wgGroup = new THREE.Group();
    const wgPoints = [
      new THREE.Vector2(0.08, 0),
      new THREE.Vector2(0.14, 0.03),
      new THREE.Vector2(0.27, 0.08),
      new THREE.Vector2(0.32, 0.07),
    ];
    const wgGeo = new THREE.LatheGeometry(wgPoints, 48);
    const waveguide = new THREE.Mesh(wgGeo, primaryMat);
    waveguide.rotation.x = Math.PI / 2;
    wgGroup.add(waveguide);

    const tweeterDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 32, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      darkMatteMat
    );
    tweeterDome.rotation.x = Math.PI / 2;
    tweeterDome.position.z = 0.015;
    wgGroup.add(tweeterDome);
    wgGroup.position.set(0, 1.44, 0.54);
    registerPart(wgGroup, new THREE.Vector3(0, 0.14, 0.56));

    // 3. 6.5" Woven Kevlar Woofer assembly (surround ring + ribbed cone + phase plug)
    const wooferGroup = new THREE.Group();
    const trimRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.038, 20, 56), darkMatteMat);
    wooferGroup.add(trimRing);

    const kevlarTex = makeKevlarWeaveTexture(maxAnisotropy);
    textures.push(kevlarTex);
    const kevlarMat = new THREE.MeshStandardMaterial({
      map: kevlarTex,
      roughness: 0.74,
      metalness: 0.12,
    });

    const conePoints = [
      new THREE.Vector2(0.08, -0.14),
      new THREE.Vector2(0.24, -0.07),
      new THREE.Vector2(0.4, 0),
    ];
    const coneGeo = new THREE.LatheGeometry(conePoints, 48);
    const cone = new THREE.Mesh(coneGeo, kevlarMat);
    cone.rotation.x = Math.PI / 2;
    wooferGroup.add(cone);

    const dustCap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 32, 20), darkMatteMat);
    dustCap.scale.set(1, 1, 0.65);
    dustCap.position.z = -0.08;
    wooferGroup.add(dustCap);

    wooferGroup.position.set(0, 0.68, 0.57);
    registerPart(wooferGroup, new THREE.Vector3(0, -0.04, 0.62));

    // 4. Stepped gain rotary control dial (front bottom-right)
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.09, 28), primaryMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.39, 0.24, 0.58);
    registerPart(knob, new THREE.Vector3(0.26, -0.1, 0.52));

    // 5. Rear machined aluminum heat-sink amplifier plate + bass reflex port
    const rearGroup = new THREE.Group();
    const ampPlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.48, 0.06), darkMatteMat);
    rearGroup.add(ampPlate);
    for (let i = -5; i <= 5; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.85, 0.08), darkMatteMat);
      fin.position.set(i * 0.075, -0.22, -0.05);
      rearGroup.add(fin);
    }
    const portRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 14, 32), chromeMat);
    portRing.position.set(0, 0.44, -0.03);
    rearGroup.add(portRing);
    rearGroup.position.set(0, 0.98, -0.57);
    registerPart(rearGroup, new THREE.Vector3(0, 0, -0.62));

    // 6. Four solid C360 knurled brass isolation plinth feet
    const feetGroup = new THREE.Group();
    const footGeo = new THREE.CylinderGeometry(0.095, 0.105, 0.1, 28);
    const padGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.025, 24);
    for (const fx of [-0.42, 0.42]) {
      for (const fz of [-0.36, 0.36]) {
        const foot = new THREE.Mesh(footGeo, accentMat);
        foot.position.set(fx, 0.06, fz);
        feetGroup.add(foot);
        const pad = new THREE.Mesh(padGeo, darkMatteMat);
        pad.position.set(fx, 0.012, fz);
        feetGroup.add(pad);
      }
    }
    registerPart(feetGroup, new THREE.Vector3(0, -0.38, 0));

    root.position.y = -0.96;
  }

  const baseScale = config.scale || 1.0;
  root.scale.setScalar(baseScale);

  const dispose = () => {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    primaryMaterials,
    accentMaterials,
    trimMaterials,
    shawlObjects,
    sleeveObjects,
    capeObjects,
    styleGroups,
    tibebRedraws,
    explodableParts,
    dispose,
  };
}

export function applyVariantToRig(rig: ProceduralProductRig, config: VariantConfig3D) {
  for (const m of rig.primaryMaterials) {
    m.color.set(config.primaryHex || '#7A7E7B');
    m.metalness = config.metalness ?? m.metalness;
    m.roughness = config.roughness ?? m.roughness;
    m.needsUpdate = true;
  }
  for (const m of rig.accentMaterials) {
    m.color.set(config.accentHex || '#C2A35B');
    m.needsUpdate = true;
  }
  for (const m of rig.trimMaterials) {
    m.color.set(config.trimHex || config.accentHex || '#C89D3C');
    m.needsUpdate = true;
  }
  for (const redraw of rig.tibebRedraws) {
    redraw(config.accentHex || '#1F4E46', config.trimHex || '#C89D3C');
  }
  const activeStyle = config.garmentStyle || 'kemis_netela';
  for (const sg of rig.styleGroups) {
    sg.object.visible = sg.styles.includes(activeStyle);
  }
  for (const s of rig.shawlObjects) {
    s.visible = config.hasShawl !== false;
  }
  for (const sl of rig.sleeveObjects) {
    sl.visible =
      ['kemis_netela', 'kemis_ceremonial'].includes(activeStyle);
  }
  for (const c of rig.capeObjects) {
    c.visible = activeStyle === 'bernos_cloak';
  }
  const s = config.scale || 1.0;
  rig.root.scale.setScalar(s);
}
