import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PARTS, PARTS_BY_ID, CHAMBERS } from './content.js';
import { createHeartMaterials, paintGeometry } from './materials.js';
import { BloodFlow } from './flow.js';

const MODEL_URL = `${import.meta.env.BASE_URL}models/heart.glb`;
const TWO_PI = Math.PI * 2;

const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const VALVE_AXES = {
  'tricuspid-valve': new THREE.Vector3(0.62, -0.52, 0.58),
  'mitral-valve': new THREE.Vector3(0.46, -0.56, 0.33),
  'pulmonary-valve': new THREE.Vector3(0.14, 0.95, 0.27),
  'aortic-valve': new THREE.Vector3(-0.58, 0.81, -0.10),
};

const VALVE_OPEN_ANGLE = {
  'tricuspid-valve': 0.7,
  'mitral-valve': 0.76,
  'pulmonary-valve': 1.15,
  'aortic-valve': 1.15,
};

const CHAMBER_MARKER_OFFSET = {
  'right-atrium': new THREE.Vector3(-0.002, 0.011, 0.011),
  'right-ventricle': new THREE.Vector3(-0.002, -0.007, 0.02),
  'left-atrium': new THREE.Vector3(0.0, 0.008, -0.005),
  'left-ventricle': new THREE.Vector3(0.006, -0.008, 0.012),
};

const PHASES = [
  { id: 'atrial', label: '心房收缩', en: 'ATRIAL SYSTOLE', start: 0.0, end: 0.1 },
  { id: 'iso-contract', label: '等容收缩', en: 'ISOVOLUMETRIC CONTRACTION', start: 0.1, end: 0.18 },
  { id: 'ejection', label: '心室射血', en: 'VENTRICULAR EJECTION', start: 0.18, end: 0.38 },
  { id: 'iso-relax', label: '等容舒张', en: 'ISOVOLUMETRIC RELAXATION', start: 0.38, end: 0.5 },
  { id: 'filling', label: '心室充盈', en: 'VENTRICULAR FILLING', start: 0.5, end: 1.0 },
];

function getPhaseInfo(phase) {
  for (const p of PHASES) {
    if (phase >= p.start && phase < p.end) return p;
  }
  return PHASES[PHASES.length - 1];
}

function unionFindComponents(geometry) {
  const position = geometry.attributes.position;
  const index = geometry.index;
  const count = position.count;
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (x) => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    while (parent[x] !== x) {
      const next = parent[x];
      parent[x] = root;
      x = next;
    }
    return root;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      union(a, b);
      union(b, c);
    }
  } else {
    for (let i = 0; i < count; i += 3) {
      union(i, i + 1);
      union(i + 1, i + 2);
    }
  }
  const components = new Map();
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const root = find(tri[0]);
      if (!components.has(root)) components.set(root, []);
      components.get(root).push(...tri);
    }
  } else {
    for (let i = 0; i < count; i += 3) {
      components.set(find(i), [i, i + 1, i + 2]);
    }
  }
  return [...components.values()];
}

function extractSubGeometry(geometry, indices) {
  const sourcePos = geometry.attributes.position;
  const sourceNormal = geometry.attributes.normal;
  const used = new Map();
  const newIndices = [];
  for (const index of indices) {
    if (!used.has(index)) used.set(index, used.size);
    newIndices.push(used.get(index));
  }
  const positions = new Float32Array(used.size * 3);
  const normals = sourceNormal ? new Float32Array(used.size * 3) : null;
  for (const [sourceIndex, targetIndex] of used) {
    positions[targetIndex * 3] = sourcePos.getX(sourceIndex);
    positions[targetIndex * 3 + 1] = sourcePos.getY(sourceIndex);
    positions[targetIndex * 3 + 2] = sourcePos.getZ(sourceIndex);
    if (normals) {
      normals[targetIndex * 3] = sourceNormal.getX(sourceIndex);
      normals[targetIndex * 3 + 1] = sourceNormal.getY(sourceIndex);
      normals[targetIndex * 3 + 2] = sourceNormal.getZ(sourceIndex);
    }
  }
  const sub = new THREE.BufferGeometry();
  sub.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (normals) sub.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  sub.setIndex(newIndices);
  sub.computeBoundingSphere();
  return sub;
}

export class HeartExperience {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks || {};
    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.localClippingEnabled = true;
    this.renderer.setClearColor(0x000000, 0);

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.008, 3);
    this.camera.position.set(0.18, 0.02, 0.48);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.62;
    this.controls.zoomSpeed = 0.75;
    this.controls.enableZoom = true;
    this.controls.minDistance = 0.16;
    this.controls.maxDistance = 0.95;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI - 0.35;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.34;
    this.controls.target.set(0, 0.002, 0);
    this.controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    this.controls.touches.ONE = THREE.TOUCH.ROTATE;

    this.elapsed = 0;
    this.delta = 0;
    this.cycleLength = 1.0;
    this.playStartAt = 0;
    this.beatAmount = 0;
    this.state = {
      ready: false,
      selected: null,
      cutaway: false,
      playing: false,
      autoRotate: false,
    };
    this.autoRotateEnabled = false;
    this.autoRotateResumeAt = 0;
    this.isUserInteracting = false;
    this.cutProgress = 0;
    this.cutTarget = 0;
    this.ghostOpacity = 0;
    this.cutawayCameraTween = null;
    this.initialDistance = 0.48;
    this.lookTarget = new THREE.Vector3(0, 0.002, 0);
    this.intro = 1;
    this.introStart = 0;
    this.materials = createHeartMaterials(this.renderer);
    this.parts = {};
    this.partGroups = new Map();
    this.partMaterials = new Map();
    this.partMeshes = new Map();
    this.pickables = [];
    this.papillaryMeshes = [];
    this.valveRoots = new Map();
    this.chamberData = {};
    this.markerObjects = {};
    this.valveInfo = {};
    this.clipPlane = new THREE.Plane(new THREE.Vector3(-0.34, 0.03, -0.94).normalize(), 0.5);
    this.cropPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.064);
    this.cutAnim = null;
    this.ghostPlane = new THREE.Plane(
      this.clipPlane.normal.clone().negate(),
      -this.clipPlane.constant
    );
    this.ghostMaterials = [];
    this.flow = null;
    this.loaderProgress = 0;
    this.isSuspended = false;
    this.lastFrameTime = 0;
    this.frameCount = 0;
    this.resizeObserver = null;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.controls.addEventListener('start', () => {
      this.isUserInteracting = true;
      this.controls.autoRotate = false;
      this.autoRotateResumeAt = this.elapsed + 7;
      this.cutawayCameraTween = null;
    });
    this.controls.addEventListener('end', () => {
      this.isUserInteracting = false;
      this.autoRotateResumeAt = this.elapsed + 5;
    });

    this.onResize = this.onResize.bind(this);
    this.tick = this.tick.bind(this);
    window.addEventListener('resize', this.onResize, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this.onResize, { passive: true });
    }
  }

  async init() {
    this.setupLights();
    this.setupEnvironment();
    this.onResize();
    this.flow = new BloodFlow(this.scene);
    this.flow.setViewport(this.renderer.domElement.height, THREE.MathUtils.degToRad(this.camera.fov));
    this.loader = new GLTFLoader();
    try {
      const gltf = await new Promise((resolve, reject) => {
        this.loader.load(
          MODEL_URL,
          resolve,
          (event) => {
            if (event.total > 0) {
              this.loaderProgress = Math.min(1, event.loaded / event.total);
              this.callbacks.onProgress?.(this.loaderProgress);
            }
          },
          reject
        );
      });
      this.buildFromGLTF(gltf);
      this.state.ready = true;
      this.callbacks.onReady?.();
      this.renderer.setAnimationLoop(this.tick);
    } catch (error) {
      console.error('Heart model failed to load', error);
      this.callbacks.onError?.(error);
      throw error;
    }
  }

  setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(envScene, 0.035).texture;
    this.scene.environmentIntensity = 0.42;
    envScene.dispose?.();
    pmrem.dispose();
  }

  setupLights() {
    const key = new THREE.DirectionalLight(0xffe6d8, 2.45);
    key.position.set(0.42, 0.55, 0.72);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x9ab8ff, 0.72);
    fill.position.set(-0.75, -0.15, 0.55);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xff6b58, 1.7);
    rim.position.set(-0.38, 0.35, -0.72);
    this.scene.add(rim);

    const coolRim = new THREE.DirectionalLight(0x7c91e8, 1.0);
    coolRim.position.set(0.8, -0.3, -0.25);
    this.scene.add(coolRim);

    const top = new THREE.PointLight(0xffb79a, 0.5, 1.2, 2);
    top.position.set(0.0, 0.23, 0.05);
    this.scene.add(top);

    this.pulseLight = new THREE.PointLight(0xff8d74, 0.12, 0.45, 2);
    this.pulseLight.position.set(0.02, 0.03, 0.06);
    this.scene.add(this.pulseLight);

    this.scene.add(new THREE.HemisphereLight(0x8ba4e2, 0x1b090a, 0.5));
  }

  buildFromGLTF(gltf) {
    const source = gltf.scene;
    source.updateMatrixWorld(true);
    const meshMap = new Map();
    let paintSeed = 0;
    source.traverse((object) => {
      if (object.isMesh) {
        const original = object.material;
        original?.dispose?.();
        const isValve = /valve/.test(object.name);
        const isVessel = /aorta|pulmonary|vena|coronary|cardiac-vein|artery/.test(object.name);
        paintGeometry(object.geometry, isValve ? 'valve' : isVessel ? 'vessel' : 'heart', paintSeed++);
        meshMap.set(object.name, object);
      }
    });

    this.heartRoot = new THREE.Group();
    this.heartRoot.name = 'heart-root';
    this.scene.add(this.heartRoot);
    this.pulseRoot = new THREE.Group();
    this.pulseRoot.name = 'pulse-root';
    this.heartRoot.add(this.pulseRoot);

    this.ghostMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xe1a091,
      roughness: 0.62,
      clearcoat: 0.25,
      clearcoatRoughness: 0.5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      clippingPlanes: [this.ghostPlane, this.cropPlane],
      envMapIntensity: 0.4,
    });
    this.ghostMaterial.polygonOffset = true;
    this.ghostMaterial.polygonOffsetFactor = 1;
    this.ghostMaterial.polygonOffsetUnits = 1;

    this.overlays = [];
    this.rimMaterials = {
      outer: this.createRimMaterial(true),
      inner: this.createRimMaterial(false),
    };
    this.outlineMaterials = {
      outer: this.createOutlineMaterial(true),
      inner: this.createOutlineMaterial(false),
    };

    // Build a group for every part.
    for (const part of PARTS) {
      const group = new THREE.Group();
      group.name = `part-${part.id}`;
      this.partGroups.set(part.id, group);
      this.pulseRoot.add(group);
      this.partMeshes.set(part.id, []);
      this.partMaterials.set(part.id, []);
    }

    // Add the solid parts. Chambers get a pivot so they can contract naturally.
    for (const part of PARTS) {
      if (part.internal) continue;
      if (part.id === 'left-ventricle' || part.id === 'right-ventricle') continue;
      if (part.id === 'right-atrium' || part.id === 'left-atrium') continue;
      for (const nodeName of part.nodes) {
        const mesh = meshMap.get(nodeName);
        if (!mesh) continue;
        const material = this.materials.getMaterial(part.id);
        if (part.id !== 'conduction-system') {
          material.clippingPlanes = [this.clipPlane, this.cropPlane];
          material.needsUpdate = true;
        }
        mesh.material = material;
        mesh.userData.partId = part.id;
        mesh.removeFromParent();
        mesh.position.set(0, 0, 0);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.set(1, 1, 1);
        const partGroup = this.partGroups.get(part.id);
        partGroup.add(mesh);
        this.partMeshes.get(part.id).push(mesh);
        this.pickables.push(mesh);
        this.addGhost(mesh, partGroup);
        if (part.id !== 'conduction-system') {
          const innerMaterial = this.materials.getMaterial(part.id, { variant: 'inner' });
          innerMaterial.clippingPlanes = [this.clipPlane, this.cropPlane];
          innerMaterial.needsUpdate = true;
          const innerMesh = new THREE.Mesh(mesh.geometry, innerMaterial);
          innerMesh.raycast = () => {};
          innerMesh.userData.partId = part.id;
          innerMesh.userData.isInner = true;
          innerMesh.renderOrder = -1;
          partGroup.add(innerMesh);
        }
      }
    }

    // Chamber parts (including papillary muscles) are wrapped in a scaling pivot.
    for (const part of PARTS.filter((p) => CHAMBERS.includes(p.id))) {
      const meshes = [];
      for (const nodeName of part.nodes) {
        const mesh = meshMap.get(nodeName);
        if (mesh) meshes.push(mesh);
      }
      if (!meshes.length) continue;
      const box = new THREE.Box3();
      for (const mesh of meshes) {
        mesh.geometry.computeBoundingBox();
        box.union(mesh.geometry.boundingBox.clone());
      }
      const center = box.getCenter(new THREE.Vector3());
      const pivotY = center.y + (part.id.includes('ventricle') ? box.getSize(new THREE.Vector3()).y * 0.22 : 0);
      const pivotPoint = new THREE.Vector3(center.x, pivotY, center.z);
      const pivot = new THREE.Group();
      pivot.name = `pivot-${part.id}`;
      pivot.position.copy(pivotPoint);
      this.pulseRoot.add(pivot);
      const content = new THREE.Group();
      content.position.copy(pivotPoint).multiplyScalar(-1);
      pivot.add(content);
      const partGroup = this.partGroups.get(part.id);
      content.add(partGroup);
      for (const mesh of meshes) {
        const isPapillary = nodeNameIncludesPapillary(mesh.name);
        const material = this.materials.getMaterial(part.id, isPapillary ? { variant: 'muscle' } : undefined);
        if (!isPapillary) {
          material.clippingPlanes = [this.clipPlane, this.cropPlane];
          material.needsUpdate = true;
        }
        mesh.material = material;
        mesh.userData.partId = part.id;
        mesh.removeFromParent();
        mesh.position.set(0, 0, 0);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.set(1, 1, 1);
        partGroup.add(mesh);
        this.partMeshes.get(part.id).push(mesh);
        this.pickables.push(mesh);
        if (isPapillary) {
          mesh.userData.isPapillary = true;
          this.papillaryMeshes.push(mesh);
          mesh.visible = false;
        } else {
          this.addGhost(mesh, partGroup);
          const innerMaterial = this.materials.getMaterial(part.id, { variant: 'inner' });
          innerMaterial.clippingPlanes = [this.clipPlane, this.cropPlane];
          innerMaterial.needsUpdate = true;
          const innerMesh = new THREE.Mesh(mesh.geometry, innerMaterial);
          innerMesh.raycast = () => {};
          innerMesh.userData.partId = part.id;
          innerMesh.userData.isInner = true;
          innerMesh.renderOrder = -1;
          partGroup.add(innerMesh);
        }
      }
      this.chamberData[part.id] = { pivot, content, pivotPoint, center, meshes };
      const anchor = new THREE.Object3D();
      const offset = CHAMBER_MARKER_OFFSET[part.id] || new THREE.Vector3();
      anchor.position.copy(center).add(offset);
      partGroup.add(anchor);
      this.markerObjects[part.id] = anchor;
    }

    // Conduction system is always built, but shown only in section / selection.
    const conductionPart = PARTS_BY_ID['conduction-system'];
    const conductionGroup = this.partGroups.get('conduction-system');
    const conductionMaterial = this.materials.getMaterial('conduction-system');
    for (const nodeName of conductionPart.nodes) {
      const mesh = meshMap.get(nodeName);
      if (!mesh) continue;
      mesh.material = conductionMaterial;
      mesh.userData.partId = 'conduction-system';
      mesh.removeFromParent();
      mesh.position.set(0, 0, 0);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      conductionGroup.add(mesh);
      this.partMeshes.get('conduction-system').push(mesh);
      this.pickables.push(mesh);
    }
    this.pulseRoot.add(conductionGroup);
    this.partGroups.get('conduction-system').visible = false;

    // Build the four valves from their real leaflet components.
    this.buildValves(meshMap);
    this.buildEpicardialFat(meshMap);

    // Build the clickable / highlight indexing for all materials.
    for (const [partId, group] of this.partGroups) {
      const materials = new Set();
      group.traverse((object) => {
        if (object.isMesh && object.material) materials.add(object.material);
      });
      this.partMaterials.set(partId, [...materials]);
    }

    // Ensure valve parts are hidden in the intact model.
    this.updateInternalVisibility();

    // Flow is drawn independently of the model transforms.
    this.fitCameraToModel(true);
    this.onResize();
    this.controls.update();
    this.startIntro();
  }

  createRimMaterial(withClipping) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffd2b8) },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        #include <clipping_planes_pars_vertex>
        varying vec3 vRimNormal;
        varying vec3 vRimView;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          #include <clipping_planes_vertex>
          vRimNormal = normalize(normalMatrix * normal);
          vRimView = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        #include <clipping_planes_pars_fragment>
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vRimNormal;
        varying vec3 vRimView;
        void main() {
          #include <clipping_planes_fragment>
          float facing = clamp(abs(dot(normalize(vRimNormal), normalize(vRimView))), 0.0, 1.0);
          float rim = pow(1.0 - facing, 2.25);
          float glow = rim * 0.92 + 0.035;
          if (glow * uOpacity < 0.001) discard;
          gl_FragColor = vec4(uColor * (0.85 + glow), glow * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      clippingPlanes: withClipping ? [this.clipPlane, this.cropPlane] : null,
      clipping: true,
    });
  }

  createOutlineMaterial(withClipping) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffa383) },
        uOpacity: { value: 0.68 },
        uWidth: { value: 0.00115 },
      },
      vertexShader: `
        #include <clipping_planes_pars_vertex>
        uniform float uWidth;
        void main() {
          vec3 expanded = position + normal * uWidth;
          vec4 mvPosition = modelViewMatrix * vec4(expanded, 1.0);
          #include <clipping_planes_vertex>
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        #include <clipping_planes_pars_fragment>
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          #include <clipping_planes_fragment>
          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      clippingPlanes: withClipping ? [this.clipPlane, this.cropPlane] : null,
      clipping: true,
    });
  }

  buildSelectionOverlay(partId) {
    this.clearSelectionOverlay();
    if (!partId) return;
    const part = PARTS_BY_ID[partId];
    if (!part) return;
    const meshes = this.partMeshes.get(partId) || [];
    const rim = part.internal ? this.rimMaterials.inner : this.rimMaterials.outer;
    const outlineMaterial = part.internal ? this.outlineMaterials.inner : this.outlineMaterials.outer;
    rim.uniforms.uOpacity.value = 0.8;
    if (part.id.endsWith('-valve') && this.valveInfo[part.id]) {
      const info = this.valveInfo[part.id];
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: 0xffc68c,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(info.radius * 0.6, 0.00026, 6, 64),
        ringMaterial
      );
      ring.position.copy(info.center);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), info.axis);
      ring.raycast = () => {};
      ring.renderOrder = 16;
      this.pulseRoot.add(ring);
      this.selectionRing = ring;
      this.overlays.push(ring);
    }
    for (const source of meshes) {
      if (source.userData.isInner) continue;
      const overlay = new THREE.Mesh(source.geometry, rim);
      overlay.raycast = () => {};
      overlay.renderOrder = 9;
      overlay.frustumCulled = false;
      overlay.userData.isOverlay = true;
      source.add(overlay);
      this.overlays.push(overlay);

      const outline = new THREE.Mesh(source.geometry, outlineMaterial);
      outline.raycast = () => {};
      outline.renderOrder = 8;
      outline.frustumCulled = false;
      outline.userData.isOverlay = true;
      source.add(outline);
      this.overlays.push(outline);
    }
  }

  clearSelectionOverlay() {
    for (const overlay of this.overlays) overlay.removeFromParent();
    this.overlays.length = 0;
    this.selectionRing = null;
  }

  buildEpicardialFat(meshMap) {
    const chamberMeshes = [];
    for (const id of CHAMBERS) {
      for (const mesh of this.partMeshes.get(id) || []) {
        if (!mesh.userData.isPapillary) chamberMeshes.push(mesh);
      }
    }
    if (!chamberMeshes.length) return;
    this.heartRoot.updateMatrixWorld(true);

    const material = new THREE.MeshPhysicalMaterial({
      color: 0xb9996b,
      roughness: 0.84,
      metalness: 0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.8,
      sheen: 0.18,
      sheenColor: new THREE.Color(0xffe8a8),
      sheenRoughness: 0.84,
      normalMap: this.materials.textures.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: this.materials.textures.roughnessMap,
      vertexColors: true,
      envMapIntensity: 0.46,
      side: THREE.FrontSide,
      clippingPlanes: [this.clipPlane, this.cropPlane],
    });
    material.userData.isFat = true;
    this.fatMaterial = material;
    this.fatBaseColor = material.color.clone();
    this.fatDim = 0;
    this.fatDimTarget = 0;

    const variants = [];
    for (let i = 0; i < 3; i++) {
      const geometry = new THREE.SphereGeometry(1, 18, 12);
      const position = geometry.attributes.position;
      const v = new THREE.Vector3();
      for (let j = 0; j < position.count; j++) {
        v.fromBufferAttribute(position, j);
        const lump = 1
          + Math.sin(v.x * 4.3 + v.y * 3.1 + v.z * 5.7 + i * 2.4) * 0.11
          + Math.sin(v.x * 8.7 - v.y * 7.1 + v.z * 6.3 + i) * 0.05;
        v.multiplyScalar(lump);
        position.setXYZ(j, v.x, v.y, v.z);
      }
      geometry.computeVertexNormals();
      paintGeometry(geometry, 'fat', i * 13 + 5);
      variants.push(geometry);
    }

    this.fatMeshes = [];
    const raycaster = new THREE.Raycaster();
    const up = new THREE.Vector3(0, 1, 0);
    const count = 18;
    for (let i = 0; i < count; i++) {
      if (i % 3 === 0 || i === 5 || i === 11 || i === 16) continue;
      const angle = (i / count) * Math.PI * 2 + 0.14;
      const baseY = -0.0005 + Math.sin(angle * 2.0 + 0.8) * 0.0038 + Math.cos(angle * 3.0) * 0.002;
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const origin = new THREE.Vector3(0, baseY, 0).addScaledVector(dir, 0.18);
      raycaster.set(origin, dir.clone().negate());
      const hits = raycaster.intersectObjects(chamberMeshes, false);
      if (!hits.length) continue;
      const hit = hits[0];
      if (!hit.face) continue;
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
      const partId = hit.object.userData.partId;
      const parent = this.partGroups.get(partId);
      if (!parent) continue;

      const size = 0.0052 + Math.abs(Math.sin(angle * 4.1 + 0.7)) * 0.0045;
      const thick = 0.0019 + Math.abs(Math.cos(angle * 5.3)) * 0.0015;
      const spin = new THREE.Quaternion().setFromAxisAngle(normal, angle * 2.7 + i);
      const align = new THREE.Quaternion().setFromUnitVectors(up, normal);
      const lump = new THREE.Mesh(variants[i % variants.length], material);
      lump.quaternion.copy(spin).multiply(align);
      lump.scale.set(size, thick, size * (0.72 + (i % 3) * 0.14));
      lump.position.copy(hit.point).addScaledVector(normal, -thick * 0.44);
      lump.raycast = () => {};
      lump.renderOrder = 1;
      parent.add(lump);
      this.fatMeshes.push(lump);

      if (i % 5 === 2) {
        const extra = new THREE.Mesh(variants[(i + 1) % variants.length], material);
        const extraSize = size * 0.62;
        extra.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(normal, angle * 1.6)).multiply(align);
        extra.scale.set(extraSize, thick * 0.8, extraSize * 1.18);
        extra.position.copy(hit.point).addScaledVector(normal, -thick * 0.36)
          .addScaledVector(new THREE.Vector3(Math.cos(angle + 1.2), 0.12, Math.sin(angle + 1.2)), size * 0.62);
        extra.raycast = () => {};
        parent.add(extra);
        this.fatMeshes.push(extra);
      }
    }
    this.fatMeshes.forEach((mesh) => {
      mesh.userData.isFat = true;
    });
  }

  addGhost(mesh, parent) {
    if (!mesh.geometry) return;
    const ghost = new THREE.Mesh(mesh.geometry, this.ghostMaterial);
    ghost.position.copy(mesh.position);
    ghost.quaternion.copy(mesh.quaternion);
    ghost.scale.copy(mesh.scale);
    ghost.visible = false;
    ghost.renderOrder = 4;
    ghost.raycast = () => {};
    parent.add(ghost);
    this.ghostMaterials.push(ghost);
  }

  buildValves(meshMap) {
    for (const part of PARTS.filter((p) => p.internal && p.id.endsWith('-valve'))) {
      const source = meshMap.get(part.nodes[0]);
      if (!source) continue;
      const group = this.partGroups.get(part.id);
      const valveRoot = new THREE.Group();
      valveRoot.name = `valves-${part.id}`;
      group.add(valveRoot);
      const material = this.materials.getMaterial(part.id);
      const components = unionFindComponents(source.geometry).filter((indices) => {
        const unique = new Set(indices);
        return unique.size > 24;
      });
      const sourcePos = source.geometry.attributes.position;
      const allVerts = [];
      for (const indices of components) {
        const set = new Set(indices);
        for (const index of set) {
          allVerts.push(new THREE.Vector3().fromBufferAttribute(sourcePos, index));
        }
      }
      if (!allVerts.length) continue;
      const center = new THREE.Vector3();
      for (const v of allVerts) center.add(v);
      center.multiplyScalar(1 / allVerts.length);
      const axis = (VALVE_AXES[part.id] || new THREE.Vector3(0, 1, 0)).clone().normalize();
      const openAngle = VALVE_OPEN_ANGLE[part.id] || 0.7;
      const leafletData = [];
      let valveRadius = 0;
      for (const indices of components) {
        const unique = [...new Set(indices)];
        const points = unique.map((i) => new THREE.Vector3().fromBufferAttribute(sourcePos, i));
        const centroid = new THREE.Vector3();
        for (const p of points) centroid.add(p);
        centroid.multiplyScalar(1 / points.length);
        const relCentroid = centroid.clone().sub(center);
        const radialCentroid = relCentroid.clone().sub(axis.clone().multiplyScalar(relCentroid.dot(axis)));
        if (radialCentroid.lengthSq() < 1e-9) radialCentroid.copy(new THREE.Vector3(1, 0, 0));
        const radialDir = radialCentroid.clone().normalize();
        const tangent = new THREE.Vector3().crossVectors(axis, radialDir).normalize();
        if (tangent.lengthSq() < 1e-5) tangent.set(1, 0, 0);
        let maxRadius = 0;
        const radii = points.map((p) => {
          const rel = p.clone().sub(center);
          const axial = rel.dot(axis);
          const radial = rel.clone().sub(axis.clone().multiplyScalar(axial));
          const r = radial.length();
          if (r > maxRadius) maxRadius = r;
          return r;
        });
        valveRadius = Math.max(valveRadius, maxRadius);
        const rim = points.filter((p, i) => radii[i] > maxRadius * 0.88);
        const hinge = new THREE.Vector3();
        for (const p of rim) hinge.add(p);
        hinge.multiplyScalar(1 / Math.max(1, rim.length));

        // Choose the rotation direction that swings the leaflet outward.
        const qPlus = new THREE.Quaternion().setFromAxisAngle(tangent, 0.08);
        const qMinus = new THREE.Quaternion().setFromAxisAngle(tangent, -0.08);
        const test = centroid.clone().sub(hinge);
        const plusPos = hinge.clone().add(test.clone().applyQuaternion(qPlus));
        const minusPos = hinge.clone().add(test.clone().applyQuaternion(qMinus));
        const radialOf = (p) => {
          const rel = p.clone().sub(center);
          return rel.sub(axis.clone().multiplyScalar(rel.dot(axis))).length();
        };
        const sign = radialOf(plusPos) >= radialOf(minusPos) ? 1 : -1;

        const subGeometry = extractSubGeometry(source.geometry, indices);
        paintGeometry(subGeometry, 'valve', leafletData.length + 41);
        const leafletMesh = new THREE.Mesh(subGeometry, material);
        leafletMesh.userData.partId = part.id;
        leafletMesh.position.copy(hinge).negate();
        leafletMesh.frustumCulled = false;
        const pivot = new THREE.Group();
        pivot.position.copy(hinge);
        pivot.add(leafletMesh);
        valveRoot.add(pivot);
        this.partMeshes.get(part.id).push(leafletMesh);
        this.pickables.push(leafletMesh);
        leafletData.push({ pivot, axis: tangent, sign, angle: openAngle, centroid });
      }
      group.visible = false;
      this.valveRoots.set(part.id, { group, leafletData, center, axis });
      this.valveInfo[part.id] = { center, axis, radius: valveRadius, leaflets: leafletData.length };
    }
  }

  startIntro() {
    this.intro = this.reducedMotion ? 1 : 0;
    this.introStart = performance.now();
    this.heartRoot.scale.setScalar(this.reducedMotion ? 1 : 0.94);
    if (!this.reducedMotion) {
      const fit = this.getFitDistance();
      const spherical = this.getInitialSpherical();
      this.camera.position
        .setFromSphericalCoords(fit * 1.12, spherical.phi, spherical.theta)
        .add(this.controls.target);
      this.startCameraTween(
        fit,
        spherical.phi,
        spherical.theta,
        this.controls.target.clone(),
        1.3
      );
    }
  }

  getInitialSpherical() {
    return { phi: 1.48, theta: 0.36 };
  }

  getFitDistance() {
    const aspect = Math.max(0.4, this.camera.aspect);
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const tanV = Math.tan(vFov / 2);
    const tanH = tanV * aspect;
    const width = 0.152;
    const height = 0.172;
    const targetWidth = width * 1.06;
    const targetHeight = height * 1.12;
    const distW = targetWidth * 0.5 / Math.max(0.06, tanH);
    const distH = targetHeight * 0.5 / tanV;
    return Math.max(distW, distH);
  }

  fitCameraToModel(initial = false) {
    const distance = this.getFitDistance();
    this.initialDistance = distance;
    const spherical = this.getInitialSpherical();
    const target = new THREE.Vector3(0, 0.002, 0);
    if (initial) {
      this.controls.target.copy(target);
      this.camera.position.setFromSphericalCoords(distance, spherical.phi, spherical.theta).add(target);
      this.camera.lookAt(target);
      this.controls.update();
      this.lookTarget.copy(target);
    }
  }

  startCameraTween(radius, phi, theta, target, duration = 0.9) {
    const current = new THREE.Spherical().setFromVector3(
      this.camera.position.clone().sub(this.controls.target)
    );
    this.cutawayCameraTween = {
      start: performance.now(),
      duration: duration * 1000,
      from: { radius: current.radius, phi: current.phi, theta: current.theta, target: this.controls.target.clone() },
      to: { radius, phi, theta, target: target.clone() },
    };
  }

  setCutaway(enabled, options = {}) {
    if (!this.state.ready) return;
    if (enabled) {
      const selectedPart = this.state.selected ? PARTS_BY_ID[this.state.selected] : null;
      if (selectedPart && (selectedPart.category === 'vessel' || selectedPart.category === 'coronary')) {
        this.selectPart(null, { autoCut: false });
      }
    }
    this.state.cutaway = !!enabled;
    this.cutTarget = enabled ? 1 : 0;
    this.cutAnim = {
      from: this.cutProgress,
      to: this.cutTarget,
      start: performance.now(),
      duration: enabled ? 850 : 700,
    };
    this.autoRotateResumeAt = this.elapsed + 8;
    if (enabled && options.moveCamera !== false) {
      const target = new THREE.Vector3(-0.001, 0.003, 0.0);
      this.startCameraTween(
        Math.max(this.getFitDistance() * 0.88, 0.3),
        1.49,
        0.34,
        target,
        0.9
      );
    }
    this.updateInternalVisibility();
    this.callbacks.onCutawayChange?.(this.state.cutaway);
  }

  setPlaying(enabled) {
    const wasPlaying = this.state.playing;
    this.state.playing = !!enabled;
    if (this.state.playing && !wasPlaying) {
      this.playStartAt = performance.now();
    } else if (!this.state.playing) {
      this.autoRotateResumeAt = this.elapsed + 5;
    }
    this.flow?.setVisible(this.state.playing);
    this.callbacks.onPlayChange?.(this.state.playing);
  }

  togglePlaying() {
    this.setPlaying(!this.state.playing);
  }

  setAutoRotate(enabled) {
    this.autoRotateEnabled = !!enabled;
    this.controls.autoRotate = this.autoRotateEnabled;
    this.autoRotateResumeAt = this.elapsed + 9999;
    this.callbacks.onAutoRotateChange?.(this.autoRotateEnabled);
  }

  updateInternalVisibility() {
    const section = this.state.cutaway;
    for (const [partId, root] of this.valveRoots) {
      root.group.visible = section;
      this.partGroups.get(partId).visible = section;
    }
    for (const mesh of this.papillaryMeshes) mesh.visible = section;
    const conduction = this.partGroups.get('conduction-system');
    if (conduction) {
      conduction.visible = section || this.state.selected === 'conduction-system';
    }
    for (const ghost of this.ghostMaterials) ghost.visible = section;
    for (const id of ['aorta', 'pulmonary-trunk', 'vena-cavae', 'pulmonary-veins', 'coronary-arteries', 'cardiac-veins']) {
      const group = this.partGroups.get(id);
      if (group) group.visible = !section;
    }
    if (this.selectionRing) this.selectionRing.visible = section;
  }

  selectPart(partId, options = {}) {
    if (partId && !PARTS_BY_ID[partId]) return;
    const part = partId ? PARTS_BY_ID[partId] : null;
    if (part && (part.category === 'vessel' || part.category === 'coronary') && this.state.cutaway && options.keepCutaway !== true) {
      this.setCutaway(false);
    }
    this.state.selected = partId;
    if (part?.internal && !this.state.cutaway && options.autoCut !== false) {
      this.setCutaway(true);
    }
    if (partId === 'conduction-system') {
      this.partGroups.get('conduction-system').visible = true;
    }
    this.materials.setSelection(partId);
    this.buildSelectionOverlay(partId);
    this.ghostMaterial.opacity = this.state.cutaway ? Math.max(this.ghostMaterial.opacity, 0) : 0;
    this.callbacks.onSelect?.(part || null);
  }

  clearSelection() {
    this.selectPart(null, { autoCut: false });
    const conduction = this.partGroups.get('conduction-system');
    if (conduction) conduction.visible = this.state.cutaway;
  }

  resetView() {
    this.startCameraTween(
      this.getFitDistance(),
      this.getInitialSpherical().phi,
      this.getInitialSpherical().theta,
      new THREE.Vector3(0, 0.002, 0),
      0.9
    );
  }

  pick(ndcX, ndcY) {
    if (!this.state.ready) return null;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = raycaster.intersectObjects(this.pickables, false);
    for (const hit of hits) {
      if (this.state.cutaway && this.clipPlane.distanceToPoint(hit.point) < -0.0002) continue;
      const mesh = hit.object;
      let parent = mesh;
      let visible = true;
      while (parent) {
        if (!parent.visible) {
          visible = false;
          break;
        }
        parent = parent.parent;
      }
      if (!visible) continue;
      const partId = mesh.userData.partId;
      if (partId) return partId;
    }
    return null;
  }

  setSuspended(suspended) {
    if (!this.state.ready) return;
    const shouldSuspend = !!suspended;
    if (shouldSuspend === this.isSuspended) return;
    this.isSuspended = shouldSuspend;
    if (shouldSuspend) {
      this.renderer.setAnimationLoop(null);
    } else {
      this.lastFrameTime = 0;
      this.renderer.setAnimationLoop(this.tick);
    }
  }

  getScreenPoint(worldPos) {
    const vector = worldPos.clone().project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (vector.x * 0.5 + 0.5) * rect.width + rect.left,
      y: (-vector.y * 0.5 + 0.5) * rect.height + rect.top,
      visible: vector.z > -1 && vector.z < 1,
    };
  }

  markerPositions() {
    if (!this.state.cutaway) return [];
    const result = [];
    for (const id of CHAMBERS) {
      const anchor = this.markerObjects[id];
      if (!anchor) continue;
      const world = anchor.getWorldPosition(new THREE.Vector3());
      const point = this.getScreenPoint(world);
      result.push({ partId: id, ...point });
    }
    return result;
  }

  updateValves(phase) {
    const avOpen = clamp01(
      Math.max(1 - smoothstep(0.095, 0.135, phase), smoothstep(0.54, 0.60, phase))
    );
    const slOpen = clamp01(smoothstep(0.18, 0.22, phase) * (1 - smoothstep(0.35, 0.40, phase)));
    this.valveOpen = { av: avOpen, sl: slOpen };
    for (const [partId, root] of this.valveRoots) {
      let openness;
      if (partId === 'tricuspid-valve' || partId === 'mitral-valve') openness = avOpen;
      else openness = slOpen;
      const ease = 1 - Math.exp(-Math.max(0.008, this.delta) * 22);
      for (const data of root.leafletData) {
        const angle = data.angle * openness * data.sign;
        const target = new THREE.Quaternion().setFromAxisAngle(data.axis, angle);
        data.pivot.quaternion.slerp(target, ease);
      }
    }
  }

  getPhaseInfo(phase) {
    return getPhaseInfo(phase);
  }

  tick() {
    if (!this.state.ready) return;
    const now = performance.now();
    const dt = Math.min(0.05, this.lastFrameTime ? (now - this.lastFrameTime) / 1000 : 0.016);
    this.lastFrameTime = now;
    this.delta = dt;
    this.elapsed += dt;

    if (this.cutawayCameraTween) {
      const tween = this.cutawayCameraTween;
      const raw = clamp01((performance.now() - tween.start) / tween.duration);
      const t = easeInOutCubic(raw);
      const radius = THREE.MathUtils.lerp(tween.from.radius, tween.to.radius, t);
      const phi = THREE.MathUtils.lerp(tween.from.phi, tween.to.phi, t);
      const theta = THREE.MathUtils.lerp(tween.from.theta, tween.to.theta, t);
      const target = tween.from.target.clone().lerp(tween.to.target, t);
      this.controls.target.copy(target);
      this.camera.position.setFromSphericalCoords(radius, phi, theta).add(target);
      this.camera.lookAt(target);
      if (raw >= 1) this.cutawayCameraTween = null;
    }

    if (this.autoRotateEnabled && !this.isUserInteracting && this.elapsed > this.autoRotateResumeAt) {
      this.controls.autoRotate = true;
    } else if (this.autoRotateEnabled && this.isUserInteracting) {
      this.controls.autoRotate = false;
    }

    this.controls.update(dt);
    this.animateHeart(dt);
    this.updateCutaway(dt);

    this.materials.update(dt, this.elapsed, { playing: this.state.playing, beat: this.beatAmount });
    if (this.overlays.length) {
      const pulse = 0.86 + Math.sin(this.elapsed * 4.2) * 0.12;
      this.rimMaterials.outer.uniforms.uOpacity.value = pulse;
      this.rimMaterials.inner.uniforms.uOpacity.value = pulse;
    }
    if (this.selectionRing) {
      this.selectionRing.material.opacity = 0.25 + (0.5 + 0.5 * Math.sin(this.elapsed * 3.4)) * 0.22;
    }
    this.flow?.update(dt);
    this.renderer.render(this.scene, this.camera);

    this.callbacks.onFrame?.({
      phase: this.currentPhase,
      beat: this.beatAmount,
      playing: this.state.playing,
      valveOpen: this.valveOpen,
      cutaway: this.state.cutaway,
      markers: this.markerPositions(),
    });
  }

  animateHeart() {
    if (!this.pulseRoot) return;
    let phase = 0;
    if (this.state.playing) {
      const now = performance.now();
      phase = ((now - this.playStartAt) / 1000 % this.cycleLength) / this.cycleLength;
    }
    this.currentPhase = phase;
    const info = getPhaseInfo(phase);

    const atrialPulse = this.state.playing
      ? smoothstep(0, 0.035, phase) * (1 - smoothstep(0.065, 0.13, phase))
      : 0;
    const ventricularPulse = this.state.playing
      ? smoothstep(0.1, 0.18, phase) * (1 - smoothstep(0.33, 0.48, phase))
      : 0;
    const beatTarget = this.state.playing ? ventricularPulse : 0;
    this.beatAmount += (beatTarget - this.beatAmount) * Math.min(1, this.delta * 10);

    this.pulseRoot.position.y = Math.sin(this.elapsed * 0.7) * 0.00055;
    const globalPulse = 1 - this.beatAmount * 0.012 - atrialPulse * 0.003;
    const globalEase = 1 - Math.exp(-Math.max(0.008, this.delta) * 24);
    this.pulseRoot.scale.x += (globalPulse - this.pulseRoot.scale.x) * globalEase;
    this.pulseRoot.scale.y += (globalPulse - this.pulseRoot.scale.y) * globalEase;
    this.pulseRoot.scale.z += (globalPulse - this.pulseRoot.scale.z) * globalEase;

    for (const id of CHAMBERS) {
      const data = this.chamberData[id];
      if (!data) continue;
      const isAtrium = id.includes('atrium');
      let sx;
      let sy;
      if (isAtrium) {
        const relax = 1 + ventricularPulse * 0.007;
        sx = (1 - atrialPulse * 0.055) * relax;
        sy = (1 - atrialPulse * 0.068) * relax;
      } else {
        const sideScale = id === 'left-ventricle' ? 1 : 0.82;
        sx = 1 - ventricularPulse * 0.068 * sideScale;
        sy = 1 - ventricularPulse * 0.052 * sideScale;
      }
      const ease = 1 - Math.exp(-Math.max(0.008, this.delta) * 26);
      data.pivot.scale.x += (sx - data.pivot.scale.x) * ease;
      data.pivot.scale.y += (sy - data.pivot.scale.y) * ease;
      data.pivot.scale.z += (sx - data.pivot.scale.z) * ease;
    }

    if (this.state.playing) {
      this.updateValves(phase);
    } else {
      this.updateValves(0.55);
    }

    const showFat = !this.state.selected && !this.state.cutaway;
    for (const fat of this.fatMeshes || []) fat.visible = showFat;

    if (this.pulseLight) {
      this.pulseLight.intensity = 0.06 + this.beatAmount * 0.55;
    }
    if (this.fatMaterial) {
      const target = this.state.selected && !this.state.cutaway ? 1 : 0;
      this.fatDim += (target - this.fatDim) * Math.min(1, this.delta * 8);
      this.fatMaterial.color.copy(this.fatBaseColor).multiplyScalar(1 - this.fatDim * 0.72);
    }

    if (this.intro < 1) {
      this.intro = clamp01((performance.now() - this.introStart) / 1200);
      const e = easeInOutCubic(this.intro);
      const s = THREE.MathUtils.lerp(0.92, 1, e);
      this.heartRoot.scale.setScalar(s);
      this.heartRoot.rotation.y = THREE.MathUtils.lerp(-0.08, 0, e);
      if (this.intro >= 1) {
        this.heartRoot.rotation.y = 0;
        this.heartRoot.scale.setScalar(1);
      }
    }

    this.currentPhase = phase;
    this.currentPhaseInfo = info;
    this.callbacks.onPhase?.(
      this.state.playing
        ? { ...info, phase, valves: this.valveOpen }
        : null
    );
  }

  updateCutaway(dt) {
    if (!this.ghostMaterial) return;
    if (this.cutAnim) {
      const raw = clamp01((performance.now() - this.cutAnim.start) / this.cutAnim.duration);
      const eased = easeInOutCubic(raw);
      this.cutProgress = THREE.MathUtils.lerp(this.cutAnim.from, this.cutAnim.to, eased);
      if (raw >= 1) {
        this.cutProgress = this.cutAnim.to;
        this.cutAnim = null;
      }
    }
    const maxConstant = 0.22;
    const minConstant = 0.003;
    const constant = THREE.MathUtils.lerp(maxConstant, minConstant, this.cutProgress);
    this.clipPlane.constant = constant;
    this.ghostPlane.constant = -constant;
    const targetOpacity = this.state.cutaway ? 0.06 : 0;
    this.ghostMaterial.opacity = targetOpacity * smoothstep(0.04, 0.9, this.cutProgress);
    this.ghostMaterial.visible = this.ghostMaterial.opacity > 0.001;
    if (this.state.cutaway) {
      for (const [, root] of this.valveRoots) root.group.visible = true;
      for (const mesh of this.papillaryMeshes) mesh.visible = true;
    }
    this.flow?.setSection(this.state.cutaway);
    this.flow?.setFocus(this.state.selected ? 0.42 : 1);
  }

  onResize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    if (!width || !height) return;
    const previousAspect = this.camera.aspect;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.flow) {
      this.flow.setViewport(this.renderer.domElement.height, THREE.MathUtils.degToRad(this.camera.fov));
    }
    if (!this.hasSized) {
      this.hasSized = true;
      if (this.state.ready) this.fitCameraToModel(true);
    } else if (
      this.state.ready &&
      Number.isFinite(previousAspect) &&
      ((previousAspect > 1) !== (this.camera.aspect > 1) ||
        this.camera.aspect / previousAspect > 1.35 ||
        this.camera.aspect / previousAspect < 0.74)
    ) {
      const target = this.controls.target.clone();
      const spherical = new THREE.Spherical().setFromVector3(
        this.camera.position.clone().sub(target)
      );
      this.camera.position
        .setFromSphericalCoords(this.getFitDistance(), spherical.phi, spherical.theta)
        .add(target);
      this.controls.update();
    }
  }

  captureFrame() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}

function nodeNameIncludesPapillary(name) {
  return name.includes('papillary');
}
