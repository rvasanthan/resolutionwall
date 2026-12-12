import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export function buzz(strong = false) {
  if (!Capacitor.isNativePlatform()) {
    navigator.vibrate?.(strong ? [30, 40, 60] : 20);
    return;
  }
  Haptics.impact({ style: strong ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {});
}

/** Throws an emoji from the bottom of the screen at an element, with a splat if it is a tomato or egg. */
export function throwAt(target: Element | null, emoji: string) {
  if (!target) return;
  const r = target.getBoundingClientRect();
  const tx = r.left + r.width / 2 - 20;
  const ty = r.top + r.height / 2 - 20;
  const p = document.createElement('div');
  p.className = 'projectile';
  p.textContent = emoji;
  p.style.setProperty('--sx', `${window.innerWidth * (Math.random() > 0.5 ? 0.85 : 0.1)}px`);
  p.style.setProperty('--sy', `${window.innerHeight + 40}px`);
  p.style.setProperty('--tx', `${tx}px`);
  p.style.setProperty('--ty', `${ty}px`);
  document.body.appendChild(p);
  setTimeout(() => {
    p.remove();
    buzz(true);
    if (emoji === '🍅' || emoji === '🥚') {
      const s = document.createElement('div');
      s.className = 'splat';
      s.style.left = `${tx + 20}px`;
      s.style.top = `${ty + 20}px`;
      if (emoji === '🥚') s.style.filter = 'hue-rotate(55deg) saturate(1.6) brightness(1.6)';
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1700);
    }
  }, 600);
}

/** Paper confetti for finished notes. */
export function confetti(colors: string[]) {
  const n = 60;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('div');
    const size = 6 + Math.random() * 8;
    Object.assign(c.style, {
      position: 'fixed',
      zIndex: '95',
      left: `${50 + (Math.random() - 0.5) * 30}vw`,
      top: '40vh',
      width: `${size}px`,
      height: `${size * 0.7}px`,
      background: colors[i % colors.length],
      pointerEvents: 'none',
      borderRadius: '1px',
    } as CSSStyleDeclaration);
    document.body.appendChild(c);
    const dx = (Math.random() - 0.5) * window.innerWidth;
    const dy = -200 - Math.random() * 300;
    c.animate(
      [
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        { transform: `translate(${dx * 0.6}px, ${dy}px) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${dx}px, ${window.innerHeight}px) rotate(${Math.random() * 1440}deg)`, opacity: 0.6 },
      ],
      { duration: 1800 + Math.random() * 1200, easing: 'cubic-bezier(.2,.6,.4,1)' },
    ).onfinish = () => c.remove();
  }
}
