/* Ilustrações desenhadas em SVG — portadas do HTML original (Pizza, Bottle,
   Extra, Art). Aparecem quando o produto não tem foto ou a foto falha. */

/* Arredonda as coordenadas a 3 casas: Math.cos/Math.sin podem diferir na última
   casa decimal entre o Node (servidor) e o navegador, e essa diferença fazia o
   React acusar "hydration mismatch". Na escala do desenho (0–100) é invisível. */
const c3 = (n: number) => Math.round(n * 1000) / 1000;

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

export function Pizza({ variant = 'pizza-classic', size = 180 }: { variant?: string; size?: number }) {
  const seeds: Record<string, number> = { 'pizza-classic': 7, 'pizza-supreme': 23, 'pizza-premium': 41, combo: 61 };
  const r = rng(seeds[variant] || 7);
  const toppings: { x: number; y: number; s: number; k: number }[] = [];
  const n = variant === 'pizza-premium' ? 9 : 14;
  for (let i = 0; i < n; i++) {
    const ang = r() * Math.PI * 2;
    const rad = 10 + r() * 26;
    toppings.push({ x: c3(50 + Math.cos(ang) * rad), y: c3(50 + Math.sin(ang) * rad), s: c3(2.6 + r() * 2.4), k: r() });
  }
  const meat = variant === 'pizza-supreme' ? '#8E2F1C' : '#B03A20';
  const veg = variant === 'pizza-premium' ? '#3F7A46' : '#2F6B39';

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img"
         aria-label="Ilustração de pizza" className="max-w-full">
      <defs>
        <radialGradient id={`crust-${variant}`} cx="50%" cy="45%" r="55%">
          <stop offset="72%" stopColor="#D8A253" /><stop offset="100%" stopColor="#8E5B24" />
        </radialGradient>
        <radialGradient id={`cheese-${variant}`} cx="42%" cy="38%" r="62%">
          <stop offset="0%" stopColor="#F7D579" /><stop offset="100%" stopColor="#E0A93E" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill={`url(#crust-${variant})`} />
      <circle cx="50" cy="50" r="40" fill={`url(#cheese-${variant})`} />
      <circle cx="50" cy="50" r="40" fill="none" stroke="#C4742B" strokeWidth="1.2" opacity=".5" />
      {[...Array(8)].map((_, i) => (
        <line key={i} x1="50" y1="50"
              x2={c3(50 + Math.cos((i * Math.PI) / 4) * 40)}
              y2={c3(50 + Math.sin((i * Math.PI) / 4) * 40)}
              stroke="#C98B33" strokeWidth=".7" opacity=".45" />
      ))}
      {toppings.map((t, i) => (
        <circle key={i} cx={t.x} cy={t.y} r={t.s} fill={t.k > 0.62 ? veg : meat} opacity={t.k > 0.62 ? 0.9 : 1} />
      ))}
      <circle cx="50" cy="50" r="47" fill="none" stroke="#6E4318" strokeWidth="1.4" opacity=".6" />
    </svg>
  );
}

export function Bottle({ size = 90, can = false }: { size?: number; can?: boolean }) {
  return (
    <svg viewBox="0 0 60 100" width={size * 0.6} height={size} role="img"
         aria-label="Ilustração de bebida" className="max-w-full">
      <defs>
        <linearGradient id={can ? 'drinkC' : 'drinkB'} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8F1D16" /><stop offset="42%" stopColor="#D8362A" />
          <stop offset="100%" stopColor="#7A1710" />
        </linearGradient>
      </defs>
      {can ? (
        <>
          <rect x="14" y="16" width="32" height="70" rx="6" fill="url(#drinkC)" />
          <rect x="14" y="16" width="32" height="8" rx="4" fill="#C9CBCD" />
          <rect x="18" y="40" width="24" height="18" rx="3" fill="#F3EDE3" opacity=".9" />
        </>
      ) : (
        <>
          <path d="M24 6h12v12c0 4 10 10 10 20v46a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8V38c0-10 10-16 10-20V6z" fill="url(#drinkB)" />
          <rect x="22" y="2" width="16" height="7" rx="2" fill="#C9302C" />
          <rect x="15" y="44" width="30" height="20" rx="3" fill="#F3EDE3" opacity=".92" />
        </>
      )}
    </svg>
  );
}

export function Extra({ size = 80 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img"
         aria-label="Ilustração de adicional" className="max-w-full">
      <circle cx="50" cy="50" r="34" fill="rgb(var(--c-extra-fill))" stroke="rgb(var(--c-extra-line))" strokeWidth="2" />
      <path d="M32 58c6-12 12-18 18-18s12 6 18 18" fill="none"
            stroke="rgb(var(--c-accent))" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="38" r="5" fill="rgb(var(--c-accent))" />
    </svg>
  );
}

export function Art({ kind, size }: { kind?: string; size?: number }) {
  if (kind === 'bottle') return <Bottle size={size} />;
  if (kind === 'can') return <Bottle size={size} can />;
  if (kind === 'extra') return <Extra size={size ? size * 0.8 : 70} />;
  return <Pizza variant={kind || 'pizza-classic'} size={size} />;
}
