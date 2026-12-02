import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AstronomicalState } from '../types/astronomy';
import type { BodyKind } from '../types/map';
import type { GeoPoint } from '../types/coordinates';
import { clamp, deg2rad, normalize180, rad2deg } from '../astronomy/coordinateTransform';
import { TWILIGHT_HALF_WIDTH_DEG } from '../astronomy/illumination';
import { illuminationProfileFor } from '../astronomy/time';
import {
  DAY_OVERLAY,
  NIGHT_OVERLAY,
  TERMINATOR_COLOR,
  TWILIGHT_OVERLAY,
} from '../rendering/illuminationPalette';
import { getBodyTexture } from './bodyTextures';

/**
 * A single interactive globe.
 *
 * Coordinate convention (identical to the 2D maps): body-fixed, +Z through the
 * north pole, longitude east-positive from the prime meridian. The mesh is
 * never rotated or moved — the camera orbits it — so dragging changes only the
 * observer, and the real attitude / rotation of the body is expressed by the
 * subsolar point fed into the shading shader.
 *
 * Colour management is deliberately switched off: the globe composites the
 * same translucent day / night / twilight tints the 2D map paints with Canvas,
 * so both must work on the same gamma-encoded values. Colours written by the
 * shader then reach the screen exactly as authored, like the SVG / Canvas art.
 */
THREE.ColorManagement.enabled = false;

const SPHERE_RADIUS = 1;
const DEFAULT_DISTANCE = 3.05;
const MIN_DISTANCE = 1.38;
const MAX_DISTANCE = 6.2;

/** Zoom (relative to {@link DEFAULT_DISTANCE}) the globe opens and resets to. */
export const GLOBE_HOME_ZOOM = 0.8;
const HOME_DISTANCE = DEFAULT_DISTANCE / GLOBE_HOME_ZOOM;

/** 0–1 channel triple from a `#rrggbb` string, with no colour-space conversion. */
function rgbTriple(hex: string): THREE.Vector3 {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return new THREE.Vector3(
    ((value >> 16) & 0xff) / 255,
    ((value >> 8) & 0xff) / 255,
    (value & 0xff) / 255,
  );
}

function overlayTriple(overlay: { r: number; g: number; b: number }): THREE.Vector3 {
  return new THREE.Vector3(overlay.r / 255, overlay.g / 255, overlay.b / 255);
}

interface GlobeAppearance {
  graticule: number;
  equator: number;
  axis: number;
  marker: number;
  arrow: number;
}

const APPEARANCE: Record<BodyKind, GlobeAppearance> = {
  earth: {
    graticule: 0xcfcac1,
    equator: 0xa8a196,
    axis: 0x8b857c,
    marker: 0xb5867b,
    arrow: 0x6f8b96,
  },
  moon: {
    graticule: 0xc3bdb2,
    equator: 0xa8a196,
    axis: 0x8b857c,
    marker: 0xb5867b,
    arrow: 0x6f8b96,
  },
};

export interface GlobeSceneOptions {
  /** Element the renderer's canvas is attached to. */
  container: HTMLElement;
  body: BodyKind;
  /** Surface point the camera looks at when the scene is created / reset. */
  initialCenter: GeoPoint;
  onHover: (point: GeoPoint | null) => void;
  onPick: (point: GeoPoint | null) => void;
  onZoom: (zoom: number) => void;
}

/** Unit vector of a body-fixed surface point. */
function directionFor(lonDeg: number, latDeg: number): THREE.Vector3 {
  const lon = deg2rad(lonDeg);
  const lat = deg2rad(latDeg);
  return new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon),
    Math.cos(lat) * Math.sin(lon),
    Math.sin(lat),
  );
}

/**
 * Sphere whose UVs match an equirectangular texture laid out with row 0 at the
 * north pole: u = (lon + 180) / 360, v = (90 - lat) / 180. The texture is
 * uploaded unflipped, so this mapping needs no extra bookkeeping.
 */
function createSphereGeometry(
  radius: number,
  lonSegments = 256,
  latSegments = 128,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= latSegments; j += 1) {
    const v = j / latSegments;
    const latDeg = 90 - v * 180;
    for (let i = 0; i <= lonSegments; i += 1) {
      const u = i / lonSegments;
      const lonDeg = -180 + u * 360;
      const direction = directionFor(lonDeg, latDeg);
      positions.push(direction.x * radius, direction.y * radius, direction.z * radius);
      normals.push(direction.x, direction.y, direction.z);
      uvs.push(u, v);
    }
  }

  const rowLength = lonSegments + 1;
  for (let j = 0; j < latSegments; j += 1) {
    for (let i = 0; i < lonSegments; i += 1) {
      const a = j * rowLength + i;
      const b = a + 1;
      const c = a + rowLength;
      const d = c + 1;
      // Winding chosen so the front face points away from the centre.
      indices.push(a, d, b, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/** Meridians and parallels as line segments on a shell just above the surface. */
function createGraticuleGeometry(intervalDeg: number, radius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const segmentDeg = 2;
  const pushPoint = (lon: number, lat: number) => {
    const d = directionFor(lon, lat).multiplyScalar(radius);
    positions.push(d.x, d.y, d.z);
  };

  for (let lon = -180; lon < 180; lon += intervalDeg) {
    for (let lat = -90; lat < 90; lat += segmentDeg) {
      pushPoint(lon, lat);
      pushPoint(lon, lat + segmentDeg);
    }
  }
  for (let lat = -90 + intervalDeg; lat < 90; lat += intervalDeg) {
    for (let lon = -180; lon < 180; lon += segmentDeg) {
      pushPoint(lon, lat);
      pushPoint(lon + segmentDeg, lat);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function createCircleGeometry(latDeg: number, radius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let lon = -180; lon < 180; lon += 2) {
    const a = directionFor(lon, latDeg).multiplyScalar(radius);
    const b = directionFor(lon + 2, latDeg).multiplyScalar(radius);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

/** Ring near the north pole with eastward arrow heads: the spin direction. */
function createSpinArrowGeometry(radius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const lat = 50;
  const push = (lonA: number, latA: number, lonB: number, latB: number) => {
    const a = directionFor(lonA, latA).multiplyScalar(radius);
    const b = directionFor(lonB, latB).multiplyScalar(radius);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };
  for (let lon = -180; lon < 180; lon += 3) {
    push(lon, lat, lon + 3, lat);
  }
  // Three heads so the sense of rotation is readable from any viewpoint.
  for (const lon of [0, 120, 240]) {
    push(lon, lat, lon - 11, lat + 8);
    push(lon, lat, lon - 11, lat - 8);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function createSunSpriteTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const centre = size / 2;
  ctx.strokeStyle = '#d8b184';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(centre + Math.cos(angle) * 30, centre + Math.sin(angle) * 30);
    ctx.lineTo(centre + Math.cos(angle) * 48, centre + Math.sin(angle) * 48);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(centre, centre, 21, 0, Math.PI * 2);
  ctx.fillStyle = '#d8b184';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#b98f63';
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec2 vUv;

  void main() {
    vNormal = normalize(normal);
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uSun;
  uniform vec3 uDayColor;
  uniform vec3 uNightColor;
  uniform vec3 uTwilightColor;
  uniform vec3 uTerminatorColor;
  uniform float uDayAlpha;
  uniform float uNightAlpha;
  uniform float uTwilightAlpha;
  uniform float uTwilightWidth;
  uniform float uTerminatorWidth;

  varying vec3 vNormal;
  varying vec2 vUv;

  void main() {
    vec3 albedo = texture2D(uMap, vUv).rgb;
    vec3 n = normalize(vNormal);
    vec3 s = normalize(uSun);

    // Same geometry the 2D map solves analytically: the local hour angle H and
    // the terminator hour angle H0 = acos(-tan(phi) * tan(delta)).
    float nh = length(n.xy);
    float sh = length(s.xy);
    float cosH0 = -n.z * s.z / max(nh * sh, 1e-5);
    float h0 = acos(clamp(cosH0, -1.0, 1.0));
    float h = acos(clamp(dot(normalize(n.xy + 1e-6), normalize(s.xy + 1e-6)), -1.0, 1.0));

    bool crossing = cosH0 > -1.0 && cosH0 < 1.0;
    bool isDay = crossing ? (h < h0) : (cosH0 <= -1.0);

    // Composite the very same translucent tints as the daylight canvas.
    vec3 color = isDay
      ? mix(albedo, uDayColor, uDayAlpha)
      : mix(albedo, uNightColor, uNightAlpha);

    if (crossing && abs(h - h0) <= uTwilightWidth) {
      color = mix(color, uTwilightColor, uTwilightAlpha);
    }
    if (crossing) {
      float edge = 1.0 - smoothstep(0.0, uTerminatorWidth, abs(h - h0));
      color = mix(color, uTerminatorColor, edge * 0.85);
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

export class GlobeScene {
  private readonly body: BodyKind;
  private readonly options: GlobeSceneOptions;
  private readonly appearance: GlobeAppearance;
  private readonly canvas: HTMLCanvasElement;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;

  private readonly material: THREE.ShaderMaterial;
  private readonly sphere: THREE.Mesh;
  private readonly graticule: THREE.LineSegments;
  private readonly equator: THREE.LineSegments;
  private readonly axis: THREE.Group;
  private readonly spinArrow: THREE.LineSegments;
  private readonly sunSprite: THREE.Sprite;
  private readonly selectionMarker: THREE.Group;

  private readonly sunDirection = new THREE.Vector3(0, 0, 1);
  private readonly homePosition: THREE.Vector3;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private active = false;
  private frameId = 0;
  private lastZoom = GLOBE_HOME_ZOOM;
  private lastHoverAt = 0;
  private pointerDown = { x: 0, y: 0, time: 0 };
  private disposed = false;

  constructor(options: GlobeSceneOptions) {
    this.body = options.body;
    this.options = options;
    this.appearance = APPEARANCE[options.body];

    // A fresh canvas per scene: a canvas that already owns a WebGL context
    // cannot be handed to a second renderer, so remounting (React StrictMode,
    // tab switches) must start from a clean element.
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'globe-canvas';
    this.canvas.setAttribute(
      'aria-label',
      options.body === 'earth' ? '地球三维受光半球' : '月球三维受光半球',
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
    });
    this.renderer.setClearAlpha(0);
    // No output transform: the shader writes the map's own gamma-encoded values.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.camera.up.set(0, 0, 1);

    const center = directionFor(options.initialCenter.lon, options.initialCenter.lat);
    this.homePosition = center.clone().multiplyScalar(HOME_DISTANCE);
    this.camera.position.copy(this.homePosition);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.enablePan = false;
    this.controls.minDistance = MIN_DISTANCE;
    this.controls.maxDistance = MAX_DISTANCE;
    this.controls.target.set(0, 0, 0);

    const texture = getBodyTexture(options.body);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uSun: { value: this.sunDirection },
        uDayColor: { value: overlayTriple(DAY_OVERLAY) },
        uNightColor: { value: overlayTriple(NIGHT_OVERLAY) },
        uTwilightColor: { value: overlayTriple(TWILIGHT_OVERLAY) },
        uTerminatorColor: { value: rgbTriple(TERMINATOR_COLOR) },
        uDayAlpha: { value: DAY_OVERLAY.alpha },
        uNightAlpha: { value: NIGHT_OVERLAY.alpha },
        uTwilightAlpha: { value: TWILIGHT_OVERLAY.alpha },
        uTwilightWidth: { value: deg2rad(TWILIGHT_HALF_WIDTH_DEG) },
        uTerminatorWidth: { value: deg2rad(0.7) },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
    });

    this.sphere = new THREE.Mesh(
      createSphereGeometry(SPHERE_RADIUS),
      this.material,
    );
    this.scene.add(this.sphere);

    this.graticule = new THREE.LineSegments(
      createGraticuleGeometry(30, SPHERE_RADIUS * 1.002),
      new THREE.LineBasicMaterial({
        color: this.appearance.graticule,
        transparent: true,
        opacity: 0.5,
      }),
    );
    this.equator = new THREE.LineSegments(
      createCircleGeometry(0, SPHERE_RADIUS * 1.003),
      new THREE.LineBasicMaterial({
        color: this.appearance.equator,
        transparent: true,
        opacity: 0.95,
      }),
    );
    this.scene.add(this.graticule, this.equator);

    this.axis = new THREE.Group();
    const axisGeometry = new THREE.BufferGeometry();
    const axisLength = SPHERE_RADIUS * 1.34;
    const cap = 0.055;
    axisGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          0, 0, -axisLength, 0, 0, axisLength,
          -cap, 0, axisLength, cap, 0, axisLength,
          -cap, 0, -axisLength, cap, 0, -axisLength,
        ],
        3,
      ),
    );
    this.axis.add(
      new THREE.LineSegments(
        axisGeometry,
        new THREE.LineBasicMaterial({
          color: this.appearance.axis,
          transparent: true,
          opacity: 0.8,
        }),
      ),
    );
    this.spinArrow = new THREE.LineSegments(
      createSpinArrowGeometry(SPHERE_RADIUS * 1.004),
      new THREE.LineBasicMaterial({
        color: this.appearance.arrow,
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.axis.add(this.spinArrow);
    this.scene.add(this.axis);

    this.sunSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSunSpriteTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.sunSprite.scale.setScalar(0.19);
    this.scene.add(this.sunSprite);

    this.selectionMarker = new THREE.Group();
    const markerMaterial = new THREE.MeshBasicMaterial({ color: this.appearance.marker });
    this.selectionMarker.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), markerMaterial),
    );
    const selectionRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.006, 8, 40),
      markerMaterial,
    );
    this.selectionMarker.add(selectionRing);
    // A faint copy that ignores depth, so a point on the far side is still
    // visible as an "on the back" hint, exactly where it sits on the sphere.
    const ghostRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.005, 8, 40),
      new THREE.MeshBasicMaterial({
        color: this.appearance.marker,
        transparent: true,
        opacity: 0.28,
        depthTest: false,
        depthWrite: false,
      }),
    );
    ghostRing.renderOrder = 2;
    this.selectionMarker.add(ghostRing);

    this.selectionMarker.visible = false;
    this.scene.add(this.selectionMarker);

    this.controls.addEventListener('change', this.handleControlsChange);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('dblclick', this.handleDoubleClick);

    options.container.appendChild(this.canvas);
    this.controls.update();
  }

  setSize(width: number, height: number): void {
    if (this.disposed || width === 0 || height === 0) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderIfActive();
  }

  setState(state: AstronomicalState): void {
    if (this.disposed) return;
    const profile = illuminationProfileFor(state, this.body);
    this.sunDirection.copy(directionFor(profile.subsolarLonDeg, profile.subsolarLatDeg));
    (this.material.uniforms.uSun.value as THREE.Vector3).copy(this.sunDirection);
    this.sunSprite.position.copy(this.sunDirection).multiplyScalar(SPHERE_RADIUS * 1.012);
    this.renderIfActive();
  }

  setSelection(point: GeoPoint | null): void {
    if (this.disposed) return;
    if (!point) {
      this.selectionMarker.visible = false;
      this.renderIfActive();
      return;
    }
    const direction = directionFor(point.lon, point.lat);
    this.selectionMarker.visible = true;
    this.selectionMarker.position.copy(direction).multiplyScalar(SPHERE_RADIUS * 1.006);
    this.selectionMarker.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      direction,
    );
    this.renderIfActive();
  }

  setGraticuleVisible(visible: boolean): void {
    this.graticule.visible = visible;
    this.equator.visible = visible;
    this.renderIfActive();
  }

  setAxisVisible(visible: boolean): void {
    this.axis.visible = visible;
    this.renderIfActive();
  }

  setActive(active: boolean): void {
    if (this.disposed || this.active === active) return;
    this.active = active;
    if (active) {
      this.startLoop();
      this.renderer.render(this.scene, this.camera);
    } else {
      this.stopLoop();
    }
  }

  reset(): void {
    if (this.disposed) return;
    this.camera.position.copy(this.homePosition);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    this.renderIfActive();
  }

  zoomBy(factor: number): void {
    if (this.disposed) return;
    const distance = this.camera.position.length();
    const next = clamp(distance * factor, MIN_DISTANCE, MAX_DISTANCE);
    this.camera.position.copy(this.camera.position.clone().normalize().multiplyScalar(next));
    this.controls.update();
    this.renderIfActive();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    const canvas = this.canvas;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('dblclick', this.handleDoubleClick);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.controls.dispose();

    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      }
    });
    this.sunSprite.geometry.dispose();
    if (this.sunSprite.material.map) this.sunSprite.material.map.dispose();
    this.sunSprite.material.dispose();
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }

  private startLoop(): void {
    if (this.frameId !== 0) return;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.frameId !== 0) {
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    }
  }

  private renderIfActive(): void {
    if (!this.active) return;
    this.renderer.render(this.scene, this.camera);
  }

  private tick = (): void => {
    this.frameId = requestAnimationFrame(this.tick);
    if (!this.active) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private handleControlsChange = (): void => {
    const zoom = DEFAULT_DISTANCE / Math.max(this.camera.position.length(), 0.001);
    if (Math.abs(zoom - this.lastZoom) > 0.005) {
      this.lastZoom = zoom;
      this.options.onZoom(zoom);
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.pointerDown = { x: event.clientX, y: event.clientY, time: performance.now() };
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const dx = event.clientX - this.pointerDown.x;
    const dy = event.clientY - this.pointerDown.y;
    const elapsed = performance.now() - this.pointerDown.time;
    // A drag also ends with a pointerup; only treat taps as picks.
    if (event.button !== 0 || Math.hypot(dx, dy) > 5 || elapsed > 700) return;
    this.options.onPick(this.pick(event.clientX, event.clientY));
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (event.buttons !== 0) return;
    const now = performance.now();
    if (now - this.lastHoverAt < 30) return;
    this.lastHoverAt = now;
    this.options.onHover(this.pick(event.clientX, event.clientY));
  };

  private handlePointerLeave = (): void => {
    this.options.onHover(null);
  };

  private handleDoubleClick = (): void => {
    this.reset();
  };

  private pick(clientX: number, clientY: number): GeoPoint | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = this.raycaster.intersectObject(this.sphere, false)[0];
    if (!hit) return null;
    const direction = hit.point.clone().normalize();
    return {
      lon: normalize180(rad2deg(Math.atan2(direction.y, direction.x))),
      lat: rad2deg(Math.asin(clamp(direction.z, -1, 1))),
    };
  }
}
