(() => {
  window.NS = {};
  window.NammaData = {
    destinations: [
      { n: 'Room 101', s: -1, z: -7, c: 0x2b4a7a },
      { n: 'Room 102', s: 1, z: -13, c: 0x2b4a7a },
      { n: 'Computer Lab', s: -1, z: -21, c: 0x4a2b7a },
      { n: 'Library', s: 1, z: -28, c: 0x2b7a5a },
      { n: 'Seminar Hall', s: 0, z: -44, c: 0 },
    ],
  };

  const { createElement: h, useState, useEffect, useRef } = window.React;
  const { motion: M, AnimatePresence: AP, MotionConfig: MC, useScroll, useTransform } = window.Motion;
  const rv = { initial: { opacity: 0, y: 26 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' } };
  const ease = [0.22, 1, 0.36, 1];

  const onSpotMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  const Card = ({ children, i = 0, cls = '' }) =>
    h(
      M.div,
      {
        className: `glass card ${cls}`,
        onMouseMove: onSpotMove,
        ...rv,
        transition: { duration: 0.55, ease, delay: i * 0.07 },
      },
      children,
    );

  const Section = ({ id, idx, t, cls = '', children }) =>
    h(
      'section',
      { className: `sec ${cls}`, id },
      h(
        'div',
        { className: 'in' },
        h(M.div, { ...rv, transition: { duration: 0.55, ease } }, h('div', { className: 'idx mono' }, idx), h('h2', null, t)),
        children,
      ),
    );

  const Button = ({ cls = '', url, children, ...p }) =>
    h(
      url ? M.a : M.button,
      {
        className: `gb ${cls}`,
        href: url,
        type: url ? undefined : 'button',
        whileHover: { scale: 1.02 },
        whileTap: { scale: 0.97 },
        onClick: p.onClick || (url ? (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          if (typeof window.NS.enter === 'function') { event.preventDefault(); window.NS.enter(url); }
        } : undefined),
        ...p,
      },
      children,
    );

  const enterButton = (label, cls = 'p', url = '/experience/') =>
    h(Button, { cls, url }, label);

  window.NammaUI = { h, useState, useEffect, useRef, M, AP, MC, useScroll, useTransform, rv, ease, Card, Section, Button, enterButton };
  window.NammaScreens = {};
})();
