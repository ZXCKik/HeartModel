import * as THREE from 'three';

const PATHS = [
  {
    id: 'svc',
    color: '#5f83f7',
    points: [
      [-0.0345, 0.080, -0.007],
      [-0.0345, 0.060, -0.006],
      [-0.0340, 0.040, -0.002],
      [-0.0322, 0.025, 0.004],
      [-0.0285, 0.006, 0.010],
      [-0.0220, -0.009, 0.013],
      [-0.0135, -0.017, 0.019],
      [-0.0050, -0.013, 0.024],
      [-0.0025, 0.001, 0.028],
      [0.0010, 0.018, 0.026],
      [0.0055, 0.030, 0.022],
      [0.0030, 0.048, 0.010],
      [0.0010, 0.063, -0.003],
    ],
  },
  {
    id: 'ivc',
    color: '#4f74e6',
    points: [
      [-0.0345, -0.088, -0.006],
      [-0.0345, -0.065, -0.006],
      [-0.0340, -0.044, -0.003],
      [-0.0320, -0.026, 0.002],
      [-0.0290, -0.010, 0.009],
      [-0.0220, -0.006, 0.014],
      [-0.0135, -0.016, 0.019],
      [-0.0050, -0.013, 0.024],
      [-0.0025, 0.003, 0.028],
      [0.0010, 0.018, 0.027],
      [0.0055, 0.031, 0.022],
      [0.0020, 0.050, 0.009],
      [0.0000, 0.063, -0.004],
    ],
  },
  {
    id: 'pulmonary-left',
    color: '#ff6b55',
    points: [
      [-0.049, 0.028, -0.046],
      [-0.041, 0.020, -0.037],
      [-0.030, 0.014, -0.028],
      [-0.018, 0.010, -0.020],
      [-0.006, 0.005, -0.014],
      [0.006, -0.002, -0.008],
      [0.017, -0.009, -0.002],
      [0.025, -0.015, 0.006],
      [0.027, -0.009, 0.012],
      [0.019, 0.002, 0.010],
      [0.007, 0.013, 0.004],
      [0.000, 0.025, -0.001],
      [0.000, 0.041, -0.004],
      [0.003, 0.057, -0.004],
      [0.020, 0.069, -0.002],
      [0.043, 0.073, 0.004],
    ],
  },
  {
    id: 'pulmonary-right',
    color: '#ff8668',
    points: [
      [0.047, 0.028, -0.045],
      [0.037, 0.020, -0.036],
      [0.027, 0.013, -0.028],
      [0.017, 0.008, -0.021],
      [0.006, 0.004, -0.014],
      [0.008, -0.003, -0.007],
      [0.018, -0.009, -0.001],
      [0.025, -0.015, 0.006],
      [0.026, -0.008, 0.012],
      [0.017, 0.003, 0.009],
      [0.006, 0.014, 0.004],
      [-0.001, 0.025, -0.001],
      [-0.001, 0.042, -0.004],
      [0.002, 0.058, -0.004],
      [0.020, 0.069, -0.002],
      [0.043, 0.073, 0.004],
    ],
  },
];

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uPixelScale;
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(aSize * uPixelScale / max(0.012, -mvPosition.z), 1.0, 26.0);
  vColor = aColor;
  vAlpha = aAlpha * uOpacity;
}
`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord - vec2(0.5);
  float d = length(p);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.0, d);
  float halo = smoothstep(0.5, 0.12, d);
  float alpha = (core * core * 0.86 + halo * 0.22) * vAlpha;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(vColor * (0.65 + core * 0.8), alpha);
}
`;

function makeCurve(points) {
  return new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.32);
}

function samplePath(samples, t) {
  const n = samples.length;
  const p = Math.min(0.999999, Math.max(0, t)) * (n - 1);
  const i = Math.floor(p);
  const f = p - i;
  return samples[i].clone().lerp(samples[Math.min(n - 1, i + 1)], f);
}

export class BloodFlow {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'blood-flow';
    this.group.renderOrder = 7;
    this.paths = PATHS.map((path) => {
      const curve = makeCurve(path.points);
      const samples = curve.getSpacedPoints(220);
      return { ...path, curve, samples, color: new THREE.Color(path.color) };
    });

    this.particles = [];
    this.perPath = 44;
    for (let pi = 0; pi < this.paths.length; pi++) {
      for (let i = 0; i < this.perPath; i++) {
        this.particles.push({
          path: pi,
          t: Math.random(),
          speed: 0.08 + Math.random() * 0.06,
          phase: Math.random() * Math.PI * 2,
          sway: 0.00035 + Math.random() * 0.0007,
          size: 0.0016 + Math.random() * 0.0018,
          sparkle: Math.random() < 0.09,
        });
      }
    }

    const count = this.particles.length;
    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
    this.sizes = new Float32Array(count);
    this.alphas = new Float32Array(count);
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 0.35);

    this.trailPositions = new Float32Array(count * 2 * 3);
    this.trailColors = new Float32Array(count * 2 * 3);
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    trailGeometry.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));
    trailGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 0.35);
    this.trailMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailLines = new THREE.LineSegments(trailGeometry, this.trailMaterial);
    this.trailLines.frustumCulled = false;
    this.trailLines.renderOrder = 17;
    this.trailLines.visible = false;
    this.group.add(this.trailLines);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelScale: { value: 2400 },
        uOpacity: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 18;
    this.group.add(this.points);

    this.visibility = 0;
    this.wantVisible = false;
    this.section = false;
    this.focus = 1;
    this.elapsed = 0;
    scene.add(this.group);
  }

  setVisible(visible) {
    this.wantVisible = visible;
  }

  setSection(section) {
    this.section = !!section;
  }

  setFocus(focus) {
    this.focus = Math.min(1, Math.max(0, focus));
  }

  sectionWeight(pathId, t) {
    if (!this.section) return 1;
    let range;
    if (pathId === 'svc' || pathId === 'ivc') range = [0.28, 0.79];
    else range = [0.2, 0.72];
    const [start, end] = range;
    const smoothstep = (a, b, x) => {
      const q = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return q * q * (3 - 2 * q);
    };
    return smoothstep(start, start + 0.045, t) * (1 - smoothstep(end - 0.05, end, t));
  }

  setViewport(heightPx, fovRadians) {
    this.material.uniforms.uPixelScale.value =
      (heightPx * 0.5) / Math.tan(fovRadians * 0.5);
  }

  setPathColors(colors) {
    // 可选：根据主题微调粒子颜色。
    this.paths.forEach((path, i) => {
      if (colors[i]) path.color.set(colors[i]);
    });
  }

  update(dt) {
    this.elapsed += dt;
    const target = this.wantVisible ? 1 : 0;
    const fadeSpeed = this.wantVisible ? 3.6 : 5.5;
    this.visibility += (target - this.visibility) * Math.min(1, dt * fadeSpeed);
    if (this.visibility < 0.002 && !this.wantVisible) {
      this.points.visible = false;
      this.trailLines.visible = false;
      this.material.uniforms.uOpacity.value = 0;
      this.trailMaterial.opacity = 0;
      return;
    }
    this.points.visible = true;
    this.trailLines.visible = true;
    this.material.uniforms.uOpacity.value = this.visibility * this.focus;
    this.trailMaterial.opacity = this.visibility * this.focus * 0.22;

    for (let i = 0; i < this.particles.length; i++) {
      const particle = this.particles[i];
      const path = this.paths[particle.path];
      particle.t += dt * particle.speed * (this.wantVisible ? 1 : 0.2);
      if (particle.t > 1) {
        particle.t -= 1;
        particle.speed = 0.07 + Math.random() * 0.055;
      }
      const p = samplePath(path.samples, particle.t);
      const e = Math.min(0.999, particle.t + 0.004);
      const tangent = samplePath(path.samples, e).sub(p).normalize();
      const sectionWeight = this.sectionWeight(path.id, particle.t);
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x);
      if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
      side.normalize();
      const wobble = Math.sin(this.elapsed * 2.4 + particle.phase + particle.t * 10) * particle.sway;
      p.addScaledVector(side, wobble);
      p.y += Math.cos(this.elapsed * 1.8 + particle.phase) * particle.sway * 0.55;

      const idx = i * 3;
      this.positions[idx] = p.x;
      this.positions[idx + 1] = p.y;
      this.positions[idx + 2] = p.z;

      const sparkle = particle.sparkle ? 1.35 : 1;
      this.colors[idx] = path.color.r * sparkle;
      this.colors[idx + 1] = path.color.g * sparkle;
      this.colors[idx + 2] = path.color.b * sparkle;
      this.sizes[i] = sectionWeight > 0.02 ? particle.size * (particle.sparkle ? 1.35 : 1) : 0.00001;
      const alphaBase = 0.7 + 0.3 * Math.sin(particle.phase + this.elapsed * 1.5) ** 2;
      this.alphas[i] = alphaBase * (0.6 + 0.4 * Math.sin(particle.t * Math.PI)) * sectionWeight;

      const tail = p.clone().addScaledVector(tangent, -0.0026);
      const tIdx = i * 6;
      this.trailPositions[tIdx] = tail.x;
      this.trailPositions[tIdx + 1] = tail.y;
      this.trailPositions[tIdx + 2] = tail.z;
      this.trailPositions[tIdx + 3] = p.x;
      this.trailPositions[tIdx + 4] = p.y;
      this.trailPositions[tIdx + 5] = p.z;
      const trailAlpha = (0.22 + particle.t * 0.48) * sectionWeight;
      const headAlpha = sectionWeight;
      this.trailColors[tIdx] = path.color.r * trailAlpha;
      this.trailColors[tIdx + 1] = path.color.g * trailAlpha;
      this.trailColors[tIdx + 2] = path.color.b * trailAlpha;
      this.trailColors[tIdx + 3] = path.color.r * headAlpha;
      this.trailColors[tIdx + 4] = path.color.g * headAlpha;
      this.trailColors[tIdx + 5] = path.color.b * headAlpha;
    }

    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aColor.needsUpdate = true;
    this.points.geometry.attributes.aSize.needsUpdate = true;
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
    this.trailLines.geometry.attributes.position.needsUpdate = true;
    this.trailLines.geometry.attributes.color.needsUpdate = true;
  }

  setPixelRatio(ratio) {
    this.material.uniforms.uPixelScale.value *= ratio;
  }
}
