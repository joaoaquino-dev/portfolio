/**
 * Galeria Arquitetônica 3D — João Aquino
 * Espaço expositivo em Three.js + shaders GLSL com iluminação volumétrica de museu,
 * displays OLED 3D dos produtos reais, explosão diagonal de camadas arquitetônicas
 * e pós-processamento cinematográfico (bloom anamórfico leve, vinheta e grão orgânico).
 */
(() => {
  'use strict';

  function createGallery3D(canvas, options = {}) {
    const THREE = window.THREE;
    if (!THREE) throw new Error('Three.js indisponível');

    const reduceMotion = !!options.reduceMotion;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: isCoarsePointer ? 'default' : 'high-performance',
    });
    const isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
    const usePost = isWebGL2 && !isCoarsePointer;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.5 : 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    const BG_HEX = 0x080a0f;
    scene.background = new THREE.Color(BG_HEX);
    scene.fog = new THREE.FogExp2(BG_HEX, 0.0145);

    const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 220);
    camera.position.set(0, 2.2, 12);

    /* ---------- 1. Environment map de estúdio fotográfico via PMREM ---------- */
    function buildStudioEnv() {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0f141e);

      const addPanel = (w, h, color, pos, rot) => {
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
        );
        mesh.position.set(...pos);
        mesh.rotation.set(...rot);
        envScene.add(mesh);
      };
      addPanel(28, 16, 0xffffff, [0, 14, 0], [Math.PI / 2, 0, 0]);
      addPanel(18, 12, 0xc8dcff, [-15, 5, 4], [0, Math.PI / 2, 0]);
      addPanel(16, 12, 0xffe6cf, [15, 6, -2], [0, -Math.PI / 2, 0]);
      addPanel(24, 10, 0x6b94ff, [0, 7, -18], [0, 0, 0]);

      const rt = pmrem.fromScene(envScene, 0.035);
      pmrem.dispose();
      return rt.texture;
    }
    scene.environment = buildStudioEnv();

    /* ---------- 2. Pós-processamento cinematográfico (desktop WebGL2; mobile renderiza direto sem FBO) ---------- */
    let rtScene = null;
    let postScene = null;
    let postCam = null;
    const postUniforms = {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uVel: { value: 0 },
      uAspect: { value: window.innerWidth / window.innerHeight },
      uTexel: { value: new THREE.Vector2(1 / window.innerWidth, 1 / window.innerHeight) },
    };
    if (usePost) {
      rtScene = new THREE.WebGLRenderTarget(
        Math.max(2, Math.floor(window.innerWidth * renderer.getPixelRatio())),
        Math.max(2, Math.floor(window.innerHeight * renderer.getPixelRatio())),
        { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 4 }
      );
      postUniforms.tDiffuse.value = rtScene.texture;
      postScene = new THREE.Scene();
      postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const postMat = new THREE.ShaderMaterial({
        uniforms: postUniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uTime;
          uniform float uVel;
          uniform float uAspect;
          uniform vec2 uTexel;
          varying vec2 vUv;

          float hash(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }

          void main() {
            vec2 centered = vUv - 0.5;
            float dist = length(centered * vec2(min(uAspect, 1.45), 1.0));

            // Micro aberração óptica ao rolar rápido
            float chroma = (0.0005 + min(abs(uVel), 1.4) * 0.0018) * smoothstep(0.3, 0.9, dist);
            vec2 dir = normalize(centered + vec2(1e-5)) * chroma;
            vec3 col = vec3(
              texture2D(tDiffuse, vUv + dir).r,
              texture2D(tDiffuse, vUv).g,
              texture2D(tDiffuse, vUv - dir).b
            );

            // Bloom suave anamórfico apenas nos brilhos altos (displays + luzes de galeria)
            vec3 glow = vec3(0.0);
            vec2 px = uTexel * 5.0;
            vec2 offsets[8];
            offsets[0] = vec2( 1.4,  0.0);
            offsets[1] = vec2(-1.4,  0.0);
            offsets[2] = vec2( 0.0,  1.0);
            offsets[3] = vec2( 0.0, -1.0);
            offsets[4] = vec2( 1.0,  0.8);
            offsets[5] = vec2(-1.0,  0.8);
            offsets[6] = vec2( 1.0, -0.8);
            offsets[7] = vec2(-1.0, -0.8);
            for (int i = 0; i < 8; i++) {
              vec3 s = texture2D(tDiffuse, vUv + offsets[i] * px).rgb;
              float luma = dot(s, vec3(0.2126, 0.7152, 0.0722));
              glow += s * smoothstep(0.58, 1.0, luma);
            }
            col += (glow / 8.0) * 0.24;

            // Vinheta anamórfica suave
            float vig = smoothstep(1.24, 0.3, dist);
            col *= mix(0.72, 1.0, vig);

            // Grão orgânico microscópico
            float grain = (hash(vUv * 920.0 + fract(uTime * 17.3)) - 0.5) * 0.022;
            col += grain;

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
    }

    /* ---------- 3. Luzes da galeria ---------- */
    scene.add(new THREE.HemisphereLight(0xe4eeff, 0x161922, 0.85));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(10, 18, 14);
    scene.add(keyLight);

    const accentLight = new THREE.PointLight(0x5b84ff, 11.0, 42, 1.5);
    accentLight.position.set(2.5, 5.0, 3);
    scene.add(accentLight);

    const rimLight = new THREE.PointLight(0xf6cfa8, 5.2, 38, 1.6);
    rimLight.position.set(-5.0, 3.8, -3);
    scene.add(rimLight);

    // Feixe volumétrico de holofote de museu que acompanha a escultura ativa
    const beamUniforms = {
      uColor: { value: new THREE.Color(0x5b84ff) },
    };
    const beamMat = new THREE.ShaderMaterial({
      uniforms: beamUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float edge = pow(abs(dot(vNormal, vViewDir)), 1.65);
          float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float alpha = edge * vertical * 0.14;
          gl_FragColor = vec4(mix(vec3(0.85, 0.9, 1.0), uColor, 0.65), alpha);
        }
      `,
    });
    const spotBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 3.8, 10.5, 32, 1, true), beamMat);
    spotBeam.position.set(2.35, 3.3, 0);
    scene.add(spotBeam);

    /* ---------- 4. Piso arquitetônico reflexivo (GLSL) + Pórticos modernistas ---------- */
    const floorUniforms = {
      uTime: { value: 0 },
      uFocusZ: { value: 0 },
      uFocusX: { value: 2.35 },
      uAccent: { value: new THREE.Color(0x5b84ff) },
    };
    const floorMat = new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      extensions: { derivatives: true },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFocusZ;
        uniform float uFocusX;
        uniform vec3 uAccent;
        varying vec3 vWorld;

        void main() {
          vec2 p = vWorld.xz;

          vec2 gMajor = abs(fract(p * 0.5 - 0.5) - 0.5) / fwidth(p * 0.5);
          float lineMajor = 1.0 - min(min(gMajor.x, gMajor.y), 1.0);

          vec2 gMinor = abs(fract(p * 2.0 - 0.5) - 0.5) / fwidth(p * 2.0);
          float lineMinor = 1.0 - min(min(gMinor.x, gMinor.y), 1.0);

          float dSpot = length(vec2((vWorld.x - uFocusX) * 0.52, (vWorld.z - uFocusZ) * 0.42));
          float pool = exp(-dSpot * dSpot * 0.14);
          float corridor = exp(-abs(vWorld.x) * 0.095);

          vec3 base = vec3(0.034, 0.041, 0.056);
          vec3 sheen = mix(vec3(0.08, 0.1, 0.14), uAccent * 0.52, pool * 0.78) * corridor;
          vec3 col = base + sheen * (0.42 + 0.58 * pool);

          col += vec3(0.22, 0.27, 0.36) * lineMajor * (0.16 + 0.42 * pool) * corridor;
          col += uAccent * 0.24 * lineMinor * pool * 0.45;

          float distZ = abs(vWorld.z - uFocusZ);
          float fade = smoothstep(64.0, 5.0, distZ) * smoothstep(28.0, 2.0, abs(vWorld.x));
          col = mix(vec3(0.0314, 0.0392, 0.0588), col, fade);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(66, 280), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -1.9, -100);
    scene.add(floor);

    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x1b202b,
      roughness: 0.65,
      metalness: 0.22,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x455168,
      roughness: 0.26,
      metalness: 0.85,
    });

    const portalStrips = [];
    function createArchPortal(zPos) {
      const g = new THREE.Group();
      g.position.set(0, -1.9, zPos);

      const colGeo = new THREE.BoxGeometry(0.62, 8.6, 0.95);
      const left = new THREE.Mesh(colGeo, concreteMat);
      left.position.set(-7.8, 4.3, 0);
      left.rotation.z = -0.075;
      g.add(left);

      const right = new THREE.Mesh(colGeo, concreteMat);
      right.position.set(7.8, 4.3, 0);
      right.rotation.z = 0.075;
      g.add(right);

      const beam = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.52, 1.05), concreteMat);
      beam.position.set(0, 8.5, 0);
      g.add(beam);

      const stripMat = new THREE.MeshBasicMaterial({ color: 0x9ab6ff, transparent: true, opacity: 0.55 });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.045, 0.09), stripMat);
      strip.position.set(0, 8.21, 0.42);
      g.add(strip);
      portalStrips.push(stripMat);

      scene.add(g);
    }

    for (let z = -14; z >= -202; z -= 28) {
      createArchPortal(z);
    }

    /* ---------- 5. Poeira iluminada de museu (Dust Motes GLSL) ---------- */
    const dustCount = 500;
    const dustPos = new Float32Array(dustCount * 3);
    const dustPhase = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 22;
      dustPos[i * 3 + 1] = -1.5 + Math.random() * 8.6;
      dustPos[i * 3 + 2] = 12 - Math.random() * 218;
      dustPhase[i] = Math.random() * Math.PI * 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));
    const dustUniforms = { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } };
    const dustMat = new THREE.ShaderMaterial({
      uniforms: dustUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.25 + aPhase) * 0.24;
          p.x += cos(uTime * 0.18 + aPhase * 1.3) * 0.18;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((19.0 * uPixelRatio) / -mv.z, 1.3, 4.6);
          vAlpha = smoothstep(48.0, 5.0, -mv.z) * (0.32 + 0.26 * sin(uTime * 0.8 + aPhase));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float soft = smoothstep(0.5, 0.04, d);
          gl_FragColor = vec4(0.88, 0.93, 1.0, soft * vAlpha);
        }
      `,
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    /* ---------- Utilitários: displays OLED, placas arquitetônicas e metais ---------- */
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    function loadScreenTexture(url) {
      const tex = loader.load(url);
      if ('colorSpace' in tex && THREE.SRGBColorSpace) {
        tex.colorSpace = THREE.SRGBColorSpace;
      } else {
        tex.encoding = THREE.sRGBEncoding;
      }
      tex.anisotropy = maxAniso;
      return tex;
    }

    function makeOledMaterial(tex, intensity = 0.52) {
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: intensity,
        roughness: 0.58,
        metalness: 0.02,
      });
    }

    function createRoundedRectShape(w, h, r) {
      const s = new THREE.Shape();
      const x = -w / 2;
      const y = -h / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y);
      s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r);
      s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h);
      s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r);
      s.quadraticCurveTo(x, y, x + r, y);
      return s;
    }

    function makeArchSlabTexture(tag, title, subtitle, accentHex, aspect = 1.8) {
      const c = document.createElement('canvas');
      c.width = 768;
      c.height = Math.max(240, Math.round(768 / aspect));
      const ctx = c.getContext('2d');
      const compact = c.height < 320;

      ctx.fillStyle = '#0d121b';
      ctx.fillRect(0, 0, c.width, c.height);

      ctx.strokeStyle = 'rgba(255,255,255,0.055)';
      ctx.lineWidth = 1;
      for (let x = 32; x < c.width; x += 48) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke();
      }
      for (let y = 32; y < c.height; y += 48) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke();
      }

      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(14, 14, c.width - 28, c.height - 28);

      ctx.fillStyle = accentHex;
      ctx.font = `600 ${compact ? 19 : 22}px "IBM Plex Mono", monospace`;
      ctx.fillText(tag, 42, compact ? 62 : 74);

      ctx.fillStyle = '#f3f6fb';
      ctx.font = `700 ${compact ? 36 : 40}px "Instrument Sans", system-ui, sans-serif`;
      ctx.fillText(title, 42, compact ? 116 : 134);

      ctx.fillStyle = '#b4c0d4';
      ctx.font = `400 ${compact ? 22 : 24}px "IBM Plex Mono", monospace`;
      subtitle.split('\n').forEach((ln, i) => ctx.fillText(ln, 42, (compact ? 168 : 198) + i * (compact ? 34 : 42)));

      const tex = new THREE.CanvasTexture(c);
      if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      return tex;
    }

    function createArchLayerMesh(w, h, tag, title, subtitle, accentHex, alwaysVisible = false) {
      const tex = makeArchSlabTexture(tag, title, subtitle, accentHex, w / h);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.78,
        roughness: 0.25,
        metalness: 0.15,
        transparent: true,
        opacity: alwaysVisible ? 0.96 : 0.0,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), mat);
      mesh.userData.mat = mat;
      mesh.visible = alwaysVisible;
      return mesh;
    }

    function createPedestal(radius = 2.15, glowHex = 0x5b84ff) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.1, 0.16, 56),
        concreteMat
      );
      base.position.y = -1.82;
      g.add(base);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 1.0, 0.022, 16, 72),
        new THREE.MeshBasicMaterial({ color: glowHex, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -1.73;
      g.add(ring);
      return g;
    }

    const metalDark = new THREE.MeshStandardMaterial({
      color: 0x252c3b,
      roughness: 0.22,
      metalness: 0.9,
    });
    const metalLight = new THREE.MeshStandardMaterial({
      color: 0xd0d9ea,
      roughness: 0.16,
      metalness: 0.94,
    });

    /* ---------- 6. ESTAÇÃO 0 (z = 0): ASTROLÁBIO ESCULTÓRICO + NÚCLEO FRESNEL ---------- */
    const heroGroup = new THREE.Group();
    heroGroup.position.set(2.35, 0.5, 0);
    scene.add(heroGroup);

    const heroPedestal = createPedestal(2.15, 0x6b94ff);
    heroPedestal.position.y = -0.5;
    heroGroup.add(heroPedestal);

    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.052, 24, 96), metalDark);
    const ringMid = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.038, 20, 88), metalLight);
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.026, 18, 72), metalDark);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.09), metalLight);
      tick.position.set(Math.cos(ang) * 1.98, Math.sin(ang) * 1.98, 0);
      tick.rotation.z = ang;
      ringOuter.add(tick);
    }
    heroGroup.add(ringOuter, ringMid, ringInner);

    // Núcleo de cristal refrativo com shader Fresnel vivo
    const coreUniforms = { uTime: { value: 0 } };
    const coreShaderMat = new THREE.ShaderMaterial({
      uniforms: coreUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vPos;
        void main() {
          vec3 p = position;
          float wave = sin(p.x * 3.5 + uTime * 1.1) * cos(p.y * 3.5 - uTime * 0.9) * 0.045;
          p += normal * wave;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          vPos = p;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vPos;
        void main() {
          float fres = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.4);
          vec3 deep = vec3(0.08, 0.16, 0.42);
          vec3 mid = vec3(0.26, 0.48, 0.98);
          vec3 rim = vec3(0.86, 0.92, 1.0);
          vec3 warm = vec3(0.95, 0.72, 0.56);
          float band = 0.5 + 0.5 * sin(vPos.y * 4.5 + uTime * 0.8);
          vec3 col = mix(deep, mid, 0.35 + 0.45 * fres);
          col = mix(col, mix(rim, warm, band * 0.28), fres * 0.92);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 3), coreShaderMat);
    const coreWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.9, 1),
      new THREE.MeshBasicMaterial({ color: 0xa6c4ff, wireframe: true, transparent: true, opacity: 0.3 })
    );
    heroGroup.add(coreMesh, coreWire);

    /* ---------- 7. ESTAÇÃO 1 (z = -28): PELLUM ---------- */
    const pellumGroup = new THREE.Group();
    pellumGroup.position.set(2.25, 0.35, -28);
    scene.add(pellumGroup);

    const pellumMain = new THREE.Group();
    const pBevel = new THREE.Mesh(new THREE.BoxGeometry(4.52, 2.88, 0.07), trimMat);
    pBevel.position.z = -0.02;
    const pFrame = new THREE.Mesh(new THREE.BoxGeometry(4.44, 2.82, 0.12), metalDark);
    const pScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.24, 2.65),
      makeOledMaterial(loadScreenTexture('assets/pellum-showcase.png'), 0.44)
    );
    pScreen.position.z = 0.068;
    pellumMain.add(pBevel, pFrame, pScreen);
    pellumGroup.add(pellumMain);

    const pellumLayer1 = createArchLayerMesh(
      3.4, 1.95,
      'CAMADA 02 · SERVIDOR',
      'RPCs Transacionais',
      'Escritas atômicas + controle de\nconcorrência otimista por registro.',
      '#4d8b6b'
    );
    const pellumLayer2 = createArchLayerMesh(
      3.4, 1.95,
      'CAMADA 03 · BANCO',
      'PostgreSQL · RLS',
      'Isolamento multi-tenant no banco:\ncada clínica lê apenas seus dados.',
      '#6ec496'
    );
    pellumGroup.add(pellumLayer1, pellumLayer2);

    /* ---------- 8. ESTAÇÃO 2 (z = -56): STUDIO DINHA AQUINO ---------- */
    const studioGroup = new THREE.Group();
    studioGroup.position.set(-2.2, 0.35, -56);
    scene.add(studioGroup);

    function buildPhone3D(texUrl) {
      const phone = new THREE.Group();
      const bodyGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.44, 2.98, 0.18), {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 4,
      });
      bodyGeo.center();
      const body = new THREE.Mesh(bodyGeo, metalDark);
      const rim = new THREE.Mesh(
        new THREE.PlaneGeometry(1.32, 2.78),
        new THREE.MeshBasicMaterial({ color: 0x111318 })
      );
      rim.position.z = 0.079;
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.27, 2.73),
        makeOledMaterial(loadScreenTexture(texUrl), 0.44)
      );
      screen.position.z = 0.084;
      phone.add(body, rim, screen);
      return phone;
    }

    const phoneA = buildPhone3D('assets/studio-inicio.jpg');
    phoneA.position.set(-0.82, 0.12, 0.22);
    phoneA.rotation.y = 0.18;

    const phoneB = buildPhone3D('assets/studio-servicos.jpg');
    phoneB.position.set(0.88, -0.16, -0.22);
    phoneB.rotation.y = -0.18;

    const pixHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.12, 0.024, 16, 84),
      new THREE.MeshBasicMaterial({ color: 0xe287a4, transparent: true, opacity: 0.65 })
    );
    pixHalo.position.set(0, 0, -0.58);
    pixHalo.rotation.x = 0.2;

    const studioArchLayer = createArchLayerMesh(
      3.45, 2.0,
      'PAGAMENTO + BANCO',
      'Pix EMV + RPC Seguro',
      'BR Code CRC16-CCITT escrito à mão\nSECURITY DEFINER · Fuso Brasília',
      '#de7798'
    );
    studioGroup.add(phoneA, phoneB, pixHalo, studioArchLayer);

    /* ---------- 9. ESTAÇÃO 3 (z = -84): SOMA ---------- */
    const somaGroup = new THREE.Group();
    somaGroup.position.set(2.25, 0.35, -84);
    scene.add(somaGroup);

    const somaMain = new THREE.Group();
    const sFrame = new THREE.Mesh(new THREE.BoxGeometry(3.65, 3.05, 0.12), metalDark);
    const sScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.46, 2.86),
      makeOledMaterial(loadScreenTexture('assets/soma-ia.png'), 0.48)
    );
    sScreen.position.z = 0.068;
    somaMain.add(sFrame, sScreen);

    const somaSub = new THREE.Group();
    const subFrame = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.38, 0.08), trimMat);
    const subScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.32, 1.25),
      makeOledMaterial(loadScreenTexture('assets/soma-resumo.png'), 0.44)
    );
    subScreen.position.z = 0.048;
    somaSub.add(subFrame, subScreen);
    somaSub.position.set(-1.32, -1.16, 0.62);
    somaSub.rotation.y = 0.14;

    const somaArchLayer = createArchLayerMesh(
      3.45, 2.0,
      'IA + SINCRONIZAÇÃO',
      'Edge Function · Gemini',
      'Saída JSON estruturada validada\n219 syncs + 25 testes automatizados',
      '#4ad389'
    );

    const syncCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-1.32, -0.45, 0.55),
      new THREE.Vector3(-0.2, 1.88, 0.95),
      new THREE.Vector3(1.42, 0.92, 0.14)
    );
    const syncArc = new THREE.Mesh(
      new THREE.TubeGeometry(syncCurve, 44, 0.018, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x52e593, transparent: true, opacity: 0.78 })
    );
    const syncPulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xd8ffe8 })
    );

    somaGroup.add(somaMain, somaSub, somaArchLayer, syncArc, syncPulse);

    /* ---------- 10. ESTAÇÃO 4 (z = -112): AQUINO CODE (Display OLED dinâmico) ---------- */
    const hubGroup = new THREE.Group();
    hubGroup.position.set(-2.15, 0.35, -112);
    scene.add(hubGroup);

    const hubCanvas = document.createElement('canvas');
    hubCanvas.width = 1024;
    hubCanvas.height = 640;
    const hubCtx = hubCanvas.getContext('2d');
    const hubTex = new THREE.CanvasTexture(hubCanvas);
    if ('colorSpace' in hubTex && THREE.SRGBColorSpace) hubTex.colorSpace = THREE.SRGBColorSpace;
    hubTex.anisotropy = maxAniso;

    let currentProto = 'claude';
    function drawHubCanvas(proto) {
      currentProto = proto;
      const isClaude = proto === 'claude';
      const accent = isClaude ? '#f2a16b' : '#7ea6ff';

      hubCtx.fillStyle = '#0e121a';
      hubCtx.fillRect(0, 0, 1024, 640);

      hubCtx.fillStyle = '#171d29';
      hubCtx.fillRect(0, 0, 1024, 74);
      hubCtx.fillStyle = accent;
      hubCtx.fillRect(0, 72, 1024, 3);

      hubCtx.fillStyle = '#c0cbd9';
      hubCtx.font = '500 22px "IBM Plex Mono", monospace';
      hubCtx.fillText('127.0.0.1:3777  ·  Node.js 22 (zero deps)', 34, 45);

      hubCtx.fillStyle = accent;
      hubCtx.font = '700 22px "IBM Plex Mono", monospace';
      hubCtx.textAlign = 'right';
      hubCtx.fillText(isClaude ? 'CLAUDE · STREAM-JSON' : 'AGY · JSON-RPC / ACP', 990, 45);
      hubCtx.textAlign = 'left';

      const rows = isClaude
        ? [
            ['transport', 'stdin / stdout  (spawn sem shell)'],
            ['storage', 'node:sqlite  ·  data/hub.db local'],
            ['guardrail', 'cartão de aprovação antes de editar'],
          ]
        : [
            ['transport', 'JSON-RPC 2.0 sobre stdin / stdout'],
            ['browser', 'CDP ao vivo exposto via servidor MCP'],
            ['tests', 'node:test por módulo + GitHub Actions'],
          ];

      rows.forEach(([k, v], i) => {
        const y = 132 + i * 44;
        hubCtx.fillStyle = '#8b99b0';
        hubCtx.font = '500 21px "IBM Plex Mono", monospace';
        hubCtx.fillText(k, 38, y);
        hubCtx.fillStyle = '#f3f6fb';
        hubCtx.fillText(v, 198, y);
      });

      hubCtx.fillStyle = '#131926';
      hubCtx.fillRect(36, 274, 952, 326);
      hubCtx.strokeStyle = accent;
      hubCtx.lineWidth = 3;
      hubCtx.strokeRect(36, 274, 952, 326);

      hubCtx.fillStyle = '#1c2436';
      hubCtx.fillRect(38, 276, 948, 52);
      hubCtx.fillStyle = '#ffffff';
      hubCtx.font = '600 22px "IBM Plex Mono", monospace';
      hubCtx.fillText(isClaude ? 'src/fs.js' : 'src/models.js', 58, 310);
      hubCtx.fillStyle = accent;
      hubCtx.textAlign = 'right';
      hubCtx.fillText('AGUARDANDO APROVAÇÃO', 964, 310);
      hubCtx.textAlign = 'left';

      const diff = isClaude
        ? [
            ['#a8b5c9', '  const full = path.resolve(root, rel);'],
            ['#fda4af', "- if (!full.startsWith(root)) throw new Error('denied');"],
            ['#86efac', '+ const relPath = path.relative(root, full);'],
            ['#86efac', "+ if (relPath.startsWith('..') || path.isAbsolute(relPath))"],
            ['#86efac', "+   throw new Error('Caminho fora do workspace');"],
          ]
        : [
            ['#a8b5c9', "  const req = { jsonrpc: '2.0', id: ++seq, method, params };"],
            ['#fda4af', '- proc.stdin.write(JSON.stringify(req));'],
            ['#86efac', "+ if (!proc.stdin.writable) throw new Error('CLI encerrado');"],
            ['#86efac', "+ proc.stdin.write(JSON.stringify(req) + '\\n');"],
            ['#a8b5c9', '  return pending.set(req.id, { resolve, reject });'],
          ];

      hubCtx.font = '500 20px "IBM Plex Mono", monospace';
      diff.forEach(([color, line], i) => {
        hubCtx.fillStyle = color;
        hubCtx.fillText(line, 58, 376 + i * 42);
      });

      hubTex.needsUpdate = true;
    }
    drawHubCanvas('claude');

    const hubMain = new THREE.Group();
    const hubBevel = new THREE.Mesh(new THREE.BoxGeometry(4.52, 2.88, 0.08), trimMat);
    hubBevel.position.z = -0.02;
    const hubFrame = new THREE.Mesh(new THREE.BoxGeometry(4.44, 2.82, 0.14), metalDark);
    const hubScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.24, 2.65),
      makeOledMaterial(hubTex, 0.94)
    );
    hubScreen.position.z = 0.082;
    hubMain.add(hubBevel, hubFrame, hubScreen);

    const satMatClaude = new THREE.MeshStandardMaterial({
      color: 0xf2a16b, emissive: 0xd97336, emissiveIntensity: 1.0, roughness: 0.25, metalness: 0.7,
    });
    const satMatAgy = new THREE.MeshStandardMaterial({
      color: 0x7ea6ff, emissive: 0x2d66eb, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.7,
    });
    const satClaude = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), satMatClaude);
    satClaude.position.set(-1.95, 1.72, 0.28);
    const satAgy = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), satMatAgy);
    satAgy.position.set(1.95, 1.72, 0.28);

    const hubArchLayer = createArchLayerMesh(
      3.45, 2.0,
      'ZERO DEPENDÊNCIAS NPM',
      'Node.js 22 Nativo',
      'node:http + node:sqlite + node:test\n127.0.0.1 · CDP & MCP server',
      '#7ea6ff'
    );

    hubGroup.add(hubMain, satClaude, satAgy, hubArchLayer);

    /* ---------- 11. ESTAÇÃO 5 (z = -140): EXPERIÊNCIA INSS (Pilha Java / Spring Boot) ---------- */
    const expGroup = new THREE.Group();
    expGroup.position.set(2.45, 0.25, -140);
    scene.add(expGroup);

    const expLabels = [
      ['INTERFACE', 'React + TypeScript', 'SPA · Fiscalização de Contratos', '#6ea8ff'],
      ['BACK-END', 'Spring Boot 3 · Java 21', 'Monólito Modular · OpenAPI · RBAC', '#4280ff'],
      ['DADOS', 'PostgreSQL 16 + Flyway', 'Auditoria Imutável · Empenhos', '#2963e8'],
    ];
    const expSlabs = expLabels.map(([tag, t, s, c], idx) => {
      const m = createArchLayerMesh(3.6, 1.24, tag, t, s, c, true);
      m.position.set(0, 1.28 - idx * 1.32, idx * -0.18);
      m.rotation.y = -0.22;
      expGroup.add(m);
      return m;
    });

    /* ---------- 12. ESTAÇÃO 7 (z = -190): PORTAL FINAL MONUMENTAL ---------- */
    const finalGroup = new THREE.Group();
    finalGroup.position.set(0, 0.9, -190);
    scene.add(finalGroup);

    const portalRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.35, 0.065, 24, 110),
      metalLight
    );
    const portalGlow = new THREE.Mesh(
      new THREE.TorusGeometry(2.8, 0.028, 16, 96),
      new THREE.MeshBasicMaterial({ color: 0x7ea6ff, transparent: true, opacity: 0.72 })
    );
    const portalPedestal = createPedestal(3.4, 0x7ea6ff);
    portalPedestal.position.y = -0.9;
    finalGroup.add(portalRing, portalGlow, portalPedestal);

    /* ---------- 13. Estações de Câmera (8 salas bem espaçadas) ---------- */
    const stationsWide = [
      { cam: [-0.45, 1.1, 7.6],   look: [0.65, 0.45, 0.0],     accent: 0x5b84ff, focusX: 2.35,  focusZ: 0 },
      { cam: [-0.4, 0.72, -21.0], look: [0.55, 0.35, -28.0],   accent: 0x4d8b6b, focusX: 2.25,  focusZ: -28 },
      { cam: [0.5, 0.68, -49.0],  look: [-0.55, 0.35, -56.0],  accent: 0xd87092, focusX: -2.2,  focusZ: -56 },
      { cam: [-0.4, 0.72, -77.0], look: [0.55, 0.35, -84.0],   accent: 0x43ca80, focusX: 2.25,  focusZ: -84 },
      { cam: [0.5, 0.72, -104.8], look: [-0.55, 0.35, -112.0], accent: 0xeb955e, focusX: -2.15, focusZ: -112 },
      { cam: [-0.5, 0.9, -132.8], look: [0.65, 0.3, -140.0],   accent: 0x4280ff, focusX: 2.45,  focusZ: -140 },
      { cam: [0.0, 2.4, -158.0],  look: [0.0, 0.55, -172.0],   accent: 0x6285d8, focusX: 0.0,   focusZ: -166 },
      { cam: [0.0, 1.1, -180.6],  look: [0.0, 0.92, -190.0],   accent: 0x739bff, focusX: 0.0,   focusZ: -190 },
    ];

    // Mobile: câmera mais recuada e olhando para baixo para enquadrar a obra inteira na metade superior
    const stationsTall = [
      { cam: [2.35, 0.55, 11.4],   look: [2.35, -0.95, 0.0],    accent: 0x5b84ff, focusX: 2.35,  focusZ: 0 },
      { cam: [2.25, 0.4, -17.2],   look: [2.25, -1.05, -28.0],  accent: 0x4d8b6b, focusX: 2.25,  focusZ: -28 },
      { cam: [-2.2, 0.4, -45.4],   look: [-2.2, -1.05, -56.0],  accent: 0xd87092, focusX: -2.2,  focusZ: -56 },
      { cam: [2.25, 0.4, -73.0],   look: [2.25, -1.05, -84.0],  accent: 0x43ca80, focusX: 2.25,  focusZ: -84 },
      { cam: [-2.15, 0.4, -100.8], look: [-2.15, -1.05, -112.0], accent: 0xeb955e, focusX: -2.15, focusZ: -112 },
      { cam: [2.45, 0.5, -129.0],  look: [2.45, -0.95, -140.0], accent: 0x4280ff, focusX: 2.45,  focusZ: -140 },
      { cam: [0.0, 2.3, -156.5],   look: [0.0, 0.35, -172.0],   accent: 0x6285d8, focusX: 0.0,   focusZ: -166 },
      { cam: [0.0, 1.0, -178.4],   look: [0.0, 0.85, -190.0],   accent: 0x739bff, focusX: 0.0,   focusZ: -190 },
    ];

    const exploded = { pellum: 0, studio: 0, soma: 0, hub: 0 };
    const explodedTarget = { pellum: 0, studio: 0, soma: 0, hub: 0 };

    const state = {
      k: 0,
      kSmooth: 0,
      mouseX: 0,
      mouseY: 0,
      dragYaw: 0,
      dragPitch: 0,
      dragYawTarget: 0,
      dragPitchTarget: 0,
      intro: reduceMotion ? 1 : 0,
      paused: false,
    };

    const tmpCam = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const tmpColorA = new THREE.Color();
    const tmpColorB = new THREE.Color();
    const activeColor = new THREE.Color(0x5b84ff);

    function resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, w < 900 ? 1.4 : 1.75);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      postUniforms.uAspect.value = w / h;
      postUniforms.uTexel.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
      dustUniforms.uPixelRatio.value = dpr;

      if (rtScene) {
        rtScene.dispose();
        rtScene = new THREE.WebGLRenderTarget(
          Math.max(2, Math.floor(w * dpr)),
          Math.max(2, Math.floor(h * dpr)),
          { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: w < 900 ? 0 : 4 }
        );
        postUniforms.tDiffuse.value = rtScene.texture;
      }
    }

    function setSlabVisibility(mesh, amount) {
      mesh.visible = amount > 0.02;
      mesh.userData.mat.opacity = Math.min(0.98, amount * 1.15);
    }

    let lastNow = performance.now();
    const startNow = lastNow;
    let rafId = 0;

    function tick(now) {
      rafId = requestAnimationFrame(tick);
      if (state.paused) {
        lastNow = now;
        return;
      }

      const dt = Math.min(0.08, (now - lastNow) / 1000);
      lastNow = now;
      const time = (now - startNow) / 1000;

      if (state.intro < 1) {
        state.intro = Math.min(1, state.intro + dt * 0.78);
      }
      const introEase = 1 - Math.pow(1 - state.intro, 3);

      const prevK = state.kSmooth;
      state.kSmooth += (state.k - state.kSmooth) * (1 - Math.pow(0.0018, dt));
      const vel = (state.kSmooth - prevK) / Math.max(dt, 0.008);

      const dragAlpha = 1 - Math.pow(0.004, dt);
      state.dragYaw += (state.dragYawTarget - state.dragYaw) * dragAlpha;
      state.dragPitch += (state.dragPitchTarget - state.dragPitch) * dragAlpha;

      const expAlpha = 1 - Math.pow(0.002, dt);
      for (const key of Object.keys(exploded)) {
        exploded[key] += (explodedTarget[key] - exploded[key]) * expAlpha;
      }

      const list = window.innerWidth / window.innerHeight > 1.02 ? stationsWide : stationsTall;
      const maxIdx = list.length - 1;
      const kc = Math.max(0, Math.min(maxIdx, state.kSmooth));
      const i0 = Math.floor(kc);
      const i1 = Math.min(maxIdx, i0 + 1);
      const f = kc - i0;
      const sf = f * f * (3 - 2 * f);

      const s0 = list[i0];
      const s1 = list[i1];

      tmpCam.set(
        s0.cam[0] + (s1.cam[0] - s0.cam[0]) * sf,
        s0.cam[1] + (s1.cam[1] - s0.cam[1]) * sf,
        s0.cam[2] + (s1.cam[2] - s0.cam[2]) * sf
      );
      tmpLook.set(
        s0.look[0] + (s1.look[0] - s0.look[0]) * sf,
        s0.look[1] + (s1.look[1] - s0.look[1]) * sf,
        s0.look[2] + (s1.look[2] - s0.look[2]) * sf
      );

      tmpCam.z += (1 - introEase) * 3.6;
      tmpCam.y += (1 - introEase) * 0.65;

      const activeExplode = Math.max(exploded.pellum, exploded.studio, exploded.soma, exploded.hub);
      const orbitSide = (i0 === 2 || i0 === 4) ? -1 : 1;
      const extraYaw = activeExplode * 0.24 * orbitSide + state.dragYaw;

      const offsetX = (reduceMotion ? 0 : state.mouseX * 0.45) + Math.sin(extraYaw) * 1.9;
      const offsetY = (reduceMotion ? 0 : state.mouseY * 0.26) + state.dragPitch * 1.05;

      camera.position.set(tmpCam.x + offsetX, tmpCam.y + offsetY, tmpCam.z - (1 - Math.cos(extraYaw)) * 0.7);
      camera.lookAt(tmpLook);

      const c0 = i0 === 4 ? (currentProto === 'claude' ? 0xeb955e : 0x5d8cff) : s0.accent;
      const c1 = i1 === 4 ? (currentProto === 'claude' ? 0xeb955e : 0x5d8cff) : s1.accent;
      tmpColorA.setHex(c0);
      tmpColorB.setHex(c1);
      activeColor.copy(tmpColorA).lerp(tmpColorB, sf);

      const focusX = s0.focusX + (s1.focusX - s0.focusX) * sf;
      const focusZ = s0.focusZ + (s1.focusZ - s0.focusZ) * sf;

      accentLight.color.copy(activeColor);
      accentLight.position.set(focusX * 0.9, 4.6, focusZ + 3.2);
      rimLight.position.set(-focusX - 3.2, 3.2, focusZ - 2.6);

      spotBeam.position.set(focusX, 3.35, focusZ);
      beamUniforms.uColor.value.copy(activeColor);

      floorUniforms.uTime.value = time;
      floorUniforms.uFocusX.value = focusX;
      floorUniforms.uFocusZ.value = focusZ;
      floorUniforms.uAccent.value.copy(activeColor);
      dustUniforms.uTime.value = time;
      coreUniforms.uTime.value = time;
      postUniforms.uTime.value = time;
      postUniforms.uVel.value = vel;

      portalStrips.forEach((sm) => sm.color.copy(activeColor).lerp(new THREE.Color(0xffffff), 0.55));

      const m = reduceMotion ? 0 : 1;

      // Isola cada instalação para evitar que a próxima sala vaze atrás do texto atual
      heroGroup.visible = kc < 1.15;
      pellumGroup.visible = kc > 0.25 && kc < 2.1;
      studioGroup.visible = kc > 1.25 && kc < 3.1;
      somaGroup.visible = kc > 2.25 && kc < 4.1;
      hubGroup.visible = kc > 3.25 && kc < 5.1;
      expGroup.visible = kc > 4.25 && kc < 6.2;
      finalGroup.visible = kc > 5.7;

      // 0. Astrolábio
      ringOuter.rotation.x = 0.45 + time * 0.14 * m + state.mouseY * 0.12 * m;
      ringOuter.rotation.y = time * 0.18 * m + state.mouseX * 0.22 * m;
      ringMid.rotation.y = -time * 0.26 * m;
      ringMid.rotation.z = 0.65 + time * 0.12 * m;
      ringInner.rotation.x = -time * 0.34 * m;
      ringInner.rotation.z = time * 0.2 * m;
      coreMesh.rotation.y = time * 0.24 * m;
      coreMesh.rotation.x = Math.sin(time * 0.35 * m) * 0.22;
      coreWire.rotation.copy(coreMesh.rotation);
      coreMesh.position.y = Math.sin(time * 0.9 * m) * 0.08;
      coreWire.position.y = coreMesh.position.y;

      // 1. Pellum — cascata diagonal 3D limpa ao explodir arquitetura
      const ep = exploded.pellum;
      pellumGroup.rotation.y = -0.16 + state.mouseX * 0.07 * m;
      pellumGroup.position.y = 0.35 + Math.sin(time * 0.7 * m) * 0.05;
      pellumMain.position.set(-ep * 0.75, ep * 0.75, -ep * 0.95);
      pellumMain.scale.setScalar(1 - ep * 0.24);
      pellumLayer1.position.set(ep * 0.55, ep * 0.2, ep * 0.25);
      pellumLayer2.position.set(ep * 1.05, -ep * 0.95, ep * 0.85);
      setSlabVisibility(pellumLayer1, ep);
      setSlabVisibility(pellumLayer2, ep);

      // 2. Studio Dinha Aquino
      const es = exploded.studio;
      studioGroup.rotation.y = 0.16 + state.mouseX * 0.07 * m;
      phoneA.position.set(-0.82 - es * 0.95, 0.12 + es * 0.35 + Math.sin(time * 0.85 * m) * 0.06, 0.22 - es * 0.55);
      phoneB.position.set(0.88 + es * 0.95, -0.16 + es * 0.35 + Math.cos(time * 0.85 * m) * 0.06, -0.22 - es * 0.55);
      pixHalo.rotation.z = time * 0.22 * m;
      studioArchLayer.position.set(0, -es * 0.42, es * 0.75);
      setSlabVisibility(studioArchLayer, es);

      // 3. Soma
      const eso = exploded.soma;
      somaGroup.rotation.y = -0.15 + state.mouseX * 0.07 * m;
      somaMain.position.set(-eso * 0.65, eso * 0.65, -eso * 0.95);
      somaMain.scale.setScalar(1 - eso * 0.22);
      somaSub.position.set(-1.32 - eso * 0.3, -1.16 + Math.sin(time * 0.9 * m) * 0.05, 0.62 - eso * 0.55);
      somaArchLayer.position.set(eso * 0.55, -eso * 0.25, eso * 0.88);
      setSlabVisibility(somaArchLayer, eso);
      syncPulse.position.copy(syncCurve.getPoint((time * 0.32 * m) % 1));

      // 4. Aquino Code
      const eh = exploded.hub;
      hubGroup.rotation.y = 0.15 + state.mouseX * 0.07 * m;
      hubMain.position.set(eh * 0.6, eh * 0.65, -eh * 0.9);
      hubMain.scale.setScalar(1 - eh * 0.22);
      hubArchLayer.position.set(-eh * 0.45, -eh * 0.35, eh * 0.85);
      setSlabVisibility(hubArchLayer, eh);
      satClaude.rotation.y = time * 0.6 * m;
      satClaude.position.y = 1.72 + Math.sin(time * 1.1 * m) * 0.1;
      satAgy.rotation.y = -time * 0.6 * m;
      satAgy.position.y = 1.72 + Math.cos(time * 1.1 * m) * 0.1;
      satMatClaude.emissiveIntensity = currentProto === 'claude' ? 1.2 : 0.22;
      satMatAgy.emissiveIntensity = currentProto === 'agy' ? 1.2 : 0.22;

      // 5. Experiência INSS
      expSlabs.forEach((slab, idx) => {
        slab.position.x = Math.sin(time * 0.55 * m + idx) * 0.06;
      });

      // 7. Portal final
      portalRing.rotation.z = time * 0.12 * m;
      portalGlow.rotation.z = -time * 0.18 * m;

      if (usePost && rtScene && postScene) {
        renderer.setRenderTarget(rtScene);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(postScene, postCam);
      } else {
        renderer.render(scene, camera);
      }
    }

    rafId = requestAnimationFrame(tick);

    return {
      setK(k) { state.k = k; },
      setMouse(x, y) { state.mouseX = x; state.mouseY = y; },
      setDrag(yaw, pitch) { state.dragYawTarget = yaw; state.dragPitchTarget = pitch; },
      setExploded(projectKey, isExploded) {
        if (projectKey in explodedTarget) {
          explodedTarget[projectKey] = isExploded ? 1 : 0;
        }
      },
      setHubProto(proto) {
        if (proto === 'claude' || proto === 'agy') {
          drawHubCanvas(proto);
        }
      },
      setPaused(flag) { state.paused = !!flag; },
      resize,
      destroy() {
        cancelAnimationFrame(rafId);
        if (rtScene) rtScene.dispose();
        renderer.dispose();
      },
    };
  }

  window.createGallery3D = createGallery3D;
})();
