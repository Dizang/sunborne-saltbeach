'use strict';
/* Sunborne — Salt Beach. WebGL2, no dependencies. */

// ---------------------------------------------------------------- math
const M4 = {
  ident: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
    }
    return o;
  },
  persp(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy/2), nf = 1/(near-far), o = new Float32Array(16);
    o[0]=f/aspect; o[5]=f; o[10]=(far+near)*nf; o[11]=-1; o[14]=2*far*near*nf;
    return o;
  },
  lookAt(eye, center, up) {
    let zx=eye[0]-center[0], zy=eye[1]-center[1], zz=eye[2]-center[2];
    let l=Math.hypot(zx,zy,zz)||1; zx/=l; zy/=l; zz/=l;
    let xx=up[1]*zz-up[2]*zy, xy=up[2]*zx-up[0]*zz, xz=up[0]*zy-up[1]*zx;
    l=Math.hypot(xx,xy,xz)||1; xx/=l; xy/=l; xz/=l;
    const yx=zy*xz-zz*xy, yy=zz*xx-zx*xz, yz=zx*xy-zy*xx;
    return new Float32Array([
      xx,yx,zx,0, xy,yy,zy,0, xz,yz,zz,0,
      -(xx*eye[0]+xy*eye[1]+xz*eye[2]),
      -(yx*eye[0]+yy*eye[1]+yz*eye[2]),
      -(zx*eye[0]+zy*eye[1]+zz*eye[2]), 1
    ]);
  },
  trans(x,y,z) { const o=M4.ident(); o[12]=x; o[13]=y; o[14]=z; return o; },
  scale(x,y,z) { const o=M4.ident(); o[0]=x; o[5]=y; o[10]=z; return o; },
  rotY(a) { const c=Math.cos(a), s=Math.sin(a), o=M4.ident(); o[0]=c; o[2]=-s; o[8]=s; o[10]=c; return o; },
  rotX(a) { const c=Math.cos(a), s=Math.sin(a), o=M4.ident(); o[5]=c; o[6]=s; o[9]=-s; o[10]=c; return o; },
  rotZ(a) { const c=Math.cos(a), s=Math.sin(a), o=M4.ident(); o[0]=c; o[1]=s; o[4]=-s; o[5]=c; return o; }
};

// ---------------------------------------------------------------- world shape
const SEA_LEVEL = 0;
const HALF = 120;               // world half-size in metres

function groundHeight(x, z) {
  const u = (x + HALF) / (HALF * 2);
  const coast = (u - 0.34) * 55;
  const dunes = Math.sin(x*0.07)*3.4 + Math.sin(z*0.05+1.3)*3.9 + Math.sin((x+z)*0.021)*6.2
              + Math.sin(x*0.19+z*0.13)*0.7;
  if (coast <= 0) return -3.2 + coast*0.25;
  return coast + dunes * Math.min(1, coast/7);
}

// ---------------------------------------------------------------- gl setup
const canvas = document.getElementById('view');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
if (!gl) { document.body.innerHTML = '<p style="padding:24px">This device does not support WebGL2.</p>'; throw new Error('no webgl2'); }

const VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel; uniform vec3 uTint;
out vec3 vCol; out vec3 vNrm; out float vFog;
uniform vec3 uCam;
void main(){
  vec4 wp = uModel * vec4(aPos,1.0);
  vNrm = mat3(uModel) * aNrm;
  vCol = aCol * uTint;
  vFog = length(wp.xyz - uCam);
  gl_Position = uMVP * vec4(aPos,1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vCol; in vec3 vNrm; in float vFog;
uniform vec3 uSun; uniform vec3 uFogCol;
out vec4 frag;
void main(){
  vec3 n = normalize(vNrm);
  float d = max(dot(n, uSun), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 col = vCol * (0.55 + 0.62*d) + vec3(0.05,0.08,0.10) * sky;
  float f = clamp((vFog - 165.0) / 330.0, 0.0, 1.0);
  frag = vec4(mix(col, uFogCol, f), 1.0);
}`;

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);

const loc = {
  aPos: gl.getAttribLocation(prog, 'aPos'),
  aNrm: gl.getAttribLocation(prog, 'aNrm'),
  aCol: gl.getAttribLocation(prog, 'aCol'),
  uMVP: gl.getUniformLocation(prog, 'uMVP'),
  uModel: gl.getUniformLocation(prog, 'uModel'),
  uTint: gl.getUniformLocation(prog, 'uTint'),
  uSun: gl.getUniformLocation(prog, 'uSun'),
  uFogCol: gl.getUniformLocation(prog, 'uFogCol'),
  uCam: gl.getUniformLocation(prog, 'uCam')
};
gl.uniform3f(loc.uSun, -0.42, 0.82, 0.38);
gl.uniform3f(loc.uFogCol, 0.84, 0.86, 0.82);
// --- sky gradient (drawn full-screen behind everything)
const SKY_VS = `#version 300 es
in vec2 aClip; out vec2 vUv;
void main(){ vUv = aClip*0.5+0.5; gl_Position = vec4(aClip,0.0,1.0); }`;
const SKY_FS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 frag;
void main(){
  vec3 low  = vec3(0.84,0.86,0.82);
  vec3 mid  = vec3(0.52,0.74,0.82);
  vec3 high = vec3(0.18,0.42,0.60);
  float t = vUv.y;
  vec3 col = t < 0.5 ? mix(low, mid, t*2.0) : mix(mid, high, (t-0.5)*2.0);
  frag = vec4(col, 1.0);
}`;
const skyProg = gl.createProgram();
gl.attachShader(skyProg, compile(gl.VERTEX_SHADER, SKY_VS));
gl.attachShader(skyProg, compile(gl.FRAGMENT_SHADER, SKY_FS));
gl.linkProgram(skyProg);
const skyBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
const skyVao = gl.createVertexArray();
gl.bindVertexArray(skyVao);
gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.bindVertexArray(null);

gl.enable(gl.DEPTH_TEST);
gl.enable(gl.CULL_FACE);

// ---------------------------------------------------------------- mesh helper
function makeMesh(pos, nrm, col, idx) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const put = (data, locn, size) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(locn);
    gl.vertexAttribPointer(locn, size, gl.FLOAT, false, 0, 0);
  };
  put(pos, loc.aPos, 3); put(nrm, loc.aNrm, 3); put(col, loc.aCol, 3);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: idx.length, mode: gl.TRIANGLES };
}

function boxMesh(r, g, b) {
  const p = [], n = [], c = [], i = [];
  const faces = [
    [[1,0,0], [[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5],[.5,-.5,.5]]],
    [[-1,0,0],[[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5],[-.5,-.5,-.5]]],
    [[0,1,0], [[-.5,.5,-.5],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5]]],
    [[0,-1,0],[[-.5,-.5,.5],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5]]],
    [[0,0,1], [[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]],
    [[0,0,-1],[[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]]]
  ];
  for (const [nn, vs] of faces) {
    const base = p.length/3;
    for (const v of vs) { p.push(...v); n.push(...nn); c.push(r,g,b); }
    i.push(base, base+1, base+2, base, base+2, base+3);
  }
  return makeMesh(p, n, c, i);
}

function sphereMesh(r, g, b, seg = 12) {
  const p = [], n = [], c = [], i = [];
  for (let y = 0; y <= seg; y++) {
    const v = y/seg, th = v*Math.PI;
    for (let x = 0; x <= seg; x++) {
      const u = x/seg, ph = u*Math.PI*2;
      const nx = Math.sin(th)*Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th)*Math.sin(ph);
      p.push(nx*0.5, ny*0.5, nz*0.5); n.push(nx,ny,nz); c.push(r,g,b);
    }
  }
  for (let y = 0; y < seg; y++) for (let x = 0; x < seg; x++) {
    const a = y*(seg+1)+x, bb = a+seg+1;
    i.push(a,bb,a+1, a+1,bb,bb+1);
  }
  return makeMesh(p, n, c, i);
}

function cylMesh(r, g, b, seg = 10) {
  const p = [], n = [], c = [], i = [];
  for (let k = 0; k < 2; k++) {
    const y = k ? 0.5 : -0.5;
    for (let s = 0; s <= seg; s++) {
      const a = s/seg*Math.PI*2, cx = Math.cos(a), cz = Math.sin(a);
      p.push(cx*0.5, y, cz*0.5); n.push(cx,0,cz); c.push(r,g,b);
    }
  }
  for (let s = 0; s < seg; s++) {
    const a = s, b2 = s+seg+1;
    i.push(a,b2,a+1, a+1,b2,b2+1);
  }
  // caps
  for (let k = 0; k < 2; k++) {
    const y = k ? 0.5 : -0.5, base = p.length/3;
    p.push(0,y,0); n.push(0,k?1:-1,0); c.push(r,g,b);
    for (let s = 0; s <= seg; s++) {
      const a = s/seg*Math.PI*2;
      p.push(Math.cos(a)*0.5, y, Math.sin(a)*0.5); n.push(0,k?1:-1,0); c.push(r,g,b);
    }
    for (let s = 0; s < seg; s++) {
      if (k) i.push(base, base+1+s, base+2+s);
      else i.push(base, base+2+s, base+1+s);
    }
  }
  return makeMesh(p, n, c, i);
}

function icoMesh(r, g, b) {
  const t = (1+Math.sqrt(5))/2;
  const v = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
  const f = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
             [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  const p = [], n = [], c = [], idx = [];
  for (const vv of v) { const l = Math.hypot(...vv); p.push(vv[0]/l*0.5, vv[1]/l*0.5, vv[2]/l*0.5); n.push(vv[0]/l, vv[1]/l, vv[2]/l); c.push(r,g,b); }
  for (const ff of f) idx.push(ff[0], ff[1], ff[2]);
  return makeMesh(p, n, c, idx);
}

// ---------------------------------------------------------------- terrain
function buildTerrain(N = 128) {
  const p = [], n = [], c = [], idx = [];
  const step = (HALF*2)/N;
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= N; j++) {
      const x = -HALF + j*step, z = -HALF + i*step;
      const y = groundHeight(x, z);
      p.push(x, y, z);
      // finite-difference normal
      const e = 0.6;
      const hx = groundHeight(x+e, z) - groundHeight(x-e, z);
      const hz = groundHeight(x, z+e) - groundHeight(x, z-e);
      const nx = -hx/(2*e), nz = -hz/(2*e), ny = 1;
      const l = Math.hypot(nx, ny, nz);
      n.push(nx/l, ny/l, nz/l);
      // colour: wet sand at the waterline, dry sand above, pale dunes high
      const wet = Math.max(0, Math.min(1, 1 - (y - SEA_LEVEL) / 1.4));
      const high = Math.max(0, Math.min(1, (y - 6) / 18));
      const grain = Math.sin(x*0.9 + Math.sin(z*0.7)) * 0.5 + Math.sin(z*1.9 + x*0.3) * 0.5;
      const patch = Math.sin(x*0.13 + 1.7) * Math.sin(z*0.11) * 0.5 + 0.5;
      const r0 = 0.70 + 0.04*grain - 0.13*wet + 0.03*high - 0.04*patch;
      const g0 = 0.55 + 0.04*grain - 0.12*wet + 0.04*high - 0.03*patch;
      const b0 = 0.34 + 0.03*grain - 0.08*wet + 0.07*high + 0.01*patch;
      c.push(r0, g0, b0);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const a = i*(N+1)+j, b = a+1, d = a+N+1, e2 = d+1;
    idx.push(a, d, b, b, d, e2);
  }
  return makeMesh(p, n, c, idx);
}

const MESH = {
  terrain: buildTerrain(128),
  sea: null,
  cube: boxMesh(1,1,1),
  sphere: sphereMesh(1,1,1,14),
  cyl: cylMesh(1,1,1,12),
  ico: icoMesh(1,1,1),
  rock: icoMesh(0.36,0.33,0.30),
  trunk: cylMesh(0.34,0.26,0.18),
  frond: boxMesh(0.18,0.44,0.24),
  shell: icoMesh(0.98,0.90,0.82),
  bottle: cylMesh(0.32,0.72,0.68),
  glyph: boxMesh(0.85,0.78,0.62),
  gate: boxMesh(0.42,0.30,0.20)
};

// sea: big flat quad with a gentle wave in the vertex stage is overkill — static plane, tinted
(function buildSea(){
  const s = 600, y = SEA_LEVEL;
  const p = [-s,y,-s,  s,y,-s,  s,y,s,  -s,y,s];
  const n = [0,1,0, 0,1,0, 0,1,0, 0,1,0];
  const c = [0.10,0.46,0.55,  0.10,0.46,0.55,  0.07,0.36,0.46,  0.07,0.36,0.46];
  MESH.sea = makeMesh(p, n, c, [0,2,1, 0,3,2]);
})();

// ---------------------------------------------------------------- entities
const state = {
  player: { x: -22, z: 8, y: 0, yaw: Math.PI*0.5, speed: 0 },
  cam: { yaw: Math.PI*0.5, pitch: 0.34, dist: 6.6 },
  coin: 0, water: 100, secrets: 0, found: [], gateOpen: false,
  time: 0, started: false, walked: 0
};

const pickups = [
  { id:'shell1', kind:'shell', x:-14, z:-6, label:'Cowrie shell', coin:8, taken:false },
  { id:'shell2', kind:'shell', x:2,   z:-22, label:'Cowrie shell', coin:10, taken:false },
  { id:'shell3', kind:'shell', x:24,  z:12,  label:'Cowrie shell', coin:9, taken:false },
  { id:'amber',  kind:'shell', x:44,  z:-30, label:'Amber bead', coin:34, taken:false },
  { id:'shell5', kind:'shell', x:66,  z:6,   label:'Cowrie shell', coin:12, taken:false },
  { id:'bottle', kind:'secret', x:-30, z:-44, label:'Bottle message',
    log:'A bottle, corked with wax. The paper inside reads: "The tide keeps what the land forgets. Look where the stones lean west."', taken:false },
  { id:'glyph',  kind:'secret', x:58, z:46, label:'Marked stone',
    log:'A stone carved with a ring-staff, the same mark you carry. Beneath it, scratched: "Dune Pass opens to those who read both marks."', taken:false }
];

const rocks = [];
(function scatter(){
  let seed = 7;
  const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = -40 + rnd()*150, z = -100 + rnd()*200;
    const y = groundHeight(x,z);
    if (y < 0.4) continue;
    const s = 0.4 + rnd()*1.5;
    rocks.push({ x, y: y + s*0.12, z, s, ry: rnd()*6.28 });
  }
})();

const palms = [
  { x: 18, z: 52, h: 7.5 }, { x: 70, z: -52, h: 6.8 }, { x: 96, z: 30, h: 8.2 },
  { x: -6, z: 74, h: 6.2 }
];

const gate = { x: 104, z: -4 };

const driftwood = [
  { x: -24, z: 26, len: 3.4, ry: 0.4 }, { x: 34, z: -58, len: 4.2, ry: 2.1 },
  { x: 12, z: 64, len: 2.8, ry: 1.2 }
];
const pools = [{ x: -30, z: 44, r: 3.2 }, { x: 52, z: -16, r: 2.4 }];
const headland = [{ x: 92, z: -86, s: 13 }, { x: 104, z: -72, s: 9 }, { x: 80, z: -96, s: 7 }];

// ---------------------------------------------------------------- input
const keys = new Set();
const input = { mx: 0, my: 0, wantInteract: false };
addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'KeyE' || e.code === 'Space') input.wantInteract = true;
  if (e.code === 'Escape') closeLog();
});
addEventListener('keyup', e => keys.delete(e.code));

// look drag (mouse + touch on the right half handled by #look)
let dragging = false, lastX = 0, lastY = 0;
const lookEl = document.getElementById('look');
function beginLook(x, y) { dragging = true; lastX = x; lastY = y; }
function moveLook(x, y) {
  if (!dragging) return;
  state.cam.yaw -= (x - lastX) * 0.0055;
  state.cam.pitch = Math.max(-0.15, Math.min(0.85, state.cam.pitch + (y - lastY) * 0.004));
  lastX = x; lastY = y;
}
function endLook() { dragging = false; }

canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  beginLook(e.clientX, e.clientY);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => moveLook(e.clientX, e.clientY));
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

lookEl.addEventListener('pointerdown', e => { beginLook(e.clientX, e.clientY); lookEl.setPointerCapture(e.pointerId); });
lookEl.addEventListener('pointermove', e => moveLook(e.clientX, e.clientY));
lookEl.addEventListener('pointerup', endLook);
lookEl.addEventListener('pointercancel', endLook);

// virtual stick
const stickEl = document.getElementById('stick'), nubEl = document.getElementById('nub');
let stickId = null;
function stickMove(e) {
  const r = stickEl.getBoundingClientRect();
  const cx = r.left + r.width/2, cy = r.top + r.height/2;
  let dx = (e.clientX - cx) / (r.width/2), dy = (e.clientY - cy) / (r.height/2);
  const l = Math.hypot(dx, dy);
  if (l > 1) { dx /= l; dy /= l; }
  input.mx = dx; input.my = dy;
  nubEl.style.transform = `translate(${dx*34}px, ${dy*34}px)`;
}
stickEl.addEventListener('pointerdown', e => { stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId); stickMove(e); });
stickEl.addEventListener('pointermove', e => { if (stickId === e.pointerId) stickMove(e); });
const stickEnd = e => { if (stickId === e.pointerId) { stickId = null; input.mx = input.my = 0; nubEl.style.transform = ''; } };
stickEl.addEventListener('pointerup', stickEnd);
stickEl.addEventListener('pointercancel', stickEnd);

document.getElementById('act').addEventListener('click', () => { input.wantInteract = true; });

// ---------------------------------------------------------------- HUD
const el = {
  coin: document.getElementById('coin'),
  water: document.getElementById('waterbar'),
  secrets: document.getElementById('secrets'),
  prompt: document.getElementById('prompt'),
  promptText: document.getElementById('prompt-text'),
  tip: document.getElementById('tip'),
  log: document.getElementById('log'),
  logList: document.getElementById('log-list'),
  banner: document.getElementById('banner'),
  act: document.getElementById('act')
};
document.getElementById('logbtn').addEventListener('click', openLog);
document.getElementById('logclose').addEventListener('click', closeLog);
function openLog() {
  el.logList.innerHTML = '';
  if (!state.found.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Nothing written yet. The beach has its own memory — find it.';
    el.logList.appendChild(li);
  } else {
    for (const f of state.found) {
      const li = document.createElement('li');
      const b = document.createElement('b'); b.textContent = f.label;
      const s = document.createElement('span'); s.textContent = f.log;
      li.append(b, s); el.logList.appendChild(li);
    }
  }
  if (state.found.length) {
    const reset = document.createElement('button');
    reset.textContent = 'Start over';
    reset.style.marginTop = '6px';
    reset.addEventListener('click', () => {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      location.reload();
    });
    el.log.appendChild(reset);
  }
  el.log.hidden = false;
}
function closeLog() { el.log.hidden = true; }

function showBanner(title, body, ms = 4200) {
  el.banner.innerHTML = '';
  const b = document.createElement('b'); b.textContent = title;
  const s = document.createElement('span'); s.textContent = body;
  el.banner.append(b, s);
  el.banner.hidden = false;
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => { el.banner.hidden = true; }, ms);
}

// ---------------------------------------------------------------- save
const SAVE_KEY = 'sunborne.saltbeach.v1';
function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      coin: state.coin, secrets: state.secrets, gate: state.gateOpen,
      found: state.found, taken: pickups.filter(p => p.taken).map(p => p.id),
      x: state.player.x, z: state.player.z
    }));
  } catch (e) { /* private mode: play without saving */ }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    state.coin = s.coin || 0;
    state.secrets = s.secrets || 0;
    state.gateOpen = !!s.gate;
    state.found = s.found || [];
    for (const id of (s.taken || [])) {
      const pk = pickups.find(p => p.id === id);
      if (pk) pk.taken = true;
    }
    if (typeof s.x === 'number') { state.player.x = s.x; state.player.z = s.z; }
    el.coin.textContent = state.coin;
    el.secrets.textContent = state.secrets + '/2';
    return true;
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- loop
const playerPos = [state.player.x, 0, state.player.z];
let near = null;
let last = performance.now();
let walkPhase = 0;

function collect(item) {
  item.taken = true;
  if (item.kind === 'secret') {
    state.secrets++;
    state.found.push({ label: item.label, log: item.log });
    showBanner('Secret found', item.label);
    if (state.secrets >= 2 && !state.gateOpen) {
      state.gateOpen = true;
      setTimeout(() => showBanner('Route unlocked', 'Dune Pass — the way inland is open.', 5200), 900);
    }
  } else {
    state.coin += item.coin;
    el.coin.textContent = state.coin;
    showBanner('Found', `${item.label} · +${item.coin} coin`, 2200);
  }
  el.secrets.textContent = `${state.secrets}/2`;
  saveGame();
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;

  // ---- input to movement
  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  ix += input.mx; iz -= input.my;
  const l = Math.hypot(ix, iz);
  if (l > 1) { ix /= l; iz /= l; }

  const thirst = state.water <= 0 ? 0.55 : 1;
  const speed = 3.4 * thirst;
  const cyaw = state.cam.yaw;
  const fx = Math.sin(cyaw), fz = Math.cos(cyaw);
  const wx = (fx * iz + fz * ix) * speed * dt;
  const wz = (fz * iz - fx * ix) * speed * dt;

  const moving = (Math.abs(wx) + Math.abs(wz)) > 1e-4;
  if (moving) {
    state.player.x = Math.max(-HALF+3, Math.min(HALF-3, state.player.x + wx));
    state.player.z = Math.max(-HALF+3, Math.min(HALF-3, state.player.z + wz));
    state.walked += Math.hypot(wx, wz);
    state.water = Math.max(0, state.water - dt * 0.42);
    walkPhase += dt * 8.5;
    // face travel direction
    const want = Math.atan2(wx, wz);
    let d = want - state.player.yaw;
    while (d > Math.PI) d -= Math.PI*2;
    while (d < -Math.PI) d += Math.PI*2;
    state.player.yaw += d * Math.min(1, dt*10);
  } else {
    state.water = Math.max(0, state.water - dt * 0.05);
  }
  if (state.water <= 0 && !tick._warned) { tick._warned = true; showBanner('Water gone', 'You are moving slowly. Find a market.'); }
  el.water.style.width = state.water + '%';

  const gh = groundHeight(state.player.x, state.player.z);
  playerPos[0] = state.player.x;
  playerPos[1] = Math.max(gh, SEA_LEVEL - 0.6);
  playerPos[2] = state.player.z;

  // ---- nearest pickup
  near = null;
  let bestD = 3.0;
  for (const p of pickups) {
    if (p.taken) continue;
    const d = Math.hypot(p.x - state.player.x, p.z - state.player.z);
    if (d < bestD) { bestD = d; near = p; }
  }
  if (near) {
    el.prompt.hidden = false;
    el.promptText.textContent = (near.kind === 'secret' ? 'Examine ' : 'Collect ') + near.label;
    el.act.classList.add('ready');
  } else {
    el.prompt.hidden = true;
    el.act.classList.remove('ready');
  }
  if (input.wantInteract) {
    input.wantInteract = false;
    if (near) { collect(near); near = null; el.prompt.hidden = true; }
    else if (state.gateOpen && Math.hypot(gate.x - state.player.x, gate.z - state.player.z) < 4.5) {
      showBanner('Dune Pass', 'Opens in the next build.', 3200);
    }
  }
  if (state.walked > 12) el.tip.classList.add('gone');

  draw();
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- draw
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.floor(canvas.clientWidth * dpr), h = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
}
addEventListener('resize', resize);

function drawMesh(mesh, model, tint) {
  const mvp = M4.mul(VP, model);
  gl.uniformMatrix4fv(loc.uMVP, false, mvp);
  gl.uniformMatrix4fv(loc.uModel, false, model);
  gl.uniform3f(loc.uTint, tint[0], tint[1], tint[2]);
  gl.bindVertexArray(mesh.vao);
  gl.drawElements(mesh.mode, mesh.count, gl.UNSIGNED_INT, 0);
}

let VP = M4.ident();

function draw() {
  resize();
  gl.clearColor(0.78, 0.87, 0.87, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(skyProg);
  gl.bindVertexArray(skyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(prog);

  const p = playerPos;
  const cp = [
    p[0] - Math.sin(state.cam.yaw) * Math.cos(state.cam.pitch) * state.cam.dist,
    p[1] + 1.45 + Math.sin(state.cam.pitch) * state.cam.dist,
    p[2] - Math.cos(state.cam.yaw) * Math.cos(state.cam.pitch) * state.cam.dist
  ];
  const groundCam = groundHeight(cp[0], cp[2]) + 0.7;
  if (cp[1] < groundCam) cp[1] = groundCam;

  const proj = M4.persp(1.06, canvas.width / canvas.height, 0.1, 500);
  const view = M4.lookAt(cp, [p[0], p[1] + 2.05, p[2]], [0,1,0]);
  VP = M4.mul(proj, view);
  gl.uniform3f(loc.uCam, cp[0], cp[1], cp[2]);

  // sea first (large, under everything)
  drawMesh(MESH.sea, M4.trans(0, SEA_LEVEL, 0), [1,1,1]);
  // terrain
  drawMesh(MESH.terrain, M4.ident(), [1,1,1]);

  // scatter
  for (const r of rocks) {
    const m = M4.mul(M4.trans(r.x, r.y, r.z), M4.mul(M4.rotY(r.ry), M4.scale(r.s*2.0, r.s*1.4, r.s*1.8)));
    drawMesh(MESH.rock, m, [1,1,1]);
  }
  for (const d of driftwood) {
    const gy = groundHeight(d.x, d.z);
    drawMesh(MESH.cyl, M4.mul(M4.trans(d.x, gy + 0.22, d.z), M4.mul(M4.rotY(d.ry), M4.mul(M4.rotZ(1.57), M4.scale(0.34, d.len, 0.34)))), [0.62,0.55,0.46]);
  }
  for (const pl of pools) {
    const gy = groundHeight(pl.x, pl.z);
    drawMesh(MESH.cyl, M4.mul(M4.trans(pl.x, gy + 0.04, pl.z), M4.scale(pl.r * 2, 0.04, pl.r * 2)), [0.55,0.86,0.9]);
  }
  for (const h of headland) {
    const gy = groundHeight(h.x, h.z);
    drawMesh(MESH.rock, M4.mul(M4.trans(h.x, gy + h.s * 0.4, h.z), M4.mul(M4.rotY(h.x), M4.scale(h.s, h.s * 0.85, h.s * 0.9))), [0.72,0.68,0.62]);
  }
  for (const t of palms) {
    const gy = groundHeight(t.x, t.z);
    drawMesh(MESH.trunk, M4.mul(M4.trans(t.x, gy + t.h/2, t.z), M4.scale(0.45, t.h, 0.45)), [1,1,1]);
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2;
      const m = M4.mul(M4.trans(t.x + Math.sin(a)*1.5, gy + t.h, t.z + Math.cos(a)*1.5),
                       M4.mul(M4.rotY(a), M4.mul(M4.rotZ(-0.35), M4.scale(3.2, 0.16, 0.7))));
      drawMesh(MESH.frond, m, [1,1,1]);
    }
  }

  // pickups
  const bob = Math.sin(state.time*2.2) * 0.09;
  for (const pk of pickups) {
    if (pk.taken) continue;
    const gy = groundHeight(pk.x, pk.z);
    if (pk.kind === 'secret') {
      if (pk.id === 'bottle') {
        drawMesh(MESH.bottle, M4.mul(M4.trans(pk.x, gy+0.22+bob*0.6, pk.z), M4.mul(M4.rotZ(1.35), M4.scale(0.16,0.5,0.16))), [1,1,1]);
      } else {
        drawMesh(MESH.glyph, M4.mul(M4.trans(pk.x, gy+0.45, pk.z), M4.mul(M4.rotY(0.4), M4.scale(0.8,1.1,0.35))), [1,1,1]);
      }
      // halo
      drawMesh(MESH.sphere, M4.mul(M4.trans(pk.x, gy+0.8, pk.z), M4.scale(0.62,0.62,0.62)), [3.2,2.7,1.6]);
    } else {
      drawMesh(MESH.shell, M4.mul(M4.trans(pk.x, gy+0.2+bob, pk.z), M4.scale(0.4,0.3,0.4)), [2.2,1.9,1.5]);
    }
  }

  // gate
  if (!state.gateOpen) {
    const gy = groundHeight(gate.x, gate.z);
    for (let k = 0; k < 6; k++) {
      drawMesh(MESH.gate, M4.trans(gate.x, gy + 0.9 + k*0.62, gate.z + (k%2)*0.14), [1,1,1]);
    }
  } else {
    const gy = groundHeight(gate.x, gate.z);
    drawMesh(MESH.glyph, M4.mul(M4.trans(gate.x, gy+1.2, gate.z), M4.scale(0.25,2.4,0.25)), [1,1,1]);
  }

  drawPlayer();

  // blob shadow
  const gsy = groundHeight(p[0], p[2]) + 0.03;
  drawMesh(MESH.sphere, M4.mul(M4.trans(p[0], gsy, p[2]), M4.scale(1.0,0.06,1.0)), [0.18,0.16,0.14]);

  gl.bindVertexArray(null);
}

function drawPlayer() {
  const p = playerPos, yaw = state.player.yaw;
  const swing = Math.sin(walkPhase) * 0.45 * (Math.abs(state.player.speed) > 0 ? 1 : 0.4);
  const root = M4.mul(M4.trans(p[0], p[1], p[2]), M4.rotY(yaw));
  const skin = [0.55, 0.36, 0.24], cloth = [0.78, 0.30, 0.22], wrap = [0.86, 0.72, 0.42], dark = [0.20,0.16,0.14];

  // legs
  for (const s of [-1, 1]) {
    const m = M4.mul(root, M4.mul(M4.trans(s*0.16, 0.42 + Math.sin(walkPhase + (s>0?0:Math.PI))*0.05, 0),
              M4.mul(M4.rotX(swing*s), M4.scale(0.18, 0.84, 0.2))));
    drawMesh(MESH.cube, m, dark);
  }
  // torso
  drawMesh(MESH.cube, M4.mul(root, M4.mul(M4.trans(0, 1.16, 0), M4.scale(0.52, 0.78, 0.3))), cloth);
  // wrap skirt
  drawMesh(MESH.cyl, M4.mul(root, M4.mul(M4.trans(0, 0.78, 0), M4.scale(0.62, 0.42, 0.56))), wrap);
  // arms
  for (const s of [-1, 1]) {
    const m = M4.mul(root, M4.mul(M4.trans(s*0.34, 1.2, 0), M4.mul(M4.rotX(-swing*s*0.7), M4.scale(0.14, 0.66, 0.14))));
    drawMesh(MESH.cube, m, skin);
  }
  // head
  drawMesh(MESH.sphere, M4.mul(root, M4.mul(M4.trans(0, 1.72, 0), M4.scale(0.34, 0.38, 0.34))), skin);
  // head wrap
  drawMesh(MESH.cyl, M4.mul(root, M4.mul(M4.trans(0, 1.86, 0), M4.scale(0.38, 0.18, 0.38))), wrap);
  // ring-staff in the right hand
  drawMesh(MESH.cyl, M4.mul(root, M4.mul(M4.trans(0.44, 1.05, 0.06), M4.mul(M4.rotZ(0.06), M4.scale(0.05, 2.0, 0.05)))), [0.52,0.38,0.2]);
  drawMesh(MESH.cyl, M4.mul(root, M4.mul(M4.trans(0.47, 2.02, 0.06), M4.scale(0.24, 0.05, 0.24))), [0.72,0.58,0.28]);
}

loadGame();
resize();
requestAnimationFrame(tick);

// ---------------------------------------------------------------- test hooks
window.__game = {
  state, pickups, collect, groundHeight,
  teleport(x, z) { state.player.x = x; state.player.z = z; },
  openGate() { state.gateOpen = true; }
};
