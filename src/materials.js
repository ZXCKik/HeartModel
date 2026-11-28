import * as THREE from 'three';

/**
 * 生成可平铺的组织微表面纹理。
 * 只使用程序化噪声，避免额外贴图请求，也能让网格在手机端保持轻量。
 */
function createTissueTextures(renderer) {
  const size = 256;
  const heights = new Float32Array(size * size);

  const hash2 = (x, y, period, seed) => {
    const ix = ((x % period) + period) % period;
    const iy = ((y % period) + period) % period;
    const v = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
    return v - Math.floor(v);
  };

  const smooth = (t) => t * t * (3 - 2 * t);

  const periodicNoise = (x, y, period, seed) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const a = hash2(ix, iy, period, seed);
    const b = hash2(ix + 1, iy, period, seed);
    const c = hash2(ix, iy + 1, period, seed);
    const d = hash2(ix + 1, iy + 1, period, seed);
    return (
      a * (1 - fx) * (1 - fy) +
      b * fx * (1 - fy) +
      c * (1 - fx) * fy +
      d * fx * fy
    );
  };

  const fbm = (x, y, basePeriod, seed, octaves = 3) => {
    let value = 0;
    let amplitude = 0.55;
    let period = basePeriod;
    for (let i = 0; i < octaves; i++) {
      value += amplitude * periodicNoise(x * period, y * period, period, seed + i * 17.3);
      period *= 2;
      amplitude *= 0.48;
    }
    return value;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const broad = fbm(u, v, 3, 2.4, 3);
      const medium = fbm(u, v, 8, 8.1, 3);
      const fine = fbm(u, v, 16, 21.7, 2);
      heights[y * size + x] = broad * 0.64 + medium * 0.26 + fine * 0.1;
    }
  }

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < heights.length; i++) {
    if (heights[i] < min) min = heights[i];
    if (heights[i] > max) max = heights[i];
  }
  const range = max - min || 1;
  for (let i = 0; i < heights.length; i++) heights[i] = (heights[i] - min) / range;

  const normalData = new Uint8Array(size * size * 4);
  const roughnessData = new Uint8Array(size * size * 4);
  const get = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
  const strength = 2.1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const left = get(x - 1, y);
      const right = get(x + 1, y);
      const down = get(x, y - 1);
      const up = get(x, y + 1);
      const nx = -(right - left) * strength;
      const ny = -(up - down) * strength;
      const nz = 1;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      normalData[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;

      const h = heights[y * size + x];
      const rough = Math.min(1, Math.max(0.2, 0.66 + (h - 0.5) * 0.34));
      const byte = Math.round(rough * 255);
      roughnessData[idx] = byte;
      roughnessData[idx + 1] = byte;
      roughnessData[idx + 2] = byte;
      roughnessData[idx + 3] = 255;
    }
  }

  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.anisotropy = maxAniso;
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughnessData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.generateMipmaps = true;
  roughnessMap.anisotropy = maxAniso;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap, maxAniso };
}

/**
 * 为没有 UV 的解剖网格生成柱面 UV，并写入柔和的顶点色。
 * 微纹理只用于肌理，不追求纹理坐标与临床解剖的严格对应。
 */
export function paintGeometry(geometry, kind = 'heart', seed = 0) {
  if (!geometry?.attributes?.position) return;
  const position = geometry.attributes.position;
  const count = position.count;
  const uv = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const angle = Math.atan2(z, x);
    uv[i * 2] = angle * 0.8 + seed * 0.11;
    uv[i * 2 + 1] = y * 19 + seed * 0.07;

    const n1 = Math.sin(x * 173 + Math.sin(y * 97 + z * 81) * 2.2 + seed) * 0.5 + 0.5;
    const n2 = Math.sin(x * 421 + y * 263 - z * 367 + seed * 4.1) * 0.5 + 0.5;
    let tint = 0.84 + n1 * 0.2 + n2 * 0.05;
    let warm = 1.0;
    let cool = 1.0;
    if (kind === 'heart') {
      warm = 1 + n1 * 0.035;
      cool = 1 - n1 * 0.015;
      const patch = Math.pow(Math.max(0, Math.sin(x * 71 + z * 47 + Math.sin(y * 63) * 2.1) * 0.5 + 0.5), 9);
      tint *= 1 - patch * 0.1;
      warm *= 1 - patch * 0.04;
    } else if (kind === 'valve') {
      tint = 0.93 + n1 * 0.1;
      warm = 1.01;
      cool = 0.99;
    } else if (kind === 'vessel') {
      warm = 1 + n2 * 0.02;
      cool = 1 - n2 * 0.015;
    }
    colors[i * 3] = tint * warm;
    colors[i * 3 + 1] = tint * (0.98 + n2 * 0.02);
    colors[i * 3 + 2] = tint * cool;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.attributes.uv.needsUpdate = true;
  geometry.attributes.color.needsUpdate = true;
}

const PART_STYLE = {
  'right-atrium': { kind: 'heart', color: 0x7c302c },
  'left-atrium': { kind: 'heart', color: 0x843430 },
  'right-ventricle': { kind: 'heart', color: 0x762d29 },
  'left-ventricle': { kind: 'heart', color: 0x80322c },
  'tricuspid-valve': { kind: 'valve', color: 0xd7c5a3 },
  'mitral-valve': { kind: 'valve', color: 0xd9c7a5 },
  'pulmonary-valve': { kind: 'valve', color: 0xdacbab },
  'aortic-valve': { kind: 'valve', color: 0xdcccad },
  'aorta': { kind: 'artery', color: 0xa53630, flowColor: 0xff9f83 },
  'pulmonary-trunk': { kind: 'pulmonary-artery', color: 0x4b5f9d, flowColor: 0x9ec0ff },
  'vena-cavae': { kind: 'vein', color: 0x40558f, flowColor: 0x91afff },
  'pulmonary-veins': { kind: 'pulmonary-vein', color: 0x9a574e, flowColor: 0xffa18d },
  'coronary-arteries': { kind: 'coronary-artery', color: 0xb33a31, flowColor: 0xffb187 },
  'cardiac-veins': { kind: 'cardiac-vein', color: 0x465aa2, flowColor: 0x9dbbff },
  'conduction-system': { kind: 'conduction', color: 0xd7ab58 },
};

export function createHeartMaterials(renderer) {
  const textures = createTissueTextures(renderer);
  const controllers = new Map();
  const allMaterials = [];
  let selectedId = null;

  const getStyle = (partId) =>
    PART_STYLE[partId] || { kind: 'heart', color: 0x8f3f38 };

  const materialFor = (partId, variant = 'exterior') => {
    const key = `${partId}:${variant}`;
    if (controllers.has(key)) return controllers.get(key).material;

    const style = getStyle(partId);
    const isInner = variant === 'inner';
    const isMuscle = variant === 'muscle';
    const kind = isInner ? 'inner' : isMuscle ? 'muscle' : style.kind;
    let color = new THREE.Color(style.color);
    let roughness = 0.52;
    let metalness = 0;
    let clearcoat = 0.4;
    let clearcoatRoughness = 0.3;
    let sheen = 0.25;
    let sheenColor = new THREE.Color(0xffc5b2);
    let normalScale = 0.32;
    let envMapIntensity = 0.72;
    let side = THREE.FrontSide;
    let emissive = new THREE.Color(0x000000);
    let emissiveIntensity = 0;

    if (kind === 'heart') {
      roughness = 0.58;
      clearcoat = 0.28;
      clearcoatRoughness = 0.42;
      sheen = 0.22;
      normalScale = 0.12;
    } else if (kind === 'inner' || kind === 'muscle') {
      color = kind === 'muscle' ? new THREE.Color(0x6d2722) : new THREE.Color(0x4f1b19);
      roughness = kind === 'muscle' ? 0.72 : 0.82;
      clearcoat = 0.06;
      clearcoatRoughness = 0.6;
      sheen = 0.1;
      normalScale = kind === 'muscle' ? 0.36 : 0.42;
      side = kind === 'inner' ? THREE.BackSide : THREE.FrontSide;
      envMapIntensity = 0.42;
    } else if (kind === 'valve') {
      roughness = 0.43;
      clearcoat = 0.28;
      clearcoatRoughness = 0.34;
      sheen = 0.34;
      sheenColor = new THREE.Color(0xfff2d6);
      normalScale = 0.045;
      side = THREE.DoubleSide;
      envMapIntensity = 0.78;
    } else if (kind === 'artery' || kind === 'pulmonary-artery') {
      roughness = 0.29;
      clearcoat = 0.55;
      clearcoatRoughness = 0.22;
      sheen = 0.08;
      normalScale = 0.035;
      envMapIntensity = 0.86;
    } else if (kind === 'vein' || kind === 'pulmonary-vein') {
      roughness = 0.36;
      clearcoat = 0.46;
      clearcoatRoughness = 0.26;
      sheen = 0.1;
      sheenColor = new THREE.Color(0xd6e1ff);
      normalScale = 0.035;
      envMapIntensity = 0.76;
    } else if (kind === 'coronary-artery') {
      roughness = 0.24;
      clearcoat = 0.62;
      clearcoatRoughness = 0.2;
      normalScale = 0.03;
      envMapIntensity = 0.92;
    } else if (kind === 'cardiac-vein') {
      roughness = 0.3;
      clearcoat = 0.55;
      clearcoatRoughness = 0.22;
      normalScale = 0.03;
      envMapIntensity = 0.86;
    } else if (kind === 'conduction') {
      roughness = 0.28;
      metalness = 0.08;
      clearcoat = 0.48;
      clearcoatRoughness = 0.22;
      normalScale = 0.025;
      side = THREE.DoubleSide;
      emissive = new THREE.Color(0x8a5917);
      emissiveIntensity = 0.65;
      envMapIntensity = 0.8;
    }

    if (isInner) {
      // 剖切后看到的是心肌与心内膜的深色内壁。
      color = new THREE.Color(0x521d1a);
    }

    const material = new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness,
      clearcoat,
      clearcoatRoughness,
      sheen,
      sheenColor,
      sheenRoughness: 0.72,
      normalMap: textures.normalMap,
      normalScale: new THREE.Vector2(normalScale, normalScale),
      roughnessMap: textures.roughnessMap,
      vertexColors: true,
      side,
      emissive,
      emissiveIntensity,
      envMapIntensity,
    });
    material.userData.partId = partId;
    material.userData.variant = variant;
    material.userData.kind = kind;
    material.userData.baseColor = color.clone();
    material.userData.baseEmissive = emissive.clone();
    material.userData.baseEmissiveIntensity = emissiveIntensity;
    material.userData.baseEnv = envMapIntensity;
    material.userData.baseClearcoat = clearcoat;
    material.userData.baseSheen = sheen;
    material.userData.isVessel = /artery|vein/.test(kind);
    material.userData.flowColor = new THREE.Color(style.flowColor || 0xffa68d);
    material.userData.seed = controllers.size * 1.73;

    const ctrl = {
      material,
      partId,
      variant,
      dim: 0,
      dimTarget: 0,
      highlight: 0,
      highlightTarget: 0,
    };
    controllers.set(key, ctrl);
    allMaterials.push(material);
    return material;
  };

  function getMaterial(partId, options = {}) {
    const variant = options.variant || 'exterior';
    return materialFor(partId, variant);
  }

  function setSelection(partId) {
    selectedId = partId || null;
    for (const ctrl of controllers.values()) {
      const selected = selectedId && ctrl.partId === selectedId;
      ctrl.highlightTarget = selected ? 1 : 0;
      ctrl.dimTarget = selectedId && !selected ? 1 : 0;
    }
  }

  function update(dt, elapsed, state = {}) {
    const ease = 1 - Math.exp(-dt * 10);
    const playing = !!state.playing;
    const beat = state.beat || 0;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.1);
    const flow = playing ? 0.25 + 0.22 * Math.sin(elapsed * 3.6) : 0;

    for (const ctrl of controllers.values()) {
      const m = ctrl.material;
      ctrl.dim += (ctrl.dimTarget - ctrl.dim) * ease;
      ctrl.highlight += (ctrl.highlightTarget - ctrl.highlight) * ease;
      const base = m.userData.baseColor;
      const dimFactor = 1 - ctrl.dim * 0.76;
      m.color.copy(base).multiplyScalar(dimFactor + ctrl.highlight * 0.07);
      m.envMapIntensity = m.userData.baseEnv * (1 - ctrl.dim * 0.58);
      m.clearcoat = m.userData.baseClearcoat * (1 - ctrl.dim * 0.82) * (1 + ctrl.highlight * 0.18);
      m.sheen = m.userData.baseSheen * (1 - ctrl.dim * 0.8);

      let emissiveIntensity = m.userData.baseEmissiveIntensity;
      const emissiveColor = m.userData.baseEmissive.clone();
      if (m.userData.isVessel && playing) {
        const flowColor = m.userData.flowColor;
        emissiveColor.lerp(flowColor, 0.45 + flow * 0.4);
        emissiveIntensity += 0.08 + flow * 0.16 + beat * 0.04;
      }
      if (ctrl.highlight > 0.001) {
        emissiveColor.lerp(new THREE.Color(0xffa985), ctrl.highlight * 0.72);
        emissiveIntensity += ctrl.highlight * (0.06 + pulse * 0.035);
      }
      m.emissive.copy(emissiveColor);
      m.emissiveIntensity = emissiveIntensity;
    }
  }

  function dispose() {
    for (const material of allMaterials) material.dispose();
    textures.normalMap.dispose();
    textures.roughnessMap.dispose();
  }

  return {
    getMaterial,
    setSelection,
    update,
    dispose,
    materials: allMaterials,
    textures,
    get selectedId() {
      return selectedId;
    },
  };
}
