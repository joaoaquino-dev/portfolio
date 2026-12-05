/* =====================================================================
   João Aquino — Portfólio 3D · motor do mundo (Three.js + GLSL à mão)
   Usado pelo site (index.html, câmera guiada por scroll) e pelo reel
   (reel.html, câmera guiada por tempo). Sem addons: bloom, aberração
   cromática, grão e letterbox são passes próprios.
   ===================================================================== */
(function () {
  const T = THREE;

  const C = {
    accent: new T.Color('#2b2bff'),
    accentHot: new T.Color(0.32, 0.36, 3.2),     // azul HDR (estoura no bloom)
    signal: new T.Color('#ff5b2e'),
    signalHot: new T.Color(3.0, 0.75, 0.22),     // laranja HDR
    fog: new T.Color('#06070e'),
    paper: '#f3f2ee',
  };

  // ---------- Projetos (pôsteres dos monólitos) ----------
  const PROJECTS = [
    { n: '01', name: 'Pellum', kind: 'SaaS · multi-tenant', tagline: 'Gestão completa para clínicas de estética', tags: ['Supabase', 'RLS', 'RPCs', 'PostgreSQL'], color: '#d9a273', motif: 'agenda' },
    { n: '02', name: 'Studio Dinha', kind: 'Produção · cliente real', tagline: 'Agendamento online com sinal via Pix', tags: ['React 19', 'TypeScript', 'Pix BR Code'], color: '#ff6f9f', motif: 'pix' },
    { n: '03', name: 'Soma', kind: 'Finanças · IA', tagline: 'Finanças pessoais que leem fatura por foto', tags: ['React', 'Gemini API', 'Edge Functions'], color: '#9cdb72', motif: 'chart' },
    { n: '04', name: 'Aquino Code', kind: 'Desktop · IA local', tagline: 'Claude + Gemini num app local em Node puro', tags: ['Node.js', 'SQLite', 'CDP · MCP'], color: '#6f7bff', motif: 'terminal' },
  ];

  const STACK = ['Java 21', 'Spring Boot 3', 'Spring Security', 'JPA · Hibernate', 'PostgreSQL', 'Flyway', 'JUnit 5', 'React', 'TypeScript', 'Node.js', 'Docker', 'GitHub Actions', 'Supabase', 'Tailwind', 'REST · OpenAPI', 'Git'];

  const LAYERS = [
    { id: 'l0', t: 'SPA · React + TypeScript', c: '#6f7bff' },
    { id: 'l1', t: 'API REST versionada · OpenAPI', c: '#8b93ff' },
    { id: 'l2', t: 'Spring Security · JWT httpOnly · RBAC', c: '#ff8a5c' },
    { id: 'l3', t: 'Regras de negócio · Java 21', c: '#b3b8ff' },
    { id: 'l4', t: 'PostgreSQL 16 · Flyway · Auditoria imutável', c: '#ff5b2e' },
  ];

  // ---------- Câmera: estações (uma por seção) ----------
  // pos/look em unidades do mundo; shift = deslocamento horizontal do quadro (NDC) no layout largo
  const STATIONS = [
    { id: 'hero',    pos: [0, 9.6, 33],    look: [0, 10, 6],     fov: 42, tfov: 62, shift: 0.42 },
    { id: 'sobre',   pos: [-7, 2.6, -6],   look: [5, 7.5, -48],  fov: 50, tfov: 70, shift: 0.0 },
    { id: 'inss',    pos: [15, 9.5, -40], tpos: [12, 14, -30],  look: [0, 7, -62],    fov: 46, tfov: 70, shift: 0.38 },
    { id: 'p1',      pos: [-3, 4.4, -80],  look: [6, 6.2, -96],  fov: 44, tfov: 66, shift: 0.34 },
    { id: 'p2',      pos: [3, 4.4, -110],  look: [-6, 6.2, -126], fov: 44, tfov: 66, shift: 0.34 },
    { id: 'p3',      pos: [-3, 4.4, -140], look: [6, 6.2, -156], fov: 44, tfov: 66, shift: 0.34 },
    { id: 'p4',      pos: [3, 4.4, -170],  look: [-6, 6.2, -186], fov: 44, tfov: 66, shift: 0.34 },
    { id: 'stack',   pos: [5, 13.5, -199], tpos: [6, 15, -193],   look: [0, 10, -228],  fov: 52, tfov: 76, shift: 0.3 },
    { id: 'contato', pos: [0, 46, -150],   look: [0, 12, -300],  fov: 46, tfov: 68, shift: 0.0 },
  ];
  const MONO = [
    { x: 6, z: -96, side: 1 },
    { x: -6, z: -126, side: -1 },
    { x: 6, z: -156, side: 1 },
    { x: -6, z: -186, side: -1 },
  ];
  const CORE_POS = new T.Vector3(0, 10, 6);
  const STACK_POS = new T.Vector3(0, 0, -62);
  const RING_POS = new T.Vector3(0, 10, -228);

  // ---------- GLSL ----------
  const NOISE = /* glsl */`
  vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
  vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
  float snoise(vec3 v){
    const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
    vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
    i=mod289(i);
    vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
    float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
    vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
    vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
    vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
    return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }`;
  const FOG_GLSL = /* glsl */`
  uniform vec3 uFogColor; uniform float uFogDensity;
  vec3 applyFog(vec3 c, float d){ float f = 1.0 - exp(-uFogDensity*uFogDensity*d*d); return mix(c, uFogColor, clamp(f,0.0,1.0)); }`;
  const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  // ---------- helpers ----------
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function hdr(hex, k) { const c = new T.Color(hex); return c.multiplyScalar(k); }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function canvasTex(cv) { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

  // ---------- pôster dos projetos (canvas -> textura) ----------
  function drawPoster(p) {
    const W = 1024, H = 1536, cv = document.createElement('canvas');
    cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d0e18'); bg.addColorStop(1, '#07080d');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const rg = g.createRadialGradient(W * 0.85, 120, 10, W * 0.85, 120, 900);
    rg.addColorStop(0, p.color + '66'); rg.addColorStop(1, p.color + '00'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.045)'; g.lineWidth = 1;
    for (let x = 0; x <= W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y <= H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // cabeçalho
    g.font = '600 30px "JetBrains Mono"'; g.fillStyle = 'rgba(243,242,238,0.6)'; g.textBaseline = 'top';
    g.fillText('PROJETO ' + p.n + '  /  04', 72, 72);
    g.fillStyle = p.color; g.beginPath(); g.arc(W - 250, 88, 9, 0, 7); g.fill();
    g.fillStyle = 'rgba(243,242,238,0.85)'; g.fillText('NO AR', W - 228, 72);
    // janela de app (mock abstrato)
    const wx = 72, wy = 170, ww = W - 144, wh = 640;
    roundRect(g, wx, wy, ww, wh, 28); g.fillStyle = 'rgba(255,255,255,0.035)'; g.fill();
    g.strokeStyle = p.color + '88'; g.lineWidth = 2; g.stroke();
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(wx + 40 + i * 30, wy + 38, 8, 0, 7); g.fill(); });
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(wx, wy + 74, ww, 2);
    const ix = wx + 40, iy = wy + 110, iw = ww - 80, ih = wh - 150;
    g.save();
    if (p.motif === 'agenda') {
      const cols = 6, rows = 6, cw = iw / cols, ch = ih / rows, r = rng(7);
      for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
        roundRect(g, ix + c * cw + 5, iy + rr * ch + 5, cw - 10, ch - 10, 10);
        const v = r(); g.fillStyle = v > 0.62 ? p.color + 'cc' : v > 0.4 ? p.color + '40' : 'rgba(255,255,255,0.05)'; g.fill();
      }
    } else if (p.motif === 'pix') {
      const s = Math.min(iw * 0.48, ih), r = rng(11), cells = 21, cs = s / cells;
      for (let a = 0; a < cells; a++) for (let b = 0; b < cells; b++) {
        const finder = (a < 7 && b < 7) || (a > 13 && b < 7) || (a < 7 && b > 13);
        let on = r() > 0.5;
        if (finder) { const fa = a % 14, fb = b % 14; const ring = Math.max(Math.abs(fa - 3), Math.abs(fb - 3)); on = ring !== 2 && ring <= 3; }
        if (on) { g.fillStyle = finder ? p.color : 'rgba(243,242,238,0.85)'; g.fillRect(ix + a * cs, iy + b * cs, cs - 1, cs - 1); }
      }
      for (let k = 0; k < 6; k++) {
        roundRect(g, ix + s + 40, iy + k * (ih / 6) + 6, iw - s - 40, ih / 6 - 16, 12);
        g.fillStyle = k === 2 ? p.color + 'dd' : 'rgba(255,255,255,0.06)'; g.fill();
      }
    } else if (p.motif === 'chart') {
      const n = 12, bw = iw / n, r = rng(3);
      for (let k = 0; k < n; k++) { const h = ih * (0.25 + 0.65 * r()); roundRect(g, ix + k * bw + 8, iy + ih - h, bw - 16, h, 8); g.fillStyle = k === 9 ? p.color : p.color + '55'; g.fill(); }
      g.strokeStyle = '#f3f2ee'; g.lineWidth = 5; g.beginPath();
      for (let k = 0; k <= 40; k++) { const x = ix + (iw * k) / 40; const y = iy + ih * 0.55 - Math.sin(k * 0.35) * ih * 0.18 - k * 4; k ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    } else {
      g.font = '500 30px "JetBrains Mono"';
      const lines = [['$ ', '#9aa0b8', 'aquino-code --serve'], ['✓ ', p.color, 'claude  stream-json  ok'], ['✓ ', p.color, 'agy     json-rpc     ok'], ['→ ', '#ff8a5c', 'diff  +42  -7  aprovar?'], ['● ', '#28c840', 'sqlite  sessões  128'], ['$ ', '#9aa0b8', 'node --test  ✓ 61']];
      lines.forEach((l, k) => { g.fillStyle = l[1]; g.fillText(l[0], ix, iy + k * 74); g.fillStyle = 'rgba(243,242,238,0.88)'; g.fillText(l[2], ix + 48, iy + k * 74); });
      g.fillStyle = p.color; g.fillRect(ix + 48, iy + 6 * 74, 18, 34);
    }
    g.restore();
    // número gigante vazado
    g.font = '800 420px "Bricolage Grotesque"'; g.textBaseline = 'alphabetic'; g.lineWidth = 3; g.strokeStyle = p.color + '30';
    g.strokeText(p.n, W - 560, H - 40);
    // nome
    g.fillStyle = p.color; g.font = '600 30px "JetBrains Mono"'; g.textBaseline = 'top'; g.fillText(p.kind.toUpperCase(), 72, 880);
    g.fillStyle = '#f3f2ee'; g.font = '800 ' + (p.name.length > 10 ? 124 : 150) + 'px "Bricolage Grotesque"'; g.fillText(p.name, 66, 930);
    g.fillStyle = 'rgba(243,242,238,0.72)'; g.font = '600 40px Manrope'; g.fillText(p.tagline, 72, 1110);
    // tags
    let tx = 72; g.font = '600 30px "JetBrains Mono"';
    p.tags.forEach((t) => { const w = g.measureText(t).width + 48; roundRect(g, tx, 1210, w, 64, 32); g.strokeStyle = p.color + 'aa'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#f3f2ee'; g.fillText(t, tx + 24, 1226); tx += w + 16; });
    return canvasTex(cv);
  }

  function drawChip(text, color) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    g.font = '700 56px "JetBrains Mono"';
    const w = Math.ceil(g.measureText(text).width) + 120; cv.width = w; cv.height = 120;
    g.font = '700 56px "JetBrains Mono"';
    roundRect(g, 4, 4, w - 8, 112, 56); g.fillStyle = 'rgba(10,11,20,0.82)'; g.fill();
    g.lineWidth = 4; g.strokeStyle = color; g.stroke();
    g.fillStyle = color; g.beginPath(); g.arc(50, 60, 10, 0, 7); g.fill();
    g.fillStyle = '#f3f2ee'; g.textBaseline = 'middle'; g.fillText(text, 78, 62);
    const t = canvasTex(cv); t.userData = { aspect: w / 120 }; return t;
  }

  // =====================================================================
  function PortfolioWorld(canvas, opts) {
    opts = opts || {};
    const layout = opts.layout || 'wide';
    const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    renderer.setClearColor(C.fog, 1);
    renderer.autoClear = true;
    const isWebGL2 = renderer.capabilities.isWebGL2;

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(45, 1, 0.1, 1400);
    const common = {
      uTime: { value: 0 },
      uFogColor: { value: C.fog.clone() },
      uFogDensity: { value: 0.0102 },
    };

    // ---------- luzes (para materiais padrão) ----------
    scene.add(new T.HemisphereLight(0x7d86ff, 0x0a0a12, 0.55));
    const key = new T.DirectionalLight(0xffffff, 1.2); key.position.set(-30, 50, 40); scene.add(key);
    const rim = new T.DirectionalLight(0xff6a3a, 0.9); rim.position.set(30, 20, -80); scene.add(rim);
    scene.fog = new T.FogExp2(C.fog, 0.0102);

    // ---------- céu ----------
    const sky = new T.Mesh(new T.SphereGeometry(1000, 48, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: common.uTime },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: /* glsl */`
        varying vec3 vDir; uniform float uTime;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){
          float y = vDir.y;
          vec3 col = mix(vec3(0.024,0.027,0.05), vec3(0.006,0.006,0.012), smoothstep(0.0, 0.55, y));
          float hz = exp(-abs(y-0.02)*14.0);
          float far = smoothstep(0.2, -0.9, vDir.z);           // brilho no fim da avenida (-z)
          col += vec3(0.05,0.06,0.28) * hz * (0.6 + 0.8*far);
          col += vec3(0.35,0.09,0.03) * exp(-abs(y-0.01)*40.0) * far;
          vec3 cell = floor(vDir*380.0);
          float s = step(0.9975, h(cell)) * smoothstep(0.05, 0.4, y);
          col += vec3(0.9,0.92,1.0) * s * (0.5 + 0.5*sin(uTime*2.0 + h(cell+1.0)*40.0));
          gl_FragColor = vec4(col, 1.0);
        }` }));
    sky.renderOrder = -10; scene.add(sky);

    // ---------- chão (grid + poças de luz) ----------
    const POOLS = 8;
    const poolPos = []; const poolCol = [];
    for (let i = 0; i < POOLS; i++) { poolPos.push(new T.Vector4(0, 0, 9999, 1)); poolCol.push(new T.Color(0, 0, 0)); }
    const floorMat = new T.ShaderMaterial({
      uniforms: Object.assign({ uPools: { value: poolPos }, uPoolCol: { value: poolCol }, uA: { value: C.accentHot }, uB: { value: C.signalHot }, uWaveZ: { value: 0 } }, common),
      vertexShader: 'varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix*w; vD = -mv.z; gl_Position = projectionMatrix*mv; }',
      fragmentShader: /* glsl */`
        ${FOG_GLSL}
        uniform vec4 uPools[${POOLS}]; uniform vec3 uPoolCol[${POOLS}]; uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uWaveZ;
        varying vec3 vW; varying float vD;
        float gridLine(vec2 p, float s){ vec2 q = p/s; vec2 g = abs(fract(q-0.5)-0.5)/fwidth(q); return 1.0 - min(min(g.x,g.y),1.0); }
        void main(){
          vec3 col = vec3(0.008,0.009,0.016);
          float fade = exp(-vD*0.012);
          col += uA * 0.05 * gridLine(vW.xz, 3.0) * fade;
          col += uA * 0.10 * gridLine(vW.xz, 15.0) * fade;
          // faixas da avenida
          float lane = exp(-pow((abs(vW.x)-11.0)*3.0, 2.0));
          float dash = step(0.45, fract(vW.z*0.08 + uTime*0.35));
          col += uA * 0.55 * lane * dash;
          float mid = exp(-pow(vW.x*5.0,2.0)) * step(0.7, fract(vW.z*0.05 - uTime*0.6));
          col += uB * 0.25 * mid;
          // onda de varredura
          col += uA * 0.12 * exp(-pow((vW.z-uWaveZ)*0.06,2.0)) * exp(-abs(vW.x)*0.02);
          for(int i=0;i<${POOLS};i++){
            vec2 d = vW.xz - uPools[i].xz; float r = uPools[i].w;
            col += uPoolCol[i] * exp(-dot(d,d)/(r*r));
          }
          gl_FragColor = vec4(applyFog(col, vD), 1.0);
        }`,
    });
    if (!isWebGL2) floorMat.extensions = { derivatives: true };
    const floor = new T.Mesh(new T.PlaneGeometry(900, 900), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.position.z = -150; scene.add(floor);

    // ---------- cidade de dados (InstancedMesh) ----------
    const city = (() => {
      const r = rng(1337), mats = [], data = [];
      const tmp = new T.Object3D();
      const clear = (x, z) => {
        if (Math.abs(x) < 13.5) return true;                                    // avenida
        if (Math.hypot(x - CORE_POS.x, z - CORE_POS.z) < 22) return true;       // núcleo
        if (Math.hypot(x - STACK_POS.x, z - STACK_POS.z) < 21) return true;     // arquitetura
        if (Math.hypot(x - RING_POS.x, z - RING_POS.z) < 24) return true;       // stack
        return false;
      };
      for (let z = 70; z > -330; z -= 3.4) {
        for (let x = -96; x <= 96; x += 3.4) {
          const jx = x + (r() - 0.5) * 0.9, jz = z + (r() - 0.5) * 0.9;
          if (clear(jx, jz) || r() < 0.12) continue;
          const dist = Math.abs(jx);
          const n = Math.sin(jx * 0.07) * Math.cos(jz * 0.05) * 0.5 + 0.5;
          let h = 1.5 + Math.pow(r(), 2.6) * 26 * (0.35 + Math.min(1, (dist - 12) / 40)) + n * 6;
          if (dist < 20) h *= 0.5;
          const w = 1.6 + r() * 1.3, d = 1.6 + r() * 1.3;
          tmp.position.set(jx, 0, jz); tmp.scale.set(w, h, d); tmp.updateMatrix();
          mats.push(tmp.matrix.clone());
          data.push(h, r(), r() > 0.55 ? 1 : 0.25, 0);
        }
      }
      const geo = new T.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
      geo.setAttribute('aData', new T.InstancedBufferAttribute(new Float32Array(data), 4));
      const mat = new T.ShaderMaterial({
        uniforms: Object.assign({ uA: { value: C.accentHot }, uB: { value: C.signalHot }, uWaveZ: { value: 0 } }, common),
        vertexShader: /* glsl */`
          attribute vec4 aData; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec4 vData; varying float vD;
          void main(){
            vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0);
            vW = w.xyz; vL = position; vData = aData;
            vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
            vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */`
          ${FOG_GLSL}
          uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform float uWaveZ;
          varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec4 vData; varying float vD;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          void main(){
            vec3 n = normalize(vN);
            vec3 Ld = normalize(vec3(-0.45,0.8,0.35));
            float dif = max(dot(n,Ld),0.0);
            vec3 col = vec3(0.020,0.022,0.036) * (0.45 + 1.1*dif);
            float side = 1.0 - abs(n.y);
            vec2 wuv = abs(n.x) > 0.5 ? vW.zy : vW.xy;
            vec2 q = wuv * vec2(1.7, 1.25);
            vec2 cell = floor(q); vec2 f = fract(q);
            float win = step(0.2,f.x)*step(f.x,0.8)*step(0.28,f.y)*step(f.y,0.68);
            float h = hash(cell + vData.y*31.0);
            float lit = step(0.84, h) * win * side * step(0.9, vW.y);
            float flick = 0.7 + 0.3*sin(uTime*(0.6+h*2.0) + h*50.0);
            vec3 wc = mix(uA*0.55, uB*0.55, step(0.82, hash(cell*1.7+vData.y)));
            col += wc * lit * flick;
            float top = smoothstep(0.992, 1.0, vL.y) * side;
            col += uA * top * 0.9 * vData.z;
            float roof = step(0.5, n.y);
            float wave = exp(-pow((vW.z-uWaveZ)*0.07,2.0));
            col += uA * wave * (0.25*side + 0.6*roof) * 0.6;
            col *= mix(0.25, 1.0, smoothstep(0.0, 5.0, vW.y));
            gl_FragColor = vec4(applyFog(col, vD), 1.0);
          }`,
      });
      const mesh = new T.InstancedMesh(geo, mat, mats.length);
      mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, mat };
    })();

    // ---------- núcleo (hero) ----------
    const coreGroup = new T.Group(); coreGroup.position.copy(CORE_POS); scene.add(coreGroup);
    function coreMaterial(a, b) {
      return new T.ShaderMaterial({
        uniforms: Object.assign({ uA: { value: a }, uB: { value: b }, uAmp: { value: 1 } }, common),
        vertexShader: /* glsl */`
          ${NOISE}
          uniform float uTime; uniform float uAmp; varying vec3 vN; varying vec3 vV; varying float vDisp;
          void main(){
            vec3 p = position; vec3 n = normalize(normal);
            float d = snoise(n*1.3 + vec3(0.0, uTime*0.22, 0.0))*0.42 + snoise(n*3.6 - uTime*0.35)*0.14;
            d *= uAmp; vDisp = d;
            p += n * d;
            vec4 mv = modelViewMatrix * vec4(p,1.0);
            vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uA; uniform vec3 uB; uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vDisp;
          void main(){
            float fr = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.2);
            vec3 col = vec3(0.006,0.007,0.02);
            col += uA * fr * 0.9;
            col += uB * smoothstep(0.18, 0.5, vDisp) * (0.35 + 0.65*fr) * 0.8;
            float bands = smoothstep(0.92, 1.0, sin(vDisp*48.0 + uTime*1.4));
            col += uA * bands * 0.18;
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
    }
    const coreMat = coreMaterial(C.accentHot, C.signalHot);
    const core = new T.Mesh(new T.IcosahedronGeometry(3.6, 48), coreMat); coreGroup.add(core);
    const shellMat = new T.LineBasicMaterial({ color: new T.Color(0.25, 0.3, 1.6), transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false });
    const shell = new T.LineSegments(new T.WireframeGeometry(new T.IcosahedronGeometry(6.2, 1)), shellMat); coreGroup.add(shell);
    const shell2 = new T.LineSegments(new T.WireframeGeometry(new T.IcosahedronGeometry(7.4, 0)), new T.LineBasicMaterial({ color: new T.Color(1.4, 0.4, 0.15), transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false }));
    coreGroup.add(shell2);

    // disco de partículas orbitando
    function particleDisk(count, rMin, rMax, thick, seed, size) {
      const r = rng(seed), pos = new Float32Array(count * 3), aux = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        const rad = rMin + Math.pow(r(), 0.7) * (rMax - rMin), a = r() * Math.PI * 2;
        pos[i * 3] = rad; pos[i * 3 + 1] = (r() - 0.5) * thick * (1 + (rad - rMin) * 0.08); pos[i * 3 + 2] = 0;
        aux[i * 4] = a; aux[i * 4 + 1] = (0.25 + r() * 0.5) * (6 / rad); aux[i * 4 + 2] = r(); aux[i * 4 + 3] = 0.5 + r();
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aux', new T.BufferAttribute(aux, 4));
      const mat = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: Object.assign({ uA: { value: C.accentHot }, uB: { value: C.signalHot }, uSize: { value: size }, uPR: { value: 1 }, uAlpha: { value: 1 } }, common),
        vertexShader: /* glsl */`
          attribute vec4 aux; uniform float uTime; uniform float uSize; uniform float uPR; varying float vK; varying float vDist;
          void main(){
            float a = aux.x + uTime*aux.y; float rad = position.x;
            vec3 p = vec3(cos(a)*rad, position.y, sin(a)*rad);
            vec4 mv = modelViewMatrix*vec4(p,1.0); vK = aux.z; vDist = -mv.z;
            gl_PointSize = uSize * aux.w * uPR * (60.0 / max(1.0, -mv.z));
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */`
          ${FOG_GLSL}
          uniform vec3 uA; uniform vec3 uB; uniform float uAlpha; varying float vK; varying float vDist;
          void main(){
            vec2 c = gl_PointCoord-0.5; float d = length(c); if(d>0.5) discard;
            float a = smoothstep(0.5, 0.0, d);
            vec3 col = vK > 0.82 ? uB : (vK > 0.7 ? vec3(1.2) : uA);
            float fog = exp(-uFogDensity*uFogDensity*vDist*vDist);
            gl_FragColor = vec4(col * a * 0.55 * uAlpha * fog, 1.0);
          }`,
      });
      return new T.Points(geo, mat);
    }
    const disk = particleDisk(5000, 7.5, 17, 0.9, 99, 1.6); disk.rotation.set(0.32, 0, -0.18); coreGroup.add(disk);

    // ---------- poeira atmosférica ----------
    const dust = (() => {
      const N = 2600, r = rng(5), pos = new Float32Array(N * 3), aux = new Float32Array(N);
      for (let i = 0; i < N; i++) { pos[i * 3] = (r() - 0.5) * 120; pos[i * 3 + 1] = r() * 40; pos[i * 3 + 2] = 60 - r() * 380; aux[i] = r(); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aux', new T.BufferAttribute(aux, 1));
      const mat = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: Object.assign({ uPR: { value: 1 } }, common),
        vertexShader: /* glsl */`
          attribute float aux; uniform float uTime; uniform float uPR; varying float vA; varying float vDist;
          void main(){
            vec3 p = position; p.y = mod(p.y + uTime*(0.2+aux*0.4), 40.0); p.x += sin(uTime*0.3 + aux*20.0)*1.5;
            vec4 mv = modelViewMatrix*vec4(p,1.0); vDist = -mv.z; vA = aux;
            gl_PointSize = (1.0 + aux*2.0) * uPR * (40.0 / max(1.0, vDist));
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: /* glsl */`
          ${FOG_GLSL}
          varying float vA; varying float vDist;
          void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard;
            float fog = exp(-uFogDensity*uFogDensity*vDist*vDist*0.6);
            vec3 c = mix(vec3(0.5,0.55,1.4), vec3(1.4,0.6,0.3), step(0.85, vA));
            gl_FragColor = vec4(c * smoothstep(0.5,0.0,d) * 0.35 * fog, 1.0); }`,
      });
      const p = new T.Points(geo, mat); p.frustumCulled = false; scene.add(p); return p;
    })();

    // ---------- portal no horizonte ----------
    const portal = new T.Group(); portal.position.set(0, 38, -470); scene.add(portal);
    const pr1 = new T.Mesh(new T.TorusGeometry(70, 0.55, 12, 220), new T.MeshBasicMaterial({ color: new T.Color(2.6, 0.7, 0.2), fog: false }));
    const pr2 = new T.Mesh(new T.TorusGeometry(76, 0.25, 8, 220), new T.MeshBasicMaterial({ color: new T.Color(0.35, 0.4, 2.6), fog: false }));
    const pr3 = new T.Mesh(new T.TorusGeometry(64, 0.12, 8, 220), new T.MeshBasicMaterial({ color: new T.Color(0.6, 0.6, 1.4), fog: false, transparent: true, opacity: 0.5 }));
    portal.add(pr1, pr2, pr3);

    // ---------- arquitetura em camadas (INSS) ----------
    const stackGroup = new T.Group(); stackGroup.position.copy(STACK_POS); scene.add(stackGroup);
    const layerMeshes = LAYERS.map((L, i) => {
      const g = new T.Group();
      const geo = new T.BoxGeometry(15, 0.42, 9.5);
      const slab = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0x0c0e1a, metalness: 0.7, roughness: 0.3, emissive: new T.Color(L.c), emissiveIntensity: 0.05, transparent: true, opacity: 0.92 }));
      const edges = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: hdr(L.c, 2.4) }));
      // grade de "células" no topo
      const grid = new T.Mesh(new T.PlaneGeometry(14, 8.6), new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: Object.assign({ uC: { value: hdr(L.c, 1.0) }, uSeed: { value: i * 3.17 } }, common),
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: /* glsl */`
          uniform vec3 uC; uniform float uSeed; uniform float uTime; varying vec2 vUv;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          void main(){
            vec2 q = vUv*vec2(14.0,8.6); vec2 c = floor(q); vec2 f = fract(q);
            float box = step(0.12,f.x)*step(f.x,0.88)*step(0.12,f.y)*step(f.y,0.88);
            float h = hash(c+uSeed); float on = step(0.55, h) * (0.4+0.6*step(0.5, fract(h*7.0 + uTime*0.4*h)));
            float edge = max(step(vUv.x,0.004)+step(0.996,vUv.x), step(vUv.y,0.006)+step(0.994,vUv.y));
            gl_FragColor = vec4(uC*(box*on*0.32 + edge*0.6), 1.0);
          }` }));
      grid.rotation.x = -Math.PI / 2; grid.position.y = 0.22;
      g.add(slab, edges, grid); stackGroup.add(g);
      const anchor = new T.Object3D(); anchor.position.set(1.5, 0.2, 4.75); g.add(anchor);
      return { g, slab, anchor };
    });
    // pacotes de requisição atravessando as camadas
    const packets = [];
    {
      const r = rng(21), geo = new T.BoxGeometry(0.28, 0.28, 0.28);
      for (let i = 0; i < 22; i++) {
        const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: r() > 0.6 ? C.signalHot : C.accentHot }));
        m.userData = { x: (r() - 0.5) * 12, z: (r() - 0.5) * 7.5, s: 0.6 + r() * 0.8, o: r(), dir: r() > 0.5 ? 1 : -1 };
        stackGroup.add(m); packets.push(m);
      }
    }
    const beamMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: Object.assign({ uC: { value: C.accentHot } }, common),
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uC; uniform float uTime; varying vec2 vUv; void main(){ float a = (1.0-vUv.y)*0.35 * (0.8+0.2*sin(vUv.y*40.0 - uTime*3.0)); float e = pow(1.0-abs(vUv.x-0.5)*2.0, 3.0); gl_FragColor = vec4(uC*a*e*0.4, 1.0); }',
    });
    const beam = new T.Mesh(new T.CylinderGeometry(1.4, 3.2, 40, 32, 1, true), beamMat); beam.position.y = 20; stackGroup.add(beam);

    // ---------- monólitos dos projetos ----------
    const monoliths = MONO.map((M, i) => {
      const P = PROJECTS[i], col = new T.Color(P.color);
      const g = new T.Group(); g.position.set(M.x, 0, M.z); g.rotation.y = -M.side * 0.32; scene.add(g);
      const body = new T.Group(); g.add(body);
      const geo = new T.BoxGeometry(7, 10.5, 0.5);
      const dark = new T.MeshStandardMaterial({ color: 0x0a0b12, metalness: 0.85, roughness: 0.28 });
      const face = new T.MeshBasicMaterial({ map: drawPoster(P), fog: false });
      face.color.setScalar(1.05);
      const mesh = new T.Mesh(geo, [dark, dark, dark, dark, face, dark]); mesh.position.y = 5.25 + 1.2; body.add(mesh);
      const edges = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: col.clone().multiplyScalar(3.2) }));
      edges.position.copy(mesh.position); body.add(edges);
      // pedestal
      const ped = new T.Mesh(new T.CylinderGeometry(5.2, 5.6, 0.5, 64), new T.MeshStandardMaterial({ color: 0x0b0c14, metalness: 0.8, roughness: 0.35 }));
      ped.position.y = 0.25; g.add(ped);
      const ring = new T.Mesh(new T.TorusGeometry(5.4, 0.06, 8, 128), new T.MeshBasicMaterial({ color: col.clone().multiplyScalar(4) }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.52; g.add(ring);
      const ring2 = new T.Mesh(new T.TorusGeometry(7.2, 0.03, 8, 128), new T.MeshBasicMaterial({ color: col.clone().multiplyScalar(2), transparent: true, opacity: 0.6 }));
      ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.05; g.add(ring2);
      return { g, body, col, P };
    });

    // ---------- anel da stack ----------
    const ringGroup = new T.Group(); ringGroup.position.copy(RING_POS); scene.add(ringGroup);
    const miniCore = new T.Mesh(new T.IcosahedronGeometry(2.4, 32), coreMaterial(C.signalHot, C.accentHot)); ringGroup.add(miniCore);
    const ringDisk = particleDisk(3500, 6, 16, 0.5, 77, 1.3); ringDisk.rotation.x = 1.15; ringGroup.add(ringDisk);
    const chips = STACK.map((s, i) => {
      const color = i % 3 === 0 ? '#ff7a4d' : '#8b93ff';
      const tex = drawChip(s, color);
      const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      const hgt = 0.85; sp.scale.set(hgt * tex.userData.aspect, hgt, 1);
      sp.userData = { orbit: i % 3, a: (i / STACK.length) * Math.PI * 2 * 3 + i * 0.37 };
      ringGroup.add(sp); return sp;
    });
    const orbits = [{ r: 6, tilt: 0.55, sp: 0.16 }, { r: 9, tilt: -0.45, sp: -0.11 }, { r: 12, tilt: 0.2, sp: 0.08 }];

    // ---------- pós-processamento ----------
    const fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const fsScene = new T.Scene(); const fsQuad = new T.Mesh(new T.PlaneGeometry(2, 2)); fsQuad.frustumCulled = false; fsScene.add(fsQuad);
    const rtType = T.HalfFloatType;
    const rtScene = new T.WebGLRenderTarget(4, 4, { type: rtType, samples: isWebGL2 ? 4 : 0 });
    const mkRT = () => new T.WebGLRenderTarget(4, 4, { type: rtType, depthBuffer: false });
    const LEVELS = 5; const mipA = [], mipB = [];
    for (let i = 0; i < LEVELS; i++) { mipA.push(mkRT()); mipB.push(mkRT()); }
    const brightMat = new T.ShaderMaterial({
      uniforms: { tIn: { value: null }, uTh: { value: 0.9 }, uKnee: { value: 0.6 } }, vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D tIn; uniform float uTh; uniform float uKnee; varying vec2 vUv; void main(){ vec3 c = texture2D(tIn, vUv).rgb; float br = max(c.r, max(c.g, c.b)); float s = clamp(br - uTh + uKnee, 0.0, 2.0*uKnee); s = s*s/(4.0*uKnee+1e-4); float w = max(s, br-uTh)/max(br,1e-4); gl_FragColor = vec4(min(c*w, vec3(40.0)), 1.0); }',
    });
    const blurMat = new T.ShaderMaterial({
      uniforms: { tIn: { value: null }, uDir: { value: new T.Vector2() } }, vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv; void main(){ vec3 c = texture2D(tIn, vUv).rgb*0.2270270270; c += texture2D(tIn, vUv+uDir*1.3846153846).rgb*0.3162162162; c += texture2D(tIn, vUv-uDir*1.3846153846).rgb*0.3162162162; c += texture2D(tIn, vUv+uDir*3.2307692308).rgb*0.0702702703; c += texture2D(tIn, vUv-uDir*3.2307692308).rgb*0.0702702703; gl_FragColor = vec4(c,1.0); }',
    });
    const copyMat = new T.ShaderMaterial({ uniforms: { tIn: { value: null } }, vertexShader: FS_VERT, fragmentShader: 'uniform sampler2D tIn; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tIn, vUv).rgb, 1.0); }' });
    const compMat = new T.ShaderMaterial({
      uniforms: {
        tScene: { value: rtScene.texture }, tB0: { value: mipA[0].texture }, tB1: { value: mipA[1].texture }, tB2: { value: mipA[2].texture }, tB3: { value: mipA[3].texture }, tB4: { value: mipA[4].texture },
        uTime: { value: 0 }, uBloom: { value: 0.9 }, uExposure: { value: 1.05 }, uCA: { value: 0.0045 }, uVig: { value: 1.0 }, uGrain: { value: 0.045 }, uLetter: { value: 0.0 }, uFade: { value: 1.0 }, uRes: { value: new T.Vector2(1, 1) }, uFlash: { value: 0 },
      },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tScene, tB0, tB1, tB2, tB3, tB4; uniform float uTime, uBloom, uExposure, uCA, uVig, uGrain, uLetter, uFade, uFlash; uniform vec2 uRes; varying vec2 vUv;
        vec3 aces(vec3 x){ const float a=2.51; const float b=0.03; const float c=2.43; const float d=0.59; const float e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
        void main(){
          vec2 uv = vUv; vec2 dc = uv-0.5; float r2 = dot(dc,dc);
          vec2 off = dc * uCA * (0.4 + r2*2.0);
          vec3 col = vec3(texture2D(tScene, uv+off).r, texture2D(tScene, uv).g, texture2D(tScene, uv-off).b);
          vec3 bl = texture2D(tB0,uv).rgb*0.35 + texture2D(tB1,uv).rgb*0.55 + texture2D(tB2,uv).rgb*0.75 + texture2D(tB3,uv).rgb*0.95 + texture2D(tB4,uv).rgb*1.1;
          col += bl * uBloom;
          col *= uExposure;
          col += vec3(0.9,0.95,1.2) * uFlash;
          col = aces(col);
          col = pow(col, vec3(1.0/2.2));
          float v = smoothstep(1.05, 0.25, length(dc*vec2(1.1, 1.0))*1.25);
          col *= mix(1.0, v, uVig);
          float g = fract(sin(dot(floor(uv*uRes) + fract(uTime*7.13)*vec2(91.7, 13.3), vec2(12.9898,78.233)))*43758.5453);
          col += (g-0.5)*uGrain;
          col *= step(uLetter, uv.y) * step(uv.y, 1.0-uLetter);
          gl_FragColor = vec4(col*uFade, 1.0);
        }`,
    });
    function pass(mat, target) { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }

    let W = 4, H = 4, PR = 1;
    function resize(cssW, cssH, pixelRatio) {
      PR = pixelRatio || 1;
      renderer.setPixelRatio(PR); renderer.setSize(cssW, cssH, false);
      W = Math.max(4, Math.floor(cssW * PR)); H = Math.max(4, Math.floor(cssH * PR));
      rtScene.setSize(W, H);
      let w = Math.floor(W / 2), h = Math.floor(H / 2);
      for (let i = 0; i < LEVELS; i++) { mipA[i].setSize(Math.max(2, w), Math.max(2, h)); mipB[i].setSize(Math.max(2, w), Math.max(2, h)); w = Math.floor(w / 2); h = Math.floor(h / 2); }
      camera.aspect = cssW / cssH;
      compMat.uniforms.uRes.value.set(W, H);
      [disk, ringDisk, dust].forEach((p) => (p.material.uniforms.uPR.value = PR * (H / 1000)));
    }

    // ---------- caminho de câmera ----------
    const posCurve = new T.CatmullRomCurve3(STATIONS.map((s) => new T.Vector3(...((layout === 'tall' && s.tpos) || s.pos))), false, 'centripetal');
    const lookCurve = new T.CatmullRomCurve3(STATIONS.map((s) => new T.Vector3(...s.look)), false, 'centripetal');
    const N = STATIONS.length;
    const tmpV = new T.Vector3(), lookV = new T.Vector3(), upV = new T.Vector3(0, 1, 0), rightV = new T.Vector3();
    const mouse = { x: 0, y: 0 };

    function cameraAt(k, time) {
      k = Math.min(N - 1, Math.max(0, k));
      const i = Math.min(N - 2, Math.floor(k)); const u = smoother(k - i);
      const tt = (i + u) / (N - 1);
      posCurve.getPoint(tt, camera.position); lookCurve.getPoint(tt, lookV);
      const A = STATIONS[i], B = STATIONS[i + 1];
      const fovA = layout === 'tall' ? A.tfov : A.fov, fovB = layout === 'tall' ? B.tfov : B.fov;
      camera.fov = fovA + (fovB - fovA) * u;
      // deriva de câmera na mão + parallax do mouse
      const sway = 0.12;
      camera.position.x += Math.sin(time * 0.31) * sway + mouse.x * 0.9;
      camera.position.y += Math.sin(time * 0.23 + 1.3) * sway * 0.8 + mouse.y * 0.5;
      lookV.x += Math.sin(time * 0.19) * 0.15;
      camera.up.set(Math.sin(time * 0.17) * 0.012, 1, 0).normalize();
      camera.lookAt(lookV);
      camera.updateProjectionMatrix();
      const shift = layout === 'wide' ? A.shift + (B.shift - A.shift) * u : 0;
      camera.projectionMatrix.elements[8] = -shift;
      camera.projectionMatrix.elements[9] = layout === 'tall' ? -(opts.tallLift || 0) : 0;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }

    // ---------- HUD (âncoras 3D -> tela) ----------
    const proj = new T.Vector3();
    function projectObj(obj, cssW, cssH) {
      obj.getWorldPosition(proj); proj.project(camera);
      return { x: (proj.x * 0.5 + 0.5) * cssW, y: (-proj.y * 0.5 + 0.5) * cssH, front: proj.z < 1 };
    }
    let lastK = 0;
    function hud(cssW, cssH) {
      const k = lastK, a = smooth(1.45, 1.9, k) * (1 - smooth(2.35, 2.75, k));
      return LAYERS.map((L, i) => Object.assign({ id: L.id, text: L.t, color: L.c, alpha: a }, projectObj(layerMeshes[i].anchor, cssW, cssH)));
    }

    // ---------- loop ----------
    const fx = compMat.uniforms;
    function render(time, k, extra) {
      extra = extra || {};
      lastK = k;
      common.uTime.value = time; fx.uTime.value = time;
      const wz = 40 - ((time * 26) % 420);
      city.mat.uniforms.uWaveZ.value = wz; floorMat.uniforms.uWaveZ.value = wz;

      // núcleo
      core.rotation.y = time * 0.12; core.rotation.x = Math.sin(time * 0.2) * 0.2;
      shell.rotation.set(time * 0.07, time * 0.11, 0); shell2.rotation.set(-time * 0.05, -time * 0.08, time * 0.03);
      const heroOut = smooth(0.0, 1.2, k);
      coreGroup.position.y = CORE_POS.y + Math.sin(time * 0.6) * 0.25 + heroOut * 3.5;
      // arquitetura: explode ao chegar
      const ex = smooth(1.2, 2.0, k) * (1 - 0.35 * smooth(2.4, 3.2, k));
      const gap = 0.55 + ex * 2.6;
      layerMeshes.forEach((L, i) => {
        const yy = 1.2 + (LAYERS.length - 1 - i) * gap + Math.sin(time * 0.8 + i) * 0.06 * ex;
        L.g.position.y = yy; L.g.rotation.y = (1 - ex) * 0.0 + Math.sin(time * 0.2 + i * 0.6) * 0.02;
      });
      const stackTop = 1.2 + (LAYERS.length - 1) * gap;
      packets.forEach((m) => {
        const d = m.userData; const span = stackTop + 3;
        let y = ((time * d.s * 3 + d.o * span) % span); if (d.dir < 0) y = span - y;
        m.position.set(d.x, y, d.z); m.rotation.set(time * d.s, time * d.s * 1.3, 0);
      });
      // monólitos sobem do chão quando a câmera se aproxima
      monoliths.forEach((M, i) => {
        const st = 3 + i;
        const rise = smooth(st - 1.15, st - 0.35, k);
        M.body.position.y = -12 * (1 - rise) + Math.sin(time * 0.7 + i) * 0.12 * rise;
        M.body.rotation.y = Math.sin(time * 0.25 + i) * 0.04;
        M.g.visible = k > st - 1.6 && k < st + 1.6;
      });
      // pools de luz no chão
      const pools = floorMat.uniforms.uPools.value, pc = floorMat.uniforms.uPoolCol.value;
      pools[0].set(CORE_POS.x, 0, CORE_POS.z, 16); pc[0].copy(C.accent).multiplyScalar(0.12);
      pools[1].set(STACK_POS.x, 0, STACK_POS.z, 11); pc[1].copy(C.accent).multiplyScalar(0.10 + 0.12 * smooth(1.2, 2.0, k));
      monoliths.forEach((M, i) => { pools[2 + i].set(MONO[i].x, 0, MONO[i].z, 8); pc[2 + i].copy(M.col).multiplyScalar(0.13 * smooth(2.0 + i, 2.7 + i, k)); });
      pools[6].set(RING_POS.x, 0, RING_POS.z, 16); pc[6].copy(C.signal).multiplyScalar(0.08);
      // anel da stack
      miniCore.rotation.y = time * 0.3;
      ringDisk.rotation.z = time * 0.03;
      chips.forEach((sp) => {
        const o = orbits[sp.userData.orbit], a = sp.userData.a + time * o.sp;
        const x = Math.cos(a) * o.r, z = Math.sin(a) * o.r;
        sp.position.set(x, z * Math.sin(o.tilt) + Math.sin(time + a) * 0.3, z * Math.cos(o.tilt));
      });
      const chipA = smooth(5.9, 6.8, k) * (1 - smooth(7.3, 7.8, k));
      chips.forEach((sp) => (sp.material.opacity = chipA));
      portal.rotation.z = time * 0.02;

      if (extra.mouse) { mouse.x += (extra.mouse.x - mouse.x) * 0.05; mouse.y += (extra.mouse.y - mouse.y) * 0.05; }
      cameraAt(k, time);

      // pós
      fx.uLetter.value = extra.letterbox != null ? extra.letterbox : 0;
      fx.uFade.value = extra.fade != null ? extra.fade : 1;
      fx.uFlash.value = extra.flash || 0;
      renderer.setRenderTarget(rtScene); renderer.render(scene, camera);
      brightMat.uniforms.tIn.value = rtScene.texture; pass(brightMat, mipA[0]);
      for (let i = 0; i < LEVELS; i++) {
        if (i > 0) { copyMat.uniforms.tIn.value = mipA[i - 1].texture; pass(copyMat, mipA[i]); }
        const w = mipA[i].width, h = mipA[i].height;
        blurMat.uniforms.tIn.value = mipA[i].texture; blurMat.uniforms.uDir.value.set(1 / w, 0); pass(blurMat, mipB[i]);
        blurMat.uniforms.tIn.value = mipB[i].texture; blurMat.uniforms.uDir.value.set(0, 1 / h); pass(blurMat, mipA[i]);
      }
      pass(compMat, null);
    }

    function warmup() { renderer.compile(scene, camera); }

    return { render, resize, hud, warmup, renderer, camera, stations: STATIONS, fx, setQuality(q) { fx.uBloom.value = q.bloom ?? fx.uBloom.value; } };
  }

  PortfolioWorld.PROJECTS = PROJECTS;
  PortfolioWorld.STACK = STACK;
  PortfolioWorld.LAYERS = LAYERS;
  PortfolioWorld.loadFonts = function () {
    return Promise.all([
      document.fonts.load('800 100px "Bricolage Grotesque"'),
      document.fonts.load('600 40px Manrope'),
      document.fonts.load('600 30px "JetBrains Mono"'),
      document.fonts.load('700 56px "JetBrains Mono"'),
      document.fonts.load('500 30px "JetBrains Mono"'),
    ]).catch(() => {});
  };
  window.PortfolioWorld = PortfolioWorld;
})();
