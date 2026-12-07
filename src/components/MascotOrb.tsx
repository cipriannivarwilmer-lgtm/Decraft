import { useEffect, useId, useRef } from 'react';

interface MascotOrbProps {
  size?: number;
  withTile?: boolean;
  className?: string;
  label?: string;
}

function clamp(x: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, x));
}

function criticalSpring(
  p: number,
  v: number,
  tg: number,
  k: number,
  dt: number,
): [number, number] {
  const x = p - tg;
  const e = Math.exp(-k * dt);
  const nv = (v + k * x) * dt;
  const np = (x + nv) * e;
  return [tg + np, (v - k * nv) * e];
}

export function MascotOrb({
  size = 96,
  withTile = false,
  className = '',
  label = 'Mascota asistente',
}: MascotOrbProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const svgRef = useRef<SVGSVGElement>(null);
  const cloudRef = useRef<SVGGElement>(null);
  const faceRef = useRef<SVGGElement>(null);
  const eyeLRef = useRef<SVGGElement>(null);
  const eyeRRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const pokeRef = useRef(0);

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const choices = [-1, -0.55, 0, 0.55, 1];
    let pos = 0;
    let vel = 0;
    let target = 0;
    let posY = 0;
    let velY = 0;
    let targetY = 0;
    let lag = 0;
    let blink = 0;
    let nextBlink = 2;
    let blinkT = -1;
    let doubleBlink = false;
    let nextGlance = 1.2;
    let lastPointer = -99;
    let t = 0;
    let last = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      // Principal ("libre") idle glances when pointer is inactive
      const pointerActive = t - lastPointer < 2.6;
      if (!pointerActive && t > nextGlance) {
        let c = choices[Math.floor(Math.random() * choices.length)]!;
        if (c === target) {
          c = choices[(choices.indexOf(c) + 1) % choices.length]!;
        }
        target = c;
        targetY = (Math.random() - 0.5) * 0.5;
        nextGlance = t + 1.1 + Math.random() * 1.8;
      }

      const k = reduce ? 5 : 11;
      [pos, vel] = criticalSpring(pos, vel, target, k, dt);
      [posY, velY] = criticalSpring(posY, velY, targetY, 9, dt);

      // Natural blink + occasional double blink
      if (blinkT < 0 && t > nextBlink) {
        blinkT = 0;
        doubleBlink = Math.random() < 0.25;
      }
      if (blinkT >= 0) {
        blinkT += dt / 0.34;
        blink = 0.5 - 0.5 * Math.cos(Math.min(blinkT, 1) * 2 * Math.PI);
        if (blinkT >= 1) {
          blinkT = -1;
          blink = 0;
          nextBlink = t + (doubleBlink ? 0.3 : 2.6 + Math.random() * 3);
          doubleBlink = false;
        }
      }

      const stretch = Math.min(Math.abs(vel) * 0.012, 0.12);
      lag += (pos - lag) * (1 - Math.exp(-16 * dt));
      pokeRef.current *= Math.exp(-3.5 * dt);
      const hopY = -Math.abs(Math.sin(t * 13)) * 16 * pokeRef.current;
      const base = 1 - pokeRef.current * 0.4;
      const sxv = 1 + stretch * 0.9 - Math.abs(pos) * 0.03 + blink * 0.05;
      const syv = (1 - stretch * 0.7) * (1 - blink * 0.88) * base;
      const dx = pos * 20;
      const dy = posY * 9;
      const dxR = lag * 20;
      const persp = pos * 0.06;

      eyeLRef.current?.setAttribute(
        'transform',
        `translate(${166 + dx} ${152 + dy}) scale(${sxv * (1 - persp)} ${syv * (1 - persp)})`,
      );
      eyeRRef.current?.setAttribute(
        'transform',
        `translate(${234 + dxR} ${152 + dy}) scale(${sxv * (1 + persp)} ${syv * (1 + persp)})`,
      );
      faceRef.current?.setAttribute(
        'transform',
        `rotate(${pos * 1.4} 200 160)`,
      );

      const bob = reduce ? 0 : Math.sin(t * 1.6) * 4;
      cloudRef.current?.setAttribute(
        'transform',
        `translate(${pos * 3} ${bob + hopY}) rotate(${pos * 0.8} 200 200)`,
      );
      shadowRef.current?.setAttribute(
        'transform',
        `scale(${1 - bob * 0.012} 1)`,
      );
      shadowRef.current?.setAttribute(
        'opacity',
        (0.16 - bob * 0.006).toFixed(3),
      );

      rafId = requestAnimationFrame(frame);
    };

    const follow = (e: PointerEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rc = svg.getBoundingClientRect();
      const cx = rc.left + rc.width / 2;
      const cy = rc.top + rc.height * 0.6;
      target = clamp((e.clientX - cx) / (Math.max(rc.width, 200) * 0.7), -1, 1);
      targetY = clamp((e.clientY - cy) / (Math.max(rc.height, 200) * 1.2), -1, 1);
      lastPointer = t;
    };

    window.addEventListener('pointermove', follow, { passive: true });
    window.addEventListener('pointerdown', follow, { passive: true });
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', follow);
      window.removeEventListener('pointerdown', follow);
    };
  }, []);

  const gradId = `cg-${uid}`;
  const innerId = `inner-${uid}`;
  const blurId = `blur-${uid}`;

  const svgElement = (
    <svg
      ref={svgRef}
      viewBox="0 10 400 265"
      aria-label={label}
      onPointerDown={() => {
        pokeRef.current = 1;
      }}
      className={withTile ? 'w-[82%] h-auto overflow-visible cursor-pointer' : 'w-full h-full overflow-visible cursor-pointer'}
    >
      <defs>
        <filter
          id={blurId}
          x="-20%"
          y="-50%"
          width="140%"
          height="200%"
        >
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <linearGradient
          id={gradId}
          gradientUnits="userSpaceOnUse"
          x1="104"
          y1="46"
          x2="262"
          y2="210"
        >
          <stop offset="0" stopColor="#3563e6" />
          <stop offset=".42" stopColor="#6f93ee" />
          <stop offset=".75" stopColor="#c3cff4" />
          <stop offset="1" stopColor="#f2f4f9" />
        </linearGradient>
        <filter
          id={innerId}
          x="-15%"
          y="-15%"
          width="130%"
          height="130%"
          colorInterpolationFilters="sRGB"
        >
          <feFlood floodColor="#2a46a0" result="c" />
          <feComposite in="c" in2="SourceAlpha" operator="out" result="outside" />
          <feGaussianBlur in="outside" stdDeviation="5" result="b1" />
          <feGaussianBlur in="outside" stdDeviation="14" result="b2" />
          <feOffset in="b1" dy="-3" result="o1" />
          <feOffset in="b2" dy="-6" result="o2" />
          <feComposite in="o1" in2="SourceAlpha" operator="in" result="s1" />
          <feComposite in="o2" in2="SourceAlpha" operator="in" result="s2" />
          <feComponentTransfer in="s1" result="s1l">
            <feFuncA type="linear" slope=".55" />
          </feComponentTransfer>
          <feComponentTransfer in="s2" result="s2l">
            <feFuncA type="linear" slope=".5" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="s2l" />
            <feMergeNode in="s1l" />
          </feMerge>
        </filter>
      </defs>

      <ellipse
        ref={shadowRef}
        cx="200"
        cy="252"
        rx="86"
        ry="9"
        fill="#2a3550"
        opacity="0.16"
        filter={`url(#${blurId})`}
      />

      <g ref={cloudRef}>
        <g filter={`url(#${innerId})`}>
          <circle cx="200" cy="140" r="104" fill={`url(#${gradId})`} />
        </g>
        <g ref={faceRef}>
          <g ref={eyeLRef} transform="translate(166 152)">
            <rect x="-12" y="-31" width="24" height="62" rx="12" fill="#000" />
          </g>
          <g ref={eyeRRef} transform="translate(234 152)">
            <rect x="-12" y="-31" width="24" height="62" rx="12" fill="#000" />
          </g>
        </g>
      </g>
    </svg>
  );

  if (!withTile) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      >
        {svgElement}
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size, borderRadius: '22.4%' }}
      className={`inline-grid place-items-center bg-white shrink-0 select-none shadow-[0_0_0_1px_rgba(20,30,60,0.08),0_18px_38px_-14px_rgba(40,55,90,0.22)] ${className}`}
    >
      {svgElement}
    </div>
  );
}
