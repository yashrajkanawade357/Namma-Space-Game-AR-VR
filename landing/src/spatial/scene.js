(() => {
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = window.NS;
  const D = window.NammaData.destinations;
  const THREE = window.THREE;

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true });
  } catch (e) {
    document.body.classList.add('nogl');
  }

  /* ---- Landing cosmic spatial portal ---- */
  const ls = new THREE.Scene();
  ls.fog = new THREE.FogExp2(0x06030d, 0.018);
  const lc = new THREE.PerspectiveCamera(46, 1, 0.1, 140);
  lc.position.set(0, 0, 12);

  ls.add(new THREE.AmbientLight(0x6e4cff, 0.8));
  const cyanLight = new THREE.PointLight(0x22d3ee, 3.2, 42);
  cyanLight.position.set(6, 4, 8);
  ls.add(cyanLight);
  const magLight = new THREE.PointLight(0xd946ef, 3.5, 42);
  magLight.position.set(-6, -3, 6);
  ls.add(magLight);

  // Multi-colored deep starfield + spatial point cloud
  const count = 2000;
  const posArr = new Float32Array(count * 3);
  const colArr = new Float32Array(count * 3);
  const palette = [
    new THREE.Color(0x22d3ee),
    new THREE.Color(0xa855f7),
    new THREE.Color(0xf472b6),
    new THREE.Color(0xe2e8f0),
  ];
  for (let i = 0; i < count; i++) {
    const r = 10 + Math.random() * 52;
    const a = Math.random() * Math.PI * 2;
    const b = Math.acos(2 * Math.random() - 1);
    posArr[i * 3] = r * Math.sin(b) * Math.cos(a);
    posArr[i * 3 + 1] = r * Math.cos(b);
    posArr[i * 3 + 2] = r * Math.sin(b) * Math.sin(a) - 10;
    const c = palette[i % palette.length];
    colArr[i * 3] = c.r;
    colArr[i * 3 + 1] = c.g;
    colArr[i * 3 + 2] = c.b;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  const stars = new THREE.Points(
    pg,
    new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }),
  );
  ls.add(stars);

  // Subtle 3D spatial portal rings + orbital lattice floating in deep space
  const portalGroup = new THREE.Group();
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.035, 16, 120),
    new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending }),
  );
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.6, 0.025, 16, 100),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending }),
  );
  innerRing.rotation.x = 0.35;
  const wireCage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(3.0, 2),
    new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.08 }),
  );
  portalGroup.add(outerRing, innerRing, wireCage);
  portalGroup.position.set(0, 0.3, -9);
  ls.add(portalGroup);

  let mx = 0;
  let my = 0;
  let trans = null;
  let busy = false;
  let lastT = performance.now();

  addEventListener('pointermove', (e) => {
    mx = e.clientX / innerWidth - 0.5;
    my = e.clientY / innerHeight - 0.5;
    document.documentElement.style.setProperty('--px', (e.clientX / innerWidth).toFixed(4));
    document.documentElement.style.setProperty('--py', (e.clientY / innerHeight).toFixed(4));
  });

  const ease3 = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const veil = $('#veil');

  function updLand(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000) * (reduce ? 0 : 1);
    lastT = now;
    const sy = scrollY;

    stars.rotation.y += dt * 0.025;
    stars.rotation.x = sy * 0.00018;
    outerRing.rotation.z += dt * 0.14;
    innerRing.rotation.z -= dt * 0.2;
    innerRing.rotation.y += dt * 0.08;
    wireCage.rotation.y -= dt * 0.06;
    wireCage.rotation.x += dt * 0.04;

    const targetX = mx * 1.1;
    const targetY = 0.3 - Math.min(sy, 2400) * 0.0018 - my * 0.8;
    portalGroup.position.x += (targetX - portalGroup.position.x) * 0.06;
    portalGroup.position.y += (targetY - portalGroup.position.y) * 0.06;

    if (trans) {
      const p = Math.min(1, (now - trans.t0) / 1150);
      const e = ease3(p);
      portalGroup.scale.setScalar(1 + e * 2.4);
      lc.position.set(mx * 0.5 + e * 2.2, -my * 0.4, 12 - e * 16);
      veil.style.transition = 'none';
      veil.style.opacity = p > 0.55 ? ((p - 0.55) / 0.45).toFixed(3) : 0;
      if (p >= 1) {
        const dest = trans.url || '/experience/';
        trans = null;
        location.assign(dest);
      }
    } else {
      lc.position.set(mx * 0.7, -my * 0.45, 12);
    }
    lc.lookAt(mx * 0.3, -my * 0.2, -6);
  }

  function enter(url) {
    const target = typeof url === 'string' && url ? url : '/experience/';
    if (busy) return;
    busy = true;
    if (!renderer || reduce) {
      location.assign(target);
      return;
    }
    document.body.classList.add('leaving');
    trans = { t0: performance.now(), url: target };
  }

  /* ---- Fallback corridor (kept for #exp mode) ---- */
  const es = new THREE.Scene();
  es.background = new THREE.Color(0x07080d);
  es.fog = new THREE.Fog(0x07080d, 6, 34);
  const ec = new THREE.PerspectiveCamera(72, 1, 0.05, 80);
  ec.rotation.order = 'YXZ';
  const P = { x: 0, z: -2, yaw: 0, pitch: 0 };
  const K = {};
  let built = false;
  function buildExp() {
    const wallM = new THREE.MeshStandardMaterial({ color: 0x8e97ad, roughness: 0.8 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 36), wallM);
    floor.position.set(0, -0.05, -18);
    es.add(floor, new THREE.HemisphereLight(0x8fa0c8, 0x1a1d28, 0.7));
  }
  function updExp(dt) {
    const f = (K.w || K.arrowup ? 1 : 0) - (K.s || K.arrowdown ? 1 : 0);
    const sd = (K.d ? 1 : 0) - (K.a ? 1 : 0);
    if (f || sd) {
      const s = 2.6 * dt;
      P.x += (-Math.sin(P.yaw) * f + Math.cos(P.yaw) * sd) * s;
      P.z += (-Math.cos(P.yaw) * f - Math.sin(P.yaw) * sd) * s;
    }
    ec.position.set(P.x, 1.6, P.z);
    ec.rotation.set(P.pitch, P.yaw, 0);
  }

  addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('exp') || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    K[k] = true;
  });
  addEventListener('keyup', (e) => {
    delete K[e.key.toLowerCase()];
  });

  function resize() {
    if (!renderer) return;
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    lc.aspect = w / h;
    lc.updateProjectionMatrix();
    ec.aspect = w / h;
    ec.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  let prev = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (!renderer) return;
    if (document.body.classList.contains('exp')) {
      updExp(dt);
      renderer.render(es, ec);
    } else {
      updLand(now);
      renderer.render(ls, lc);
    }
  }
  requestAnimationFrame(loop);

  function route() {
    const exp = location.hash === '#exp';
    document.body.classList.toggle('exp', exp);
    if (exp && !built) {
      built = true;
      buildExp();
    }
    dispatchEvent(new CustomEvent('nsmode', { detail: exp ? 'exp' : 'land' }));
  }
  addEventListener('hashchange', route);
  route();

  NS.enter = enter;
  NS.go = () => {};
  NS.key = (k, v) => {
    K[k] = !!v;
  };
  NS.reset = () => {
    P.x = 0;
    P.z = -2;
    P.yaw = 0;
    P.pitch = 0;
  };
  void D;
})();
