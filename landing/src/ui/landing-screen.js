(() => {
  const { h, useState, useEffect, useRef, M, Card, Section, Button, enterButton } = window.NammaUI;

  const STACK = [
    'Three.js WebGL',
    'React Three Fiber',
    'Recast / Detour WASM',
    'three-mesh-bvh',
    'Interactive floor map',
    'Search 24 places',
    'Phone-captured spaces',
    'Tagging studio',
  ];

  function Nav() {
    const [open, setOpen] = useState(false);
    useEffect(() => {
      const close = (event) => { if (event.key === 'Escape') setOpen(false); };
      window.addEventListener('keydown', close);
      return () => window.removeEventListener('keydown', close);
    }, []);
    return h(
      'div',
      { className: 'navw' },
      h(
        M.nav,
        { className: 'glass', 'aria-label': 'Main navigation', initial: { y: -28, opacity: 0 }, animate: { y: 0, opacity: 1 }, transition: { duration: 0.65 } },
        h(
          'a',
          { className: 'logo', href: '#hero' },
          h('span', { className: 'logo-mark', 'aria-hidden': 'true' }, '◈'),
          'DOORWAY',
        ),
        h(
          'div',
          { className: `nl${open ? ' is-open' : ''}`, id: 'landing-nav', onClick: () => setOpen(false) },
          h('a', { href: '#modes' }, 'Explore'),
          h('a', { href: '#engine' }, 'Inside the demo'),
          h('a', { href: '#roadmap' }, 'Our progress'),
        ),
        enterButton('Step inside', 'p'),
        h('button', { type: 'button', className: 'nav-menu', 'aria-controls': 'landing-nav', 'aria-expanded': open, 'aria-label': open ? 'Close menu' : 'Open menu', onClick: () => setOpen(!open) }, h('span'), h('span')),
      ),
    );
  }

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
      h('div', { className: 'hero-orbits', 'aria-hidden': 'true' }, h('span'), h('span'), h('span')),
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
            h('div', null, h('strong', null, 'One home. Ready to explore.'), h('span', null, 'Living room · Dining area · Bedroom')),
          ),
          h(
            'div',
            { className: 'glass hud-stat hero-hud-anim' },
            h(
              'div',
              { className: 'hud-stat-top' },
              h('span', { className: 'mono hud-stat-label' }, 'TESTED PATHS'),
              h('span', { className: 'mono', style: { fontSize: '11px', color: '#22d3ee' } }, 'ROUND 2 LIVE'),
            ),
            h('div', { className: 'num grad-txt' }, '552 routes'),
            h('p', null, '24 places to find. Every route between them checked against walls and furniture.'),
          ),
        ),
        h('div', { className: 'hero-spacer', 'aria-hidden': 'true' }),
        h(
          'div',
          { className: 'hero-copy' },
          h(
            'h1',
            { className: 'hero-anim' },
            'A real room. ',
            h('span', { className: 'grad-txt' }, 'A new way in.'),
          ),
          h(
            'p',
            { className: 'sub hero-anim' },
            'Walk into a home captured on a phone. Find the sofa, explore the floor map, or follow a path to the bedroom—all in your browser.',
          ),
          h(
            'div',
            { className: 'cta-row hero-anim' },
            enterButton('Explore the room', 'p', '/experience/'),
            enterButton('Import GLB', 'ghost', '/experience/?import'),
            h(
              Button,
              { cls: 'ghost', url: '/experience/?edit=1' },
              h('span', { className: 'play-dot', 'aria-hidden': 'true' }, '⌖'),
              'Tag places',
            ),
          ),
          h(
            'div',
            { className: 'hero-hud hero-anim', style: { marginTop: '14px' } },
            h('span', { className: 'hero-reassurance' }, 'No download. No headset.', h('br'), 'Desktop or mobile.'),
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
          [...STACK, ...STACK].map((item, idx) => h('div', { className: 'tech-pill mono', key: `${item}-${idx}`, 'aria-hidden': idx >= STACK.length || undefined }, h('i'), item)),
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

        const choreography = gsap.matchMedia();
        choreography.add('(min-width: 1061px)', () => {
        gsap.set('.hero-man-stage', { xPercent: -50, x: 0, scale: 1, opacity: 1 });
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
      h('a', { className: 'skip-link', href: '#modes' }, 'Skip to the experience'),
      h(
        'div',
        { className: 'hero-man-stage', 'aria-hidden': 'true' },
        h('img', { src: '/assets/hero-man.png', alt: '' }),
      ),
      h(Nav),
      h(Hero),
      h(
        Section,
        { id: 'modes', idx: '01 · Choose your way in', t: 'Look around. Then make your move.', cls: 'lane-left' },
        h(
          'div',
          { className: 'grid-3' },
          h(
            Card,
            { i: 0, cls: 'mode-card' },
            h('img', { className: 'mode-preview', src: '/assets/room-walk.jpg', alt: 'The scanned sofa with its clickable label', width: 1440, height: 900, loading: 'lazy' }),
            h(
              'div',
              null,
              h('span', { className: 'tag live mono' }, 'EXPLORE'),
              h('h3', null, 'Take a look around.'),
              h('p', { className: 'sm' }, 'Walk past the dining table, stop by the sofa, or peek into the bedroom. Click a label to find out more.'),
            ),
            enterButton('Start exploring', 'mode-link', '/experience/'),
          ),
          h(
            Card,
            { i: 1, cls: 'mode-card' },
            h('img', { className: 'mode-preview', src: '/assets/room-route.jpg', alt: 'A green walking route through the living room into the bedroom', width: 1440, height: 900, loading: 'lazy' }),
            h(
              'div',
              null,
              h('span', { className: 'tag ok mono' }, 'NAVIGATE'),
              h('h3', null, 'Find your way.'),
              h('p', { className: 'sm' }, 'Pick a destination and follow the path on the floor. Want a guide? Choose “Walk me there”.'),
            ),
            enterButton('Try a guided route', 'mode-link', '/experience/?poi=bedroom-bed'),
          ),
          h(
            Card,
            { i: 2, cls: 'mode-card' },
            h('img', { className: 'mode-preview', src: '/assets/room-tags.jpg', alt: 'The tagging studio with editable place names', width: 1440, height: 900, loading: 'lazy' }),
            h(
              'div',
              null,
              h('span', { className: 'tag ok mono' }, 'CREATE'),
              h('h3', null, 'Make your mark.'),
              h('p', { className: 'sm' }, 'Name an object, mark a room, or add a familiar search term. Edits stay as drafts until you export and publish them.'),
            ),
            enterButton('Open tagging studio', 'mode-link', '/experience/?edit=1'),
          ),
        ),
        h(
          'aside',
          { className: 'demo-guide', 'aria-labelledby': 'demo-guide-title' },
          h('div', { className: 'demo-guide-heading' },
            h('div', null, h('span', { className: 'mono demo-guide-label' }, 'YOUR FIRST VISIT'), h('h3', { id: 'demo-guide-title' }, 'Try it in 60 seconds.')),
            h('span', { className: 'demo-guide-platform' }, 'Desktop walkthrough'),
          ),
          h('ol', { className: 'demo-guide-steps' },
            h('li', null, h('span', { className: 'mono demo-step-number', 'aria-hidden': 'true' }, '01'), h('div', null, h('h4', null, 'Find the sofa'), h('p', null, 'Open search with ', h('kbd', null, 'Ctrl'), ' + ', h('kbd', null, 'K'), ' and type “couch”.'))),
            h('li', null, h('span', { className: 'mono demo-step-number', 'aria-hidden': 'true' }, '02'), h('div', null, h('h4', null, 'Jump closer'), h('p', null, 'Choose ', h('strong', null, 'Jump'), ' to fly to a nearby viewpoint facing the sofa.'))),
            h('li', null, h('span', { className: 'mono demo-step-number', 'aria-hidden': 'true' }, '03'), h('div', null, h('h4', null, 'Walk to the bedroom'), h('p', null, 'Search “study desk”, select it, then choose ', h('strong', null, 'Walk me there'), '. Press ', h('kbd', null, 'V'), ' for an overhead view.'))),
          ),
          h('div', { className: 'demo-guide-footer' }, h('p', null, 'On your phone? Use the search button, joystick and touch look.'), enterButton('Open the room', 'mode-link', '/experience/')),
        ),
      ),
      h(
        Section,
        { id: 'engine', idx: '02 · Inside the demo', t: 'A familiar space. A few new possibilities.', cls: 'lane-right' },
        h(
          'div',
          { className: 'grid' },
          h(
            Card,
            { i: 0 },
            h('div', { className: 'big', 'data-count': '24', 'data-decimals': '0' }, '24'),
            h('h3', { style: { marginTop: '10px' } }, 'Places to discover'),
            h('p', { className: 'sm' }, 'Search for “couch” or “sofa”. Both take you to the same place, with a walking distance from where you stand.'),
          ),
          h(
            Card,
            { i: 1 },
            h('div', { className: 'big', 'data-count': '3', 'data-decimals': '0' }, '3'),
            h('h3', { style: { marginTop: '10px' } }, 'Connected areas'),
            h('p', { className: 'sm' }, 'Living room, dining area and bedroom. Open the floor map to see how everything fits together.'),
          ),
          h(
            Card,
            { i: 2 },
            h('div', { className: 'big', 'data-count': '76', 'data-decimals': '0', 'data-suffix': '%' }, '76%'),
            h('h3', { style: { marginTop: '10px' } }, 'Smaller download'),
            h('p', { className: 'sm' }, 'The original 84.2 MB scan is now 19.8 MB, with its geometry retained and textures prepared for the web.'),
          ),
          h(
            Card,
            { i: 3 },
            h('div', { className: 'big', 'data-count': '552', 'data-decimals': '0' }, '552'),
            h('h3', { style: { marginTop: '10px' } }, 'Route checks'),
            h('p', { className: 'sm' }, 'Every pair of tagged places is checked for a reachable route, including the passage into the bedroom.'),
          ),
        ),
      ),
      h(
        Section,
        { id: 'roadmap', idx: '03 · Our progress', t: 'Built room by room.', cls: 'lane-left' },
        h(
          'div',
          { className: 'grid-3' },
          h(
            Card,
            { i: 0 },
            h('span', { className: 'tag ok mono' }, 'ROUND 01 · COMPLETE'),
            h('h3', null, 'Bring a room online.'),
            h('ul', null, h('li', null, 'Capture a real space on a phone'), h('li', null, 'Reconstruct its shape and textures'), h('li', null, 'Walk through on desktop or mobile')),
          ),
          h(
            Card,
            { i: 1 },
            h('span', { className: 'tag live mono' }, 'ROUND 02 · LIVE NOW'),
            h('h3', null, 'Find your way inside.'),
            h('ul', null, h('li', null, 'Search and select tagged places'), h('li', null, 'Navigate with paths and a floor map'), h('li', null, 'Add your own labels in the studio')),
          ),
          h(
            Card,
            { i: 2 },
            h('span', { className: 'tag next mono' }, 'ROUND 03 · NEXT'),
            h('h3', null, 'Take it into the world.'),
            h('ul', null, h('li', null, 'On-site capture at IIT Bombay'), h('li', null, 'Match the scan to your real position'), h('li', null, 'Camera-based AR guidance — planned')),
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
          h('h2', null, 'The door is open.'),
          h('p', null, 'A living room, a few familiar objects, and a new way to find your way around. Come take a look.'),
          enterButton('Enter the living room', 'p', '/experience/'),
        ),
      ),
      h(
        'footer',
        { className: 'glass' },
        h('span', null, '© 2026 Doorway · Namma Space · Techfest IIT Bombay'),
        h('div', { className: 'footer-links' }, h('a', { href: '/experience/?edit=1' }, 'Tagging studio'), h('a', { href: 'https://github.com/yashrajkanawade357/Namma-Space-Game-AR-VR', target: '_blank', rel: 'noopener noreferrer' }, 'View source')),
      ),
    );
  }

  window.NammaScreens.Landing = Landing;
})();
