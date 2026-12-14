import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { Brush, Evaluator, SUBTRACTION, ADDITION } from 'three-bvh-csg';

/* ------------------------------------------------------------------ */
/*  Dimensi (mm)                                                       */
/* ------------------------------------------------------------------ */
const INNER = { x: 77, y: 33, z: 55 };
const WALL = 2;
const OUTER = { x: INNER.x + WALL * 2, y: INNER.y + WALL * 2, z: INNER.z + WALL * 2 };
const TOP = OUTER.y / 2;
const OPEN_X = OUTER.x / 2;

/* ------------------------------------------------------------------ */
/*  Setup                                                              */
/* ------------------------------------------------------------------ */
const params = new URLSearchParams(location.search);
const SHOT = params.has('shot');
const NO_UI = SHOT || params.get('ui') === '0';
if (NO_UI) document.body.classList.add('shot');

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
const IS_SMALL = window.matchMedia('(max-width: 880px)').matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_SMALL ? 1.7 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const BG = 0xd7d9db;
const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 350, 1150);

const camera = new THREE.PerspectiveCamera(
  30,
  window.innerWidth / window.innerHeight,
  1,
  6000
);
camera.position.set(92, 62, 128);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.rotateSpeed = 0.7;
controls.zoomSpeed = 0.8;
controls.panSpeed = 0.55;
controls.screenSpacePanning = true;
controls.minDistance = 72;
controls.maxDistance = 560;
controls.minPolarAngle = 0.06;
controls.maxPolarAngle = Math.PI * 0.493;
controls.autoRotateSpeed = 0.55;
controls.target.set(0, -0.5, 0);

const state = {
  view: 'hero',
  turntable: !SHOT,
  annotations: false,
  tween: null,
};

/* ------------------------------------------------------------------ */
/*  Studio environment                                                 */
/* ------------------------------------------------------------------ */
function studioEnvironment() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  const base = ctx.createLinearGradient(0, 0, 0, 512);
  base.addColorStop(0, '#fbfbfc');
  base.addColorStop(0.42, '#e9ebee');
  base.addColorStop(0.51, '#b9bdc2');
  base.addColorStop(0.72, '#8f949a');
  base.addColorStop(1, '#72777d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 512);

  const spot = (x, y, rx, ry, alpha) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.42, `rgba(255,255,255,${alpha * 0.72})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  spot(228, 104, 205, 88, 1);
  spot(760, 128, 160, 74, 0.95);
  spot(520, 48, 300, 58, 0.8);
  spot(920, 210, 120, 130, 0.35);

  // dark silhouettes for contrast in metal reflections
  ctx.fillStyle = 'rgba(26,29,33,0.5)';
  ctx.fillRect(600, 208, 94, 250);
  ctx.fillStyle = 'rgba(26,29,33,0.36)';
  ctx.fillRect(34, 240, 62, 210);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return rt.texture;
}

scene.environment = studioEnvironment();

/* ------------------------------------------------------------------ */
/*  Lights                                                             */
/* ------------------------------------------------------------------ */
scene.add(new THREE.HemisphereLight(0xffffff, 0x8f949a, 0.5));

const key = new THREE.DirectionalLight(0xffffff, 2.9);
key.position.set(118, 158, 122);
key.castShadow = true;
key.shadow.mapSize.set(IS_SMALL ? 2048 : 4096, IS_SMALL ? 2048 : 4096);
key.shadow.camera.left = -92;
key.shadow.camera.right = 92;
key.shadow.camera.top = 92;
key.shadow.camera.bottom = -92;
key.shadow.camera.near = 40;
key.shadow.camera.far = 420;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.025;
key.shadow.radius = 1.0;
scene.add(key);

const fill = new THREE.DirectionalLight(0xe9f0ff, 0.85);
fill.position.set(-150, 52, 120);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffffff, 3.1);
rim.position.set(-82, 112, -158);
scene.add(rim);

const topLight = new THREE.DirectionalLight(0xffffff, 0.55);
topLight.position.set(18, 210, 42);
scene.add(topLight);

const innerGlow = new THREE.PointLight(0xfff2e8, 26, 70, 2);
innerGlow.position.set(12, 1, 0);
scene.add(innerGlow);

/* ------------------------------------------------------------------ */
/*  Floor + contact shadow                                             */
/* ------------------------------------------------------------------ */
const floorMat = new THREE.MeshStandardMaterial({
  color: 0xc0c3c7,
  roughness: 0.96,
  metalness: 0,
  envMapIntensity: 0.35,
});
const floor = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -OUTER.y / 2 - 0.03;
floor.receiveShadow = true;
scene.add(floor);

function radialShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 8, 256, 256, 250);
  g.addColorStop(0, 'rgba(0,0,0,0.52)');
  g.addColorStop(0.4, 'rgba(0,0,0,0.28)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.07)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const contactShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(148, 100),
  new THREE.MeshBasicMaterial({
    map: radialShadowTexture(),
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    toneMapped: false,
  })
);
contactShadow.rotation.x = -Math.PI / 2;
contactShadow.position.y = -OUTER.y / 2 + 0.015;
contactShadow.renderOrder = 1;
scene.add(contactShadow);

/* ------------------------------------------------------------------ */
/*  Material & texture helpers                                         */
/* ------------------------------------------------------------------ */
function grainTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 112 + Math.random() * 30;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

const bodyMat = new THREE.MeshPhysicalMaterial({
  color: 0x0c0d0f,
  roughness: 0.80,
  metalness: 0.01,
  clearcoat: 0.04,
  clearcoatRoughness: 0.82,
  envMapIntensity: 0.46,
  bumpMap: grainTexture(),
  bumpScale: 0.12,
});

const silverMat = new THREE.MeshPhysicalMaterial({
  color: 0x9aa0a7,
  metalness: 1,
  roughness: 0.31,
  clearcoat: 0.12,
  clearcoatRoughness: 0.24,
  envMapIntensity: 1.15,
});

const bezelMat = new THREE.MeshPhysicalMaterial({
  color: 0x17181b,
  roughness: 0.36,
  metalness: 0.08,
  clearcoat: 0.4,
  clearcoatRoughness: 0.35,
  envMapIntensity: 0.75,
});

const rubberMat = new THREE.MeshPhysicalMaterial({
  color: 0x131416,
  roughness: 0.93,
  metalness: 0,
  clearcoat: 0.02,
  envMapIntensity: 0.35,
});

/* ------------------------------------------------------------------ */
/*  Geometry builders                                                  */
/* ------------------------------------------------------------------ */
function roundedRectPath(path, w, h, r) {
  const x = -w / 2;
  const y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r);
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x + r, y + h);
  path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x, y + r);
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  path.closePath();
  return path;
}

function makeBrush(geometry) {
  geometry.clearGroups();
  const brush = new Brush(geometry);
  brush.updateMatrixWorld(true);
  return brush;
}

function buildShell() {
  const bodyGeo = new RoundedBoxGeometry(OUTER.x, OUTER.y, OUTER.z, 6, 3.1);

  // Cavity: 77 × 33 × 55, closed 2 mm wall at -X, cut fully through +X
  const cavityGeo = new RoundedBoxGeometry(120, INNER.y, INNER.z, 4, 1.1);
  cavityGeo.translate(21.5, 0, 0);

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  evaluator.consolidateGroups = true;

  let result = evaluator.evaluate(makeBrush(bodyGeo), makeBrush(cavityGeo), SUBTRACTION);

  // Two panel-meter windows on the 77 mm face (+Z)
  for (const x of [-14.5, 14.5]) {
    const win = new RoundedBoxGeometry(23, 14, 10, 3, 1.9);
    win.translate(x, 0.5, 30);
    result = evaluator.evaluate(result, makeBrush(win), SUBTRACTION);
  }

  // Two cable ports, left = input, right = output (8mm diameter for 2x 4mm cables)
  for (const x of [-34, 34]) {
    const port = new THREE.CylinderGeometry(4, 4, 12, 48, 1, false);
    port.rotateX(Math.PI / 2);
    port.translate(x, 0.5, 30);
    result = evaluator.evaluate(result, makeBrush(port), SUBTRACTION);
  }

  result.geometry.clearGroups();
  result.material = bodyMat;
  result.name = 'Casing_Unibody';
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}

function buildLogo(font) {
  const group = new THREE.Group();
  group.name = 'Emboss_Logo_OTM';

  const geo = new TextGeometry('OTM', {
    font,
    size: 12.4,
    height: 1.0,
    curveSegments: 14,
    bevelEnabled: true,
    bevelThickness: 0.2,
    bevelSize: 0.16,
    bevelSegments: 3,
  });

  geo.computeBoundingBox();
  let bb = geo.boundingBox;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);

  // Racing/power stance: stronger italic + wider
  const shear = new THREE.Matrix4();
  shear.set(1, 0.28, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  geo.applyMatrix4(shear);
  geo.scale(1.08, 1, 1);

  geo.computeBoundingBox();
  bb = geo.boundingBox;
  const textW = bb.max.x - bb.min.x;
  const textH = bb.max.y - bb.min.y;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);

  const textMesh = new THREE.Mesh(geo, silverMat);
  textMesh.castShadow = true;
  textMesh.receiveShadow = true;
  group.add(textMesh);

  // Angular (chamfered) frame for a racing/power look
  function chamferedRectPath(w, h, c) {
    const x = -w / 2, y = -h / 2;
    const p = new THREE.Shape();
    p.moveTo(x + c, y);
    p.lineTo(x + w - c, y);
    p.lineTo(x + w, y + c);
    p.lineTo(x + w, y + h - c);
    p.lineTo(x + w - c, y + h);
    p.lineTo(x + c, y + h);
    p.lineTo(x, y + h - c);
    p.lineTo(x, y + c);
    p.closePath();
    return p;
  }
  function chamferedHolePath(w, h, c) {
    const x = -w / 2, y = -h / 2;
    const p = new THREE.Path();
    p.moveTo(x + c, y);
    p.lineTo(x + w - c, y);
    p.lineTo(x + w, y + c);
    p.lineTo(x + w, y + h - c);
    p.lineTo(x + w - c, y + h);
    p.lineTo(x + c, y + h);
    p.lineTo(x, y + h - c);
    p.lineTo(x, y + c);
    p.closePath();
    return p;
  }

  const padX = 8.5;
  const padY = 5.0;
  const outerW = textW + padX * 2 + 16;
  const outerH = textH + padY * 2;
  const frameShape = chamferedRectPath(outerW, outerH, 3.5);
  const frameHole = chamferedHolePath(outerW - 2.2, outerH - 2.2, 2.8);
  frameShape.holes.push(frameHole);

  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.8,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 1,
  });
  const frame = new THREE.Mesh(frameGeo, silverMat);
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  // Lightning bolts flanking the text
  function lightningShape() {
    const s = new THREE.Shape();
    s.moveTo(-1.8, 5.6);
    s.lineTo(2.6, 5.6);
    s.lineTo(0.6, 1.0);
    s.lineTo(3.2, 1.0);
    s.lineTo(-1.4, -6.6);
    s.lineTo(0.2, -0.8);
    s.lineTo(-2.8, -0.8);
    s.closePath();
    return s;
  }

  const boltGeo = new THREE.ExtrudeGeometry(lightningShape(), {
    depth: 0.9,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 1,
  });
  boltGeo.computeBoundingBox();
  const bbb = boltGeo.boundingBox;
  boltGeo.translate(-(bbb.min.x + bbb.max.x) / 2, -(bbb.min.y + bbb.max.y) / 2, 0);

  const boltOffsetX = textW / 2 + 6.2;
  const leftBolt = new THREE.Mesh(boltGeo.clone(), silverMat);
  leftBolt.position.set(-boltOffsetX, 0, 0);
  leftBolt.castShadow = true;
  leftBolt.receiveShadow = true;
  group.add(leftBolt);

  const rightBolt = new THREE.Mesh(boltGeo, silverMat);
  rightBolt.position.set(boltOffsetX, 0, 0);
  rightBolt.castShadow = true;
  rightBolt.receiveShadow = true;
  group.add(rightBolt);

  // Speed accent notches on frame sides (racing feel, kept inside casing width)
  function notchShape() {
    const s = new THREE.Shape();
    s.moveTo(-0.8, 3.0);
    s.lineTo(1.4, 0);
    s.lineTo(-0.8, -3.0);
    s.lineTo(-1.8, -3.0);
    s.lineTo(0.4, 0);
    s.lineTo(-1.8, 3.0);
    s.closePath();
    return s;
  }
  const notchGeo = new THREE.ExtrudeGeometry(notchShape(), {
    depth: 0.7, bevelEnabled: false, curveSegments: 1
  });
  notchGeo.computeBoundingBox();
  const nbb = notchGeo.boundingBox;
  notchGeo.translate(-(nbb.min.x + nbb.max.x) / 2, -(nbb.min.y + nbb.max.y) / 2, 0);

  for (const side of [-1, 1]) {
    const notch = new THREE.Mesh(notchGeo, silverMat);
    // Place inside the frame, between bolt and frame edge
    notch.position.set(side * (outerW / 2 - 4.0), 0, 0);
    if (side < 0) notch.scale.x = -1;
    notch.castShadow = true;
    group.add(notch);
  }

  // Power underline bar
  const underlineGeo = new THREE.ExtrudeGeometry(
    roundedRectPath(new THREE.Shape(), textW * 0.72, 1.0, 0.5),
    { depth: 0.7, bevelEnabled: false, curveSegments: 8 }
  );
  const underline = new THREE.Mesh(underlineGeo, silverMat);
  underline.position.set(0, -textH / 2 - 2.2, 0);
  underline.castShadow = true;
  group.add(underline);

  // Orient group to lie flat on top of casing and place it
  group.rotation.x = -Math.PI / 2;

  // Compute placement so it sits on top surface
  const box = new THREE.Box3().setFromObject(group);
  const yOffset = TOP - 0.06 - box.min.y;
  group.position.y += yOffset;

  return group;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

const SEGMENTS = {
  0: 'ab cdef'.replace(/ /g, ''),
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgedc',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
};

function drawDigit(ctx, digit, x, y, w, h, onColor, offColor) {
  const t = w * 0.19;
  const gap = t * 0.32;
  const inset = t * 0.48;
  const segs = {
    a: { x: x + inset, y, w: w - inset * 2, h: t },
    b: { x: x + w - t, y: y + inset, w: t, h: h / 2 - inset - gap / 2 },
    c: {
      x: x + w - t,
      y: y + h / 2 + gap / 2,
      w: t,
      h: h / 2 - inset - gap / 2,
    },
    d: { x: x + inset, y: y + h - t, w: w - inset * 2, h: t },
    e: { x: x, y: y + h / 2 + gap / 2, w: t, h: h / 2 - inset - gap / 2 },
    f: { x: x, y: y + inset, w: t, h: h / 2 - inset - gap / 2 },
    g: { x: x + inset, y: y + h / 2 - t / 2, w: w - inset * 2, h: t },
  };

  const active = new Set(SEGMENTS[digit].split(''));

  // unlit segments
  ctx.save();
  ctx.fillStyle = offColor;
  for (const k of Object.keys(segs)) {
    const s = segs[k];
    roundRect(ctx, s.x, s.y, s.w, s.h, t * 0.46);
    ctx.fill();
  }
  ctx.restore();

  // lit segments
  ctx.save();
  ctx.shadowColor = onColor;
  ctx.shadowBlur = 15;
  ctx.fillStyle = onColor;
  for (const k of Object.keys(segs)) {
    if (!active.has(k)) continue;
    const s = segs[k];
    roundRect(ctx, s.x, s.y, s.w, s.h, t * 0.46);
    ctx.fill();
    ctx.fill();
  }
  ctx.restore();
}

function displayTexture(value, rgb) {
  const W = 768;
  const H = 470;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#030405';
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 400);
  glow.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.075)`);
  glow.addColorStop(0.65, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.018)`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // very subtle screen reflection
  const gloss = ctx.createLinearGradient(0, 0, W, H);
  gloss.addColorStop(0, 'rgba(255,255,255,0.055)');
  gloss.addColorStop(0.34, 'rgba(255,255,255,0.008)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, W, H);

  const chars = value.split('');
  const digitW = 128;
  const digitH = 252;
  const letterGap = 26;
  const dotW = 34;
  const totalW =
    (chars.length - 1) * digitW + letterGap * (chars.length - 2) + dotW;
  let cx = (W - totalW) / 2;
  const top = (H - digitH) / 2 - 8;

  const on =
    rgb[0] > 150 ? 'rgb(255, 72, 54)' : 'rgb(70, 194, 255)';
  const off =
    rgb[0] > 150 ? 'rgb(4, 1, 1)' : 'rgb(0, 2, 3)';

  for (const ch of chars) {
    if (ch === '.') {
      ctx.save();
      ctx.shadowColor = on;
      ctx.shadowBlur = 24;
      ctx.fillStyle = on;
      ctx.beginPath();
      ctx.arc(cx + dotW / 2, top + digitH - 14, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      cx += dotW;
    } else {
      drawDigit(ctx, Number(ch), cx, top, digitW, digitH, on, off);
      cx += digitW + letterGap;
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function makeMeter(x, value, rgb) {
  const group = new THREE.Group();
  group.position.set(x, 0.5, 0);
  group.name = `Voltmeter_${value}`;

  const outer = roundedRectPath(new THREE.Shape(), 26, 17, 2.6);
  const hole = roundedRectPath(new THREE.Path(), 23, 14, 2);
  outer.holes.push(hole);

  const bezelGeo = new THREE.ExtrudeGeometry(outer, {
    depth: 1.7,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.09,
    bevelSegments: 2,
    curveSegments: 14,
  });
  const bezel = new THREE.Mesh(bezelGeo, bezelMat);
  bezel.position.z = 29.43;
  bezel.castShadow = true;
  bezel.receiveShadow = true;
  group.add(bezel);

  const tex = displayTexture(value, rgb);
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 1.2,
    roughness: 0.19,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.32,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(24.7, 15.6), screenMat);
  screen.position.z = 30.78;
  screen.receiveShadow = true;
  group.add(screen);

  // thin inner lip, catches light between bezel and glass
  const lip = new THREE.Mesh(
    new THREE.ShapeGeometry(roundedRectPath(new THREE.Shape(), 23.4, 14.4, 2.1)),
    new THREE.MeshStandardMaterial({
      color: 0x050506,
      roughness: 0.5,
      metalness: 0,
    })
  );
  lip.position.z = 30.75;
  lip.visible = false;
  group.add(lip);

  return group;
}

function makeGrommet(x, labelText) {
  const group = new THREE.Group();
  group.position.set(x, 0.5, 0);

  // Sized for 8mm hole (2x 4mm cables)
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(3.92, 3.92, 3.8, 48, 1, true),
    rubberMat
  );
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.z = 28.7;
  sleeve.castShadow = true;
  group.add(sleeve);

  const back = new THREE.Mesh(
    new THREE.CircleGeometry(3.96, 48),
    new THREE.MeshStandardMaterial({ color: 0x030304, roughness: 0.98, metalness: 0 })
  );
  back.position.z = 27.54;
  group.add(back);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.0, 1.25, 22, 64), rubberMat);
  ring.position.z = 29.96;
  ring.castShadow = true;
  group.add(ring);

  const washer = new THREE.Mesh(
    new THREE.CylinderGeometry(6.25, 6.25, 0.55, 56, 1, true),
    rubberMat
  );
  washer.rotation.x = Math.PI / 2;
  washer.position.z = 29.62;
  washer.castShadow = true;
  group.add(washer);

  group.userData.label = labelText;
  return group;
}

function labelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 96);
  ctx.fillStyle = 'rgba(201, 204, 209, 0.92)';
  ctx.font = '500 42px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '7px';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeLabel(text, x) {
  const mat = new THREE.MeshBasicMaterial({
    map: labelTexture(text),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.65), mat);
  mesh.position.set(x, -8.55, 29.6);
  mesh.renderOrder = 2;
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  Build product                                                      */
/* ------------------------------------------------------------------ */
const product = new THREE.Group();
product.name = 'OTM_Casing_Unibody';

async function build() {
  const loader = document.getElementById('loader');
  const setStatus = (text) => {
    const p = loader.querySelector('.loader-copy p');
    if (p) p.textContent = text;
  };

  setStatus('Membentuk bodi unibody');
  await new Promise((r) => requestAnimationFrame(r));

  const shell = buildShell();
  product.add(shell);

  setStatus('Memasang logo & panel');
  await new Promise((r) => requestAnimationFrame(r));

  const font = await new FontLoader().loadAsync(
    './vendor/fonts/helvetiker_bold.typeface.json'
  );
  product.add(buildLogo(font));

  product.add(makeMeter(-14.5, '12.4', [255, 70, 52]));
  product.add(makeMeter(14.5, '16.0', [64, 190, 255]));
  product.add(makeGrommet(-34, 'input'));
  product.add(makeGrommet(34, 'output'));
  product.add(makeLabel('INPUT', -34));
  product.add(makeLabel('OUTPUT', 34));

  scene.add(product);

  applyView(SHOT ? params.get('view') || 'hero' : 'hero', false);
  if (params.get('cam')) {
    const cp = params.get('cam').split(',').map(Number);
    const tp = (params.get('target') || '0,0,0').split(',').map(Number);
    camera.position.set(cp[0], cp[1], cp[2]);
    controls.target.set(tp[0], tp[1], tp[2]);
    camera.lookAt(controls.target);
    controls.update();
    state.turntable = false;
    controls.autoRotate = false;
    syncTurntable();
  }
  if (params.get('anno') === '1') {
    state.annotations = true;
    annotateBtn.classList.add('is-on');
    annotateBtn.setAttribute('aria-pressed', 'true');
    document.body.classList.add('show-annotations');
  }
  if (!SHOT) {
    controls.autoRotate = state.turntable;
  }

  await new Promise((r) => requestAnimationFrame(r));
  renderer.render(scene, camera);
  loader.classList.add('is-done');
  setTimeout(() => loader.remove(), 800);
  window.__OTM_READY__ = true;
  if (params.get('debug') === '1') {
    const cs = getComputedStyle(annotateBtn);
    document.title = `${annotateBtn.className} || ${cs.backgroundColor} || ${cs.color}`;
  }
}

/* ------------------------------------------------------------------ */
/*  Views                                                              */
/* ------------------------------------------------------------------ */
const VIEWS = {
  hero: {
    dir: [0.6, 0.4, 0.71],
    distance: 172,
    target: [0, -0.5, 0],
  },
  meters: {
    dir: [0.015, 0.055, 1],
    distance: 150,
    target: [0, 0, 0],
  },
  top: {
    dir: [0.2, 0.86, 0.47],
    distance: 178,
    target: [0, 0, 0],
  },
  open: {
    dir: [0.87, 0.29, 0.4],
    distance: 172,
    target: [3, -1, 0],
  },
};

function distanceFor(v) {
  const aspect = Math.max(0.42, camera.aspect);
  const refAspect = 1.45;
  let fit = aspect < refAspect ? Math.pow(refAspect / aspect, 0.94) : 1;
  // Extra breathing room on tall portrait screens so the casing never
  // touches the left/right edges.
  fit *= 1 + 0.28 * Math.min(0.6, Math.max(0, 1 - aspect));
  return v.distance * fit;
}

function applyView(name, animate = true) {
  const v = VIEWS[name] || VIEWS.hero;
  state.view = name;
  document.querySelectorAll('.view').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.view === name);
  });

  const target = new THREE.Vector3(...v.target);
  const dir = new THREE.Vector3(...v.dir).normalize();
  const dist = distanceFor(v);
  state.fitAtApply = dist;
  const position = target.clone().add(dir.multiplyScalar(dist));

  state.turntable = false;
  controls.autoRotate = false;
  syncTurntable();

  if (!animate) {
    camera.position.copy(position);
    controls.target.copy(target);
    camera.lookAt(target);
    controls.update();
    state.tween = null;
    return;
  }

  state.tween = {
    start: performance.now(),
    duration: 950,
    fromPos: camera.position.clone(),
    toPos: position,
    fromTarget: controls.target.clone(),
    toTarget: target,
  };
  controls.enabled = false;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/* ------------------------------------------------------------------ */
/*  Turntable & toolbar                                                */
/* ------------------------------------------------------------------ */
const turntableBtn = document.getElementById('btn-turntable');
const annotateBtn = document.getElementById('btn-annotate');
const glbBtn = document.getElementById('btn-glb');

function syncTurntable() {
  turntableBtn.classList.toggle('is-on', state.turntable);
  turntableBtn.setAttribute('aria-pressed', String(state.turntable));
}

function setTurntable(on) {
  state.turntable = on;
  controls.autoRotate = on && !state.tween && !SHOT;
  syncTurntable();
}

turntableBtn.addEventListener('click', () => {
  setTurntable(!state.turntable);
});

annotateBtn.addEventListener('click', () => {
  state.annotations = !state.annotations;
  annotateBtn.classList.toggle('is-on', state.annotations);
  annotateBtn.setAttribute('aria-pressed', String(state.annotations));
  document.body.classList.toggle('show-annotations', state.annotations);
});

controls.addEventListener('start', () => {
  if (state.turntable) setTurntable(false);
});

document.querySelectorAll('.view').forEach((btn) => {
  btn.addEventListener('click', () => applyView(btn.dataset.view, true));
});

document.getElementById('btn-reset').addEventListener('click', () => {
  applyView('hero', true);
});

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === '1') applyView('hero');
  if (k === '2') applyView('meters');
  if (k === '3') applyView('top');
  if (k === '4') applyView('open');
  if (k === 'r') applyView('hero');
  if (k === 'a') annotateBtn.click();
  if (k === 't') turntableBtn.click();
});

/* ------------------------------------------------------------------ */
/*  Annotations                                                        */
/* ------------------------------------------------------------------ */
const ANNOTATIONS = [
  {
    text: 'Emboss “OTM” · perak metalik',
    pos: [0, 19.2, -3],
    offset: [-172, -74],
  },
  {
    text: '2× voltmeter · 12.4 V / 16.0 V',
    pos: [0, -7.9, 31.8],
    offset: [0, 78],
  },
  {
    text: 'Grommet input',
    pos: [-34, 0.5, 31.2],
    offset: [-106, 28],
  },
  {
    text: 'Grommet output',
    pos: [34, 0.5, 31.2],
    offset: [106, 28],
  },
  {
    text: 'Mulut terbuka penuh · 55 × 33 mm',
    pos: [OPEN_X, 14, -15],
    offset: [132, -62],
  },
];

const labelHost = document.getElementById('labels');
const leaderSvg = document.getElementById('leaders');
const annoEls = ANNOTATIONS.map((a) => {
  const el = document.createElement('div');
  el.className = 'anno';
  el.textContent = a.text;
  labelHost.appendChild(el);
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('r', '3.2');
  leaderSvg.appendChild(line);
  leaderSvg.appendChild(dot);
  return { ...a, el, line, dot, v: new THREE.Vector3(...a.pos) };
});

function updateAnnotations() {
  if (!state.annotations || SHOT) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const scale = w < 700 ? 0.66 : w < 1100 ? 0.84 : 1;
  const pad = 60;

  for (const a of annoEls) {
    const p = a.v.clone().project(camera);
    const x = (p.x * 0.5 + 0.5) * w;
    const y = (-p.y * 0.5 + 0.5) * h;
    const visible =
      p.z < 1 &&
      x > -pad &&
      x < w + pad &&
      y > -pad &&
      y < h + pad;
    a.el.classList.toggle('is-hidden', !visible);
    a.line.style.display = visible ? '' : 'none';
    a.dot.style.display = visible ? '' : 'none';
    if (!visible) continue;
    const dx = a.offset[0] * scale;
    const dy = a.offset[1] * scale;
    const half = a.el.offsetWidth / 2 + 10;
    const lx = Math.min(w - half, Math.max(half, x + dx));
    const ly = Math.min(h - 76, Math.max(76, y + dy));
    a.el.style.left = `${lx}px`;
    a.el.style.top = `${ly}px`;
    a.line.setAttribute('x1', x);
    a.line.setAttribute('y1', y);
    a.line.setAttribute('x2', lx);
    a.line.setAttribute('y2', ly);
    a.dot.setAttribute('cx', x);
    a.dot.setAttribute('cy', y);
  }
}

/* ------------------------------------------------------------------ */
/*  GLB export                                                         */
/* ------------------------------------------------------------------ */
function exportGLB() {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      product,
      (buffer) => resolve(buffer),
      (err) => reject(err),
      { binary: true, onlyVisible: true, maxTextureSize: 2048 }
    );
  });
}

/* ------------------------------------------------------------------ */
/*  STL export (binary)                                                */
/* ------------------------------------------------------------------ */
function collectExportMeshes(root, predicate) {
  const meshes = [];
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    if (predicate && !predicate(obj)) return;
    const geom = obj.geometry.clone();
    geom.applyMatrix4(obj.matrixWorld);
    // ensure indexed/normal data is sane for STL
    if (!geom.index) {
      // STLExporter handles non-indexed; keep as-is
    }
    if (!geom.attributes.normal) geom.computeVertexNormals();
    meshes.push(new THREE.Mesh(geom, obj.material));
  });
  return meshes;
}

function exportSTL({ printReady = true } = {}) {
  const exporter = new STLExporter();
  const sceneExport = new THREE.Scene();

  if (printReady) {
    // Union shell + logo into a single solid for printing (fewer intersecting shells)
    const shell = product.getObjectByName('Casing_Unibody');
    const logo = product.getObjectByName('Emboss_Logo_OTM');
    if (!shell) throw new Error('Shell tidak ditemukan untuk export STL');

    try {
      const evaluator = new Evaluator();
      evaluator.useGroups = false;
      evaluator.consolidateGroups = true;

      let merged = new Brush(shell.geometry.clone());
      merged.applyMatrix4(shell.matrixWorld);
      merged.updateMatrixWorld(true);

      if (logo) {
        logo.updateMatrixWorld(true);
        logo.traverse((obj) => {
          if (!obj.isMesh) return;
          const g = obj.geometry.clone();
          g.applyMatrix4(obj.matrixWorld);
          g.clearGroups();
          const b = new Brush(g);
          b.updateMatrixWorld(true);
          merged = evaluator.evaluate(merged, b, ADDITION);
        });
      }

      merged.geometry.clearGroups();
      if (!merged.geometry.attributes.normal) merged.geometry.computeVertexNormals();
      sceneExport.add(new THREE.Mesh(merged.geometry, shell.material));
    } catch (e) {
      console.warn('CSG union failed, falling back to separate meshes', e);
      const include = (obj) => {
        let p = obj;
        while (p) {
          if (p.name === 'Casing_Unibody' || p.name === 'Emboss_Logo_OTM') return true;
          p = p.parent;
        }
        return false;
      };
      const meshes = collectExportMeshes(product, include);
      for (const m of meshes) sceneExport.add(m);
    }
  } else {
    const meshes = collectExportMeshes(product, () => true);
    for (const m of meshes) sceneExport.add(m);
  }

  const data = exporter.parse(sceneExport, { binary: true });

  sceneExport.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    }
  });
  return data;
}

glbBtn.addEventListener('click', async () => {
  if (glbBtn.disabled) return;
  glbBtn.disabled = true;
  const original = glbBtn.textContent;
  glbBtn.textContent = 'Menyiapkan…';
  try {
    const buffer = await exportGLB();
    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'otm-unibody-casing.glb';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    glbBtn.textContent = 'GLB siap';
    setTimeout(() => {
      glbBtn.textContent = original;
    }, 1600);
  } catch (err) {
    console.error(err);
    glbBtn.textContent = 'Gagal — coba lagi';
    setTimeout(() => (glbBtn.textContent = original), 2200);
  } finally {
    glbBtn.disabled = false;
  }
});

const stlBtn = document.getElementById('btn-stl');
stlBtn.addEventListener('click', () => {
  if (stlBtn.disabled) return;
  stlBtn.disabled = true;
  const original = stlBtn.textContent;
  stlBtn.textContent = 'Menyiapkan…';
  try {
    const data = exportSTL({ printReady: true });
    const blob = new Blob([data], { type: 'model/stl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'otm-unibody-casing-print-ready.stl';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    stlBtn.textContent = 'STL siap';
    setTimeout(() => {
      stlBtn.textContent = original;
    }, 1600);
  } catch (err) {
    console.error(err);
    stlBtn.textContent = 'Gagal — coba lagi';
    setTimeout(() => (stlBtn.textContent = original), 2200);
  } finally {
    stlBtn.disabled = false;
  }
});

/* ------------------------------------------------------------------ */
/*  Resize + render loop                                               */
/* ------------------------------------------------------------------ */
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  const small = window.matchMedia('(max-width: 880px)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.7 : 2));

  // Keep the same framing when the viewport aspect changes (mobile URL bar,
  // window resize) instead of letting the model clip at the edges.
  if (state.view && state.fitAtApply && !state.tween) {
    const v = VIEWS[state.view];
    const next = distanceFor(v);
    const scale = next / state.fitAtApply;
    state.fitAtApply = next;
    const offset = camera.position.clone().sub(controls.target);
    const d = THREE.MathUtils.clamp(
      offset.length() * scale,
      controls.minDistance,
      controls.maxDistance
    );
    camera.position.copy(controls.target).add(offset.normalize().multiplyScalar(d));
    controls.update();
  }
}
window.addEventListener('resize', onResize);

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(50, now - last);
  last = now;

  if (state.tween) {
    const t = Math.min(1, (now - state.tween.start) / state.tween.duration);
    const e = easeInOutCubic(t);
    camera.position.lerpVectors(state.tween.fromPos, state.tween.toPos, e);
    controls.target.lerpVectors(state.tween.fromTarget, state.tween.toTarget, e);
    if (t >= 1) {
      state.tween = null;
      controls.enabled = true;
      controls.autoRotate = state.turntable && !SHOT;
    }
  }

  controls.update();

  // The flat floor + shadow setup reads best from eye level; from directly
  // above it is hidden so the top silhouette stays clean against the backdrop.
  const camDist = camera.position.distanceTo(controls.target) || 1;
  const elevation = (camera.position.y - controls.target.y) / camDist;
  const topDown = elevation > 0.78;
  floor.visible = !topDown;
  contactShadow.visible = !topDown;

  updateAnnotations();
  renderer.render(scene, camera);
});

/* ------------------------------------------------------------------ */
/*  Go                                                                 */
/* ------------------------------------------------------------------ */
build().catch((err) => {
  console.error(err);
  const loader = document.getElementById('loader');
  if (loader) loader.remove();
  const fatal = document.getElementById('fatal');
  const msg = document.getElementById('fatal-msg');
  if (fatal) fatal.hidden = false;
  if (msg) msg.textContent = err && err.message ? err.message : String(err);
});
