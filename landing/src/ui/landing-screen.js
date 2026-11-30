(() => {
  const { h, useEffect, useRef, M, Card, Section, Button, enterButton } = window.NammaUI;

  const STACK = [
    'Three.js WebGL',
    'React Three Fiber',
    'Recast / Detour WASM',
    'three-mesh-bvh',
    'Spark Gaussian Splats',
    'Fuse.js Spatial Search',
    'Scaniverse 4K Pipeline',
    'In-App POI Tagging',
  ];

  const Nav = () =>
    h(
      'div',
      { className: 'navw' },
      h(
        M.nav,
        { className: 'glass', initial: { y: -28, opacity: 0 }, animate: { y: 0, opacity: 1 }, transition: { duration: 0.65 } },
        h(
          'a',
          { className: 'logo', href: '#hero' },
          h('span', { className: 'logo-mark', 'aria-hidden': 'true' }, '◈'),
          'DOORWAY',
        ),
        h(
          'div',
          { className: 'nl' },
          h('a', { href: '#modes' }, 'Live Modes'),
          h('a', { href: '#engine' }, 'Spatial Engine'),
          h('a', { href: '#roadmap' }, 'Roadmap'),
        ),
        enterButton('Step Inside ↗', 'p'),
      ),
    );

  const ScrollStamp = () =>
    h(
      'a',
      { href: '#modes', className: 'scroll-stamp', 'aria-label': 'Scroll to explore features' },
      h(
        'svg',
        { className: 'ring', viewBox: '0 0 100 100', 'aria-hidden': 'true' },
        h('defs', null, h('path', { id: 'scrollPath', d: 'M 50,50 m -36,0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0' })),
        h(
          'text',
          { fill: '#c4b5fd', fontSize: '9.5', letterSpacing: '3.2', fontFamily: 'JetBrains Mono, monospace' },
          h('textPath', { href: '#scrollPath' }, 'SCROLL DOWN • EXPLORE • '),
        ),
      ),
      h(
        'svg',
        { width: '18', height: '18', viewBox: '0 0 24 24', fill: 'none', stroke: '#22d3ee', strokeWidth: '2.2', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 5v14M5 12l7 7 7-7' }),
      ),
    );

  function Hero() {
    const heroRef = useRef(null);
    useEffect(() => {
      const gsap = window.gsap;
      if (!gsap || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const ctx = gsap.context(() => {
        gsap.from('.hero-anim', { y: 24, opacity: 0, duration: 0.85, stagger: 0.08, ease: 'power3.out', clearProps: 'transform' });
        gsap.from('.hero-hud-anim', { x: -24, opacity: 0, duration: 0.85, stagger: 0.1, delay: 0.15, ease: 'power3.out', clearProps: 'transform' });
      }, heroRef);
      return () => ctx.revert();
    }, []);

    return h(
      'header',
      { id: 'hero', ref: heroRef },
      h('div', { className: 'hero-aura', 'aria-hidden': 'true' }),
      h(
        'div',
        { className: 'hero-back-text', 'aria-hidden': 'true' },
        h('div', { className: 'hero-giant hero-anim' }, 'DOORWAY'),
      ),
      h(
        'div',
        { className: 'hero-inner' },
        h(
          'div',
          { className: 'hero-left-col' },
          h(
            'div',
            { className: 'eyebrow-pill mono hero-hud-anim' },
            h('span', { className: 'pulse-dot' }),
            'NAMMA SPACE · IIT BOMBAY',
          ),
          h(
            'div',
            { className: 'hero-steps mono hero-hud-anim' },
            h('div', { className: 'hero-step-pill' }, h('b', null, '01'), 'Scan'),
            h('div', { className: 'hero-step-pill' }, h('b', null, '02'), 'Tag POIs'),
            h('div', { className: 'hero-step-pill' }, h('b', null, '03'), 'Navigate'),
          ),
          h(
            'div',
            { className: 'glass hero-mini-hud hero-hud-anim' },
            h('span', { className: 'logo-mark', 'aria-hidden': 'true' }, '3D'),
            h('div', null, h('strong', null, 'Spatial Twin Active'), h('span', null, 'BVH Collision · 4K Scaniverse Mesh')),
          ),
          h(
            'div',
            { className: 'glass hud-stat hero-hud-anim' },
            h(
              'div',
              { className: 'hud-stat-top' },
              h('div', { className: 'dots-stack', 'aria-hidden': 'true' }, h('span', null, '3D'), h('span', null, 'AI'), h('span', null, 'AR')),
              h('span', { className: 'mono', style: { fontSize: '11px', color: '#22d3ee' } }, 'ROUND 2 LIVE'),
            ),
            h('div', { className: 'num grad-txt' }, '552 Routes'),
            h('p', null, 'Verified obstacle-free paths across 24 tagged places in the live home scan.'),
          ),
        ),
        h('div', { className: 'hero-spacer', 'aria-hidden': 'true' }),
        h(
          'div',
          { className: 'hero-copy' },
          h(
            'h1',
            { className: 'hero-anim' },
            'Explore Beyond ',
            h('span', { className: 'grad-txt' }, 'Physical Walls.'),
          ),
          h(
            'p',
            { className: 'sub hero-anim' },
            'One smartphone capture becomes a photorealistic 3D digital twin—with BVH wall collision, fuzzy spatial search, interactive floor maps, and Recast turn-by-turn navigation.',
          ),
          h(
            'div',
            { className: 'cta-row hero-anim' },
            enterButton('Explore 3D Twin ↗', 'p', '/experience/'),
            h(
              Button,
              { cls: 'ghost', url: '/experience/?edit=1' },
              h('span', { className: 'play-dot', 'aria-hidden': 'true' }, '⌖'),
              'Tag Studio',
            ),
          ),
          h(
            'div',
            { className: 'hero-hud hero-anim', style: { marginTop: '14px' } },
            h('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--muted)' } }, 'SCROLL TO ANIMATE EXPLORER ↓'),
            h(ScrollStamp),
          ),
        ),
      ),
      h(
        'div',
        { className: 'marquee-wrap', 'aria-label': 'Technology stack' },
        h(
          'div',
          { className: 'marquee-track' },
          [...STACK, ...STACK].map((item, idx) => h('div', { className: 'tech-pill mono', key: `${item}-${idx}` }, h('i'), item)),
        ),
      ),
    );
  }

  function Landing() {
    const rootRef = useRef(null);
    useEffect(() => {
      const gsap = window.gsap;
      const ScrollTrigger = window.ScrollTrigger;
      if (!gsap || !ScrollTrigger || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        // Scroll-driven choreography: explorer stays centered in #hero, then moves cleanly into the open side lane of each section
        gsap.set('.hero-man-stage', { xPercent: -50, x: 0, scale: 1, opacity: 1 });
        gsap.fromTo(
          '.hero-back-text',
          { y: 0, scale: 1, opacity: 1 },
          {
            y: -110,
            scale: 1.08,
            opacity: 0.06,
            ease: 'none',
            scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.8 },
          },
        );

        const moveStage = (trigger, xFn, extra = {}) =>
          gsap.to('.hero-man-stage', {
            x: xFn,
            scale: 0.86,
            opacity: 0.96,
            ease: 'power2.out',
            immediateRender: false,
            scrollTrigger: {
              trigger,
              start: 'top 72%',
              end: 'top 25%',
              scrub: 0.85,
            },
            ...extra,
          });

        // #modes has cards on left -> explorer stands cleanly on the right
        moveStage('#modes', () => (innerWidth > 1060 ? innerWidth * 0.30 : 0));
        // #engine has cards on right -> explorer glides cleanly to the left
        moveStage('#engine', () => (innerWidth > 1060 ? -innerWidth * 0.30 : 0));
        // #roadmap has cards on left -> explorer glides back to the right
        moveStage('#roadmap', () => (innerWidth > 1060 ? innerWidth * 0.30 : 0));
        // #final-cta is centered -> explorer fades out cleanly
        gsap.to('.hero-man-stage', {
          opacity: 0,
          y: 48,
          ease: 'power1.in',
          immediateRender: false,
          scrollTrigger: { trigger: '#final-cta', start: 'top 82%', end: 'top 42%', scrub: 0.6 },
        });

        document.querySelectorAll('[data-count]').forEach((el) => {
          const target = Number(el.getAttribute('data-count'));
          const suffix = el.getAttribute('data-suffix') || '';
          const decimals = Number(el.getAttribute('data-decimals') || 0);
          const obj = { v: 0 };
          gsap.to(obj, {
            v: target,
            duration: 1.3,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 88%', once: true },
            onUpdate: () => {
              el.textContent = obj.v.toFixed(decimals) + suffix;
            },
          });
        });
      }, rootRef);
      return () => ctx.revert();
    }, []);

    return h(
      'div',
      { id: 'land', ref: rootRef },
      h(
        'div',
        { className: 'hero-man-stage', 'aria-hidden': 'true' },
        h('img', { src: '/assets/hero-man.png', alt: '' }),
      ),
      h(Nav),
      h(Hero),
      h(
        Section,
        { id: 'modes', idx: '01 · Interactive Modes', t: 'Jump straight into the live digital twin.', cls: 'lane-left' },
        h(
          'div',
          { className: 'grid-3' },
          h(
            Card,
            { i: 0 },
            h(
              'div',
              null,
              h('span', { className: 'tag live mono' }, 'FREE ROAM'),
              h('h3', null, 'First-Person Walkthrough'),
              h('p', { className: 'sm' }, 'Walk through the living room, dining area, and connected bedroom with WASD or touch controls, interactive SVG floor map, and wall collision.'),
            ),
            h('button', { type: 'button', className: 'mode-link', onClick: () => window.NS.enter('/experience/') }, 'Launch walkthrough ', h('span', null, '→')),
          ),
          h(
            Card,
            { i: 1 },
            h(
              'div',
              null,
              h('span', { className: 'tag ok mono' }, 'PATHFINDING'),
              h('h3', null, 'Guided Route & Auto-Walk'),
              h('p', { className: 'sm' }, 'Opens straight into turn-by-turn Recast/Detour floor directions to the bedroom bed, with animated floor chevrons, jump-there, and auto-walk (G).'),
            ),
            h('button', { type: 'button', className: 'mode-link', onClick: () => window.NS.enter('/experience/?poi=bedroom-bed') }, 'Route to Bed ', h('span', null, '→')),
          ),
          h(
            Card,
            { i: 2 },
            h(
              'div',
              null,
              h('span', { className: 'tag ok mono' }, 'JUDGE STUDIO'),
              h('h3', null, 'In-App POI Tagging'),
              h('p', { className: 'sm' }, 'Click any point on the scan in overview mode to drop labels, draw clickable room polygons, search aliases, and export pois.json live.'),
            ),
            h('button', { type: 'button', className: 'mode-link', onClick: () => window.NS.enter('/experience/?edit=1') }, 'Open Tagging Studio ', h('span', null, '→')),
          ),
        ),
      ),
      h(
        Section,
        { id: 'engine', idx: '02 · Spatial Engine', t: 'Two representations. One coherent indoor world.', cls: 'lane-right' },
        h(
          'div',
          { className: 'grid' },
          h(
            Card,
            { i: 0 },
            h('div', { className: 'big', 'data-count': '24', 'data-decimals': '0' }, '24'),
            h('h3', { style: { marginTop: '10px' } }, 'Tagged Places'),
            h('p', { className: 'sm' }, 'Fuzzy typo-tolerant Fuse.js search with live walking distances and wall-occluded 3D tags.'),
          ),
          h(
            Card,
            { i: 1 },
            h('div', { className: 'big', 'data-count': '0.1', 'data-decimals': '1', 'data-suffix': ' s' }, '0.1 s'),
            h('h3', { style: { marginTop: '10px' } }, 'Browser Navmesh'),
            h('p', { className: 'sm' }, 'Recast & Detour WASM builds the walkable mesh straight from the collision geometry in real time.'),
          ),
          h(
            Card,
            { i: 2 },
            h('div', { className: 'big', 'data-count': '18.8', 'data-decimals': '1', 'data-suffix': ' MB' }, '18.8 MB'),
            h('h3', { style: { marginTop: '10px' } }, 'Web-Optimized 4K'),
            h('p', { className: 'sm' }, 'Reduced from an 84 MB multi-room rescan with welded vertices and 4K textures for smooth FPS.'),
          ),
          h(
            Card,
            { i: 3 },
            h('div', { className: 'big', 'data-count': '552', 'data-decimals': '0' }, '552'),
            h('h3', { style: { marginTop: '10px' } }, 'Tested Floor Routes'),
            h('p', { className: 'sm' }, 'Automated Vitest suite verifies every directed route clears walls and furniture cleanly.'),
          ),
        ),
      ),
      h(
        Section,
        { id: 'roadmap', idx: '03 · Evolution', t: 'Built across three milestones for IIT Bombay.', cls: 'lane-left' },
        h(
          'div',
          { className: 'grid-3' },
          h(
            Card,
            { i: 0 },
            h('span', { className: 'tag ok mono' }, 'ROUND 01 · COMPLETE'),
            h('h3', null, 'Digital Reconstruction'),
            h('ul', null, h('li', null, 'Phone Scaniverse capture pipeline'), h('li', null, 'Textured GLB, Gaussian splat & PLY'), h('li', null, 'BVH capsule wall & floor collision'), h('li', null, 'First-person desktop & mobile controls')),
          ),
          h(
            Card,
            { i: 1 },
            h('span', { className: 'tag live mono' }, 'ROUND 02 · LIVE NOW'),
            h('h3', null, 'POIs, Search & Navigation'),
            h('ul', null, h('li', null, 'Interactive SVG floor map + room zones'), h('li', null, 'Ctrl+K fuzzy search & deep links'), h('li', null, 'Recast navmesh & turn-by-turn guidance'), h('li', null, 'Built-in Tag places studio & auto-walk')),
          ),
          h(
            Card,
            { i: 2 },
            h('span', { className: 'tag next mono' }, 'ROUND 03 · NEXT'),
            h('h3', null, 'On-Site AR Wayfinding'),
            h('ul', null, h('li', null, 'On-site venue capture at IIT Bombay'), h('li', null, 'Physical-to-digital pose alignment'), h('li', null, 'Live camera AR path overlays'), h('li', null, 'End-to-end real-world guidance')),
          ),
        ),
      ),
      h(
        'section',
        { className: 'sec', id: 'final-cta' },
        h(
          'div',
          { className: 'glass end' },
          h('div', { className: 'idx mono', style: { justifyContent: 'center' } }, 'READY TO EXPLORE'),
          h('h2', null, 'Step inside the scanned world.'),
          h('p', null, 'Open the full 3D experience in your browser—search any object, inspect the floor plan, or tag new places live.'),
          enterButton('Launch Experience ↗', 'p', '/experience/'),
        ),
      ),
      h(
        'footer',
        { className: 'glass' },
        h('span', null, '© 2026 Doorway · Namma Space (Techfest IIT Bombay)'),
        h('span', null, 'Three.js · React Three Fiber · Recast WASM · GSAP'),
      ),
    );
  }

  window.NammaScreens.Landing = Landing;
})();
