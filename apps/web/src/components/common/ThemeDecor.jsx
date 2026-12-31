import React from 'react';

// Decoration for the optional themes. styles/themes.css hides it in every other theme.

const PALETTE = {
  k: '#3B2622', w: '#FFF8EE', r: '#D9695F', o: '#E79A66', l: '#F6BE96', y: '#F3CF8B',
  b: '#8DB8E8', p: '#CDB8EA', v: '#A58AD6', g: '#8CCBA5',
};

// One character per pixel. A dot is empty.
const SPRITES = {
  parcel: [
    'kkkkkkkkkkkk',
    'kllllrrllllk',
    'kllllrrllllk',
    'kkkkkkkkkkkk',
    'koooorrooook',
    'koooorrooook',
    'koooorrooook',
    'kooooooooook',
    'kooooooooook',
    'kkkkkkkkkkkk',
  ],
  rocket: [
    '.....k.....',
    '....krk....',
    '...krrrk...',
    '...kwwwk...',
    '..kwwwwwk..',
    '..kwbbbwk..',
    '..kwbbbwk..',
    '..kwwwwwk..',
    '.krkwwwkrk.',
    'krrkwwwkrrk',
    'krrkkkkkrrk',
    '.kk.yoy.kk.',
    '....yoy....',
    '.....y.....',
  ],
  planet: [
    '.....kkkkkk.....',
    '...kkppppppkk...',
    '..kpppvvvvpppk..',
    '..kvvvvppppppk..',
    '.kppppppppppppk.',
    'kyyyyyyyyyyyyyyk',
    '.kyyooooooooyyk.',
    '..kkyyyyyyyykk..',
    '..kppvvvvvvppk..',
    '...kkppppppkk...',
    '.....kkkkkk.....',
  ],
  letter: [
    'kkkkkkkkkkkkkk',
    'kkwwwwwwwwwwkk',
    'kwkwwwwwwwwkwk',
    'kwwkwwwwwwkwwk',
    'kwwwkwrrwkwwwk',
    'kwwwwkrrkwwwwk',
    'kwwwwwwwwwwwwk',
    'kwwwwwwwwwwwwk',
    'kkkkkkkkkkkkkk',
  ],
  star: ['...v...', '...v...', '..vvv..', 'vvvvvvv', '..vvv..', '...v...', '...v...'],
  spark: ['..o..', '..o..', 'ooooo', '..o..', '..o..'],
  heart: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
};

export function PixelSprite({ name, scale = 3, className = '', style }) {
  const rows = SPRITES[name];
  const width = rows[0].length;
  return (
    <svg
      aria-hidden="true"
      className={`retro-only ${className}`}
      style={style}
      width={width * scale}
      height={rows.length * scale}
      viewBox={`0 0 ${width} ${rows.length}`}
      shapeRendering="crispEdges"
    >
      {rows.flatMap((row, y) =>
        [...row].map((pixel, x) =>
          pixel === '.' ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={PALETTE[pixel]} />
        )
      )}
    </svg>
  );
}

const CAT_HEAD =
  'M60 12c2-5 7-5 10-1l15 21c10-3 20-3 30 0l15-21c3-4 8-4 10 1 4 14 5 30 4 46 0 28-20 44-44 44S56 86 56 58c-1-16 0-32 4-46z';

function CatHead() {
  return (
    <>
      <path className="ink-fill" d={CAT_HEAD} />
      <path className="ink-cut-line" d="M67 20l5 9M133 20l-5 9" />
      <g className="ink-eyes">
        <circle className="ink-cut" cx="80" cy="60" r="14" />
        <circle className="ink-cut" cx="120" cy="60" r="14" />
        <g className="ink-pupils">
          <rect className="ink-fill" x="78" y="51" width="4" height="18" rx="2" />
          <rect className="ink-fill" x="118" y="51" width="4" height="18" rx="2" />
        </g>
      </g>
      <path className="ink-cut" d="M95 76h10l-5 6z" />
    </>
  );
}

// What the sheet in front of a small cat shows.
const SHEETS = {
  checklist: 'M22 56l3 3 5-6M22 71l3 3 5-6M40 57h34M40 72h26',
  chart: 'M22 76l14-12 12 6 24-18M64 52h8v8',
  letter: 'M12 46l36 24 36-24',
};

export function PeekingCat({ sheet, className = '' }) {
  return (
    <svg aria-hidden="true" className={`ink-only ink-peek ${className}`} viewBox="0 0 96 88" fill="none">
      <g className="ink-peek-head">
        <path className="ink-fill" d="M34 40h28v26H34z" />
        <g transform="translate(-6 0) scale(0.54)">
          <CatHead />
        </g>
      </g>
      <rect className="ink-paper" x="12" y="44" width="72" height="41" rx="4" />
      <path className="ink-line" d={SHEETS[sheet]} />
      <rect className="ink-fill" x="20" y="38" width="11" height="13" rx="5.5" />
      <rect className="ink-fill" x="65" y="38" width="11" height="13" rx="5.5" />
    </svg>
  );
}

// For empty lists in Ink. EmptyArt shows it.
function SleepingCat() {
  return (
    <svg className="ink-only ink-sleep" viewBox="0 0 200 110" fill="none">
      <path className="ink-fill ink-breathe" d="M40 100c-6-44 34-66 74-62 42 4 64 30 60 62z" />
      <g transform="translate(-8 22) scale(0.78)">
        <path className="ink-fill ink-outlined" d={CAT_HEAD} />
        <path className="ink-cut-line" d="M68 62c5 7 15 7 20 0M112 62c5 7 15 7 20 0" />
        <path className="ink-cut" d="M95 76h10l-5 6z" />
      </g>
      <path className="ink-line" d="M8 102h184" />
      <g className="ink-zzz">
        <path className="ink-line" d="M120 22h8l-8 9h8" />
        <path className="ink-line" d="M138 12h10l-10 11h10" />
        <path className="ink-line" d="M160 2h12l-12 13h12" />
      </g>
    </svg>
  );
}

function InkScene() {
  return (
    <div aria-hidden="true" className="ink-only ink-scene">
      <svg className="ink-sun" viewBox="0 0 64 64" fill="none">
        <circle className="ink-line" cx="32" cy="32" r="12" />
        <path
          className="ink-line ink-rays"
          d="M32 4v9M32 51v9M4 32h9M51 32h9M12 12l7 7M45 45l7 7M12 52l7-7M45 19l7-7"
        />
      </svg>
      <svg className="ink-stars" viewBox="0 0 64 64" fill="none">
        <path className="ink-line" pathLength="1" d="M6 60c14-4 22-14 14-20s-14 8-2 8 20-12 22-22" />
        <path className="ink-fill ink-star" d="M46 4l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
      </svg>
      <svg className="ink-cat" viewBox="0 0 230 220" fill="none">
        <path className="ink-tail" d="M180 226c26-46-14-84 10-132" />
        <path className="ink-fill" d="M72 84h56c8 26 40 52 42 96 1 14 0 28-2 40H32c-2-12-3-26-2-40 2-44 34-70 42-96z" />
        <CatHead />
        <path className="ink-cut" d="M93 106h14l-3 11 10 34-14 15-14-15 10-34z" />
        <path className="ink-line ink-alert" d="M160 30l6-16M168 40l16-10M170 52l18-2" />
      </svg>
    </div>
  );
}

// Fills the empty right side of a wide banner.
export function BannerDecor() {
  return (
    <>
      <div aria-hidden="true" className="retro-only retro-scene">
        <PixelSprite name="planet" scale={4} className="retro-float" style={{ left: '4%', top: 20 }} />
        <PixelSprite name="rocket" scale={3} className="retro-fly" style={{ left: '48%', top: 12 }} />
        <PixelSprite name="star" scale={2} className="retro-twinkle" style={{ left: '38%', top: 4 }} />
        <PixelSprite name="spark" scale={2} className="retro-twinkle retro-late" style={{ left: '78%', top: 48 }} />
        <PixelSprite name="heart" scale={2} className="retro-twinkle retro-later" style={{ left: '88%', top: 12 }} />
      </div>
      <svg aria-hidden="true" className="sky-only sky-lines" viewBox="0 0 240 160" fill="none">
        <rect x="70" y="30" width="150" height="100" rx="14" pathLength="1" transform="rotate(-8 145 80)" />
        <rect x="76" y="40" width="150" height="100" rx="14" pathLength="1" transform="rotate(10 151 90)" />
        <rect x="84" y="54" width="150" height="100" rx="14" pathLength="1" transform="rotate(28 159 104)" />
      </svg>
      <InkScene />
      <LimeGauge />
      <CitrusWave />
      <LagoonScene />
      <ComicBurst />
    </>
  );
}

// ---------------------------------------------------------------- Sketch, Lagoon and Comic

// Filters that make lines and boxes look drawn by hand. Rendered once for the whole app.
export function ThemeFilters() {
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
      <filter id="doodle-jitter" x="-20%" y="-20%" width="140%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.5" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="hand-drawn-noise">
        <feTurbulence type="fractalNoise" baseFrequency="0.1" numOctaves="8" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

// A dial of pen ticks. The first ones are crossed off, like glasses of water.
function LimeGauge() {
  const ticks = Array.from({ length: 25 }, (_, i) => {
    const angle = (Math.PI * (200 - i * 9.2)) / 180;
    const x = (r) => (70 + r * Math.cos(angle)).toFixed(1);
    const y = (r) => (74 - r * Math.sin(angle)).toFixed(1);
    return { i, line: `M${x(52)} ${y(52)}L${x(62)} ${y(62)}`, cx: Number(x(57)), cy: Number(y(57)) };
  });
  return (
    <svg aria-hidden="true" className="lime-only sketch-scene" viewBox="0 0 140 110" fill="none">
      {ticks.map(({ i, line, cx, cy }) => (i < 8
        ? <path key={i} className="sketch-cross" style={{ animationDelay: `${i * 70}ms` }} d={`M${cx - 4} ${cy - 4}l8 8m0-8l-8 8`} />
        : <path key={i} className="sketch-line" d={line} />))}
      <path className="sketch-line" d="M70 50v30" />
      <path className="sketch-drop" d="M70 18c6 9 9 13 9 18a9 9 0 0 1-18 0c0-5 3-9 9-18z" />
    </svg>
  );
}

// A play button and a sound wave, as on a music player.
const WAVE = [10, 18, 26, 14, 32, 22, 38, 16, 28, 12, 24, 34, 18, 10, 20];

function CitrusWave() {
  return (
    <svg aria-hidden="true" className="citrus-only sketch-scene" viewBox="0 0 220 90" fill="none">
      <rect className="sketch-pop" x="8" y="21" width="48" height="48" rx="16" />
      <path className="sketch-ink" d="M27 35v20l16-10z" />
      {WAVE.map((h, i) => (
        <rect key={i} className="sketch-bar" style={{ animationDelay: `${-i * 110}ms` }} x={72 + i * 8} y={45 - h / 2} width="4" height={h} rx="2" />
      ))}
      <path className="sketch-line" d="M200 14v22a6 6 0 1 1-4-5.6V18l14-4" />
    </svg>
  );
}

// A bank card and a receipt in thin light lines.
function LagoonScene() {
  return (
    <svg aria-hidden="true" className="lagoon-only lagoon-scene" viewBox="0 0 200 110" fill="none">
      <path className="lagoon-line" d="M112 10h52v78l-6-5-7 5-6-5-7 5-6-5-7 5-6-5-7 5z" />
      <path className="lagoon-line" d="M122 26h32M122 38h24M122 50h28M122 66h14M144 66h10" />
      <g className="lagoon-float" transform="rotate(-10 76 61)">
        <rect className="lagoon-line lagoon-solid" x="34" y="34" width="84" height="54" rx="10" />
        <path className="lagoon-line" d="M48 50h16v10H48zM46 76h40" />
      </g>
      <path className="lagoon-line lagoon-spark" d="M180 22v12M174 28h12M24 20v8M20 24h8" />
    </svg>
  );
}

// A comic burst with a sound word in it.
function ComicBurst() {
  return (
    <svg aria-hidden="true" className="comic-only comic-burst" viewBox="0 0 160 120">
      <path className="comic-burst-shape" d="M80 4l12 22 24-12-4 26 28-2-18 20 22 16-28 4 8 26-24-14-14 22-10-24-26 12 6-26-28-2 22-16-16-22 28 4-2-26 24 14z" />
      <text x="80" y="70" textAnchor="middle" className="comic-burst-word">Pow</text>
    </svg>
  );
}

// Line drawings for the home cards in Lagoon.
const LAGOON_ART = {
  issues: 'M10 44l60-30-18 52-12-18zM40 48l30-34M10 70c10 0 14-6 22-6s10 6 20 6',
  projects: 'M18 12h44v56l-5-4-6 4-5-4-6 4-5-4-6 4-5-4-6 4zM28 52V42M37 52V32M46 52V38M54 52V26',
  people: 'M12 20a12 14 0 1 0 24 0a12 14 0 1 0-24 0M24 34c0 10-6 14-4 40M44 16a12 14 0 1 0 24 0a12 14 0 1 0-24 0M56 30c0 10 6 16 2 44M40 52c-3-4-9-1-7 3l7 7 7-7c2-4-4-7-7-3z',
};

export function CardArt({ kind }) {
  return (
    <svg aria-hidden="true" className="lagoon-only lagoon-card-art" viewBox="0 0 80 80" fill="none">
      <path className="lagoon-line" d={LAGOON_ART[kind]} />
    </svg>
  );
}

// A folder with two papers that smiles. The Sketch themes show it when a list is empty.
function DoodleFolder() {
  return (
    <div className="sketch-only doodle-folder">
      <div className="folder-back"><div className="folder-tab" /></div>
      <div className="doodle-papers">
        <div className="paper file-1">
          <div className="scribble-line" />
          <div className="scribble-line short" />
          <div className="scribble-line" />
        </div>
        <div className="paper file-2">
          <svg viewBox="0 0 24 24" className="doodle-image-icon" fill="none">
            <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
            <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
            <path d="M21 15l-5-5L5 21" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <div className="folder-front">
        <svg className="folder-smile" viewBox="0 0 24 24" fill="none">
          <path d="M7 14q5 5 10 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>
      <svg className="doodle-paperclip" viewBox="0 0 24 24" fill="none">
        <path d="M12 4v14c0 2-3 2-3 0V6c0-3 6-3 6 0v10c0 2-2 2-2 0V8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <svg className="doodle-decor sparkle-1" viewBox="0 0 24 24">
        <path d="M12 0c0 6.6 5.4 12 12 12-6.6 0-12 5.4-12 12 0-6.6-5.4-12-12-12C6.6 12 12 6.6 12 0z" />
      </svg>
      <svg className="doodle-decor star-1" viewBox="0 0 24 24">
        <path d="M12 2l3 7 7 1-5 5 1.5 7-6.5-3.5L5.5 22 7 15l-5-5 7-1z" />
      </svg>
    </div>
  );
}

// A cloud with a face over a sprout, in Lagoon.
function LagoonCloud() {
  return (
    <svg className="lagoon-only lagoon-empty" viewBox="0 0 160 110" fill="none">
      <path className="lagoon-line lagoon-float" d="M40 70a20 20 0 0 1 6-39 26 26 0 0 1 50-4 22 22 0 0 1 22 43z" />
      <path className="lagoon-line" d="M64 50v4M88 50v4M70 60c4 4 10 4 14 0" />
      <path className="lagoon-line" d="M77 106V84M77 94c-8 0-12-6-12-12 8 0 12 6 12 12zM77 90c6 0 10-5 10-10-6 0-10 5-10 10z" />
      <path className="lagoon-line lagoon-spark" d="M130 20v10M125 25h10M22 36v8M18 40h8" />
    </svg>
  );
}

// A speech bubble with dots in it, in Comic.
function ComicBubble() {
  return (
    <svg className="comic-only comic-empty" viewBox="0 0 120 90">
      <path className="comic-bubble" d="M14 10h92a8 8 0 0 1 8 8v38a8 8 0 0 1-8 8H48L28 82l4-18H14a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8z" />
      <circle className="comic-dot" cx="40" cy="37" r="5" />
      <circle className="comic-dot" cx="60" cy="37" r="5" />
      <circle className="comic-dot" cx="80" cy="37" r="5" />
    </svg>
  );
}

// A dog that pants, looks up and tilts its head, in Sky.
function WaitingDog() {
  const leg = (side) => (
    <div className={`dog__${side}-leg leg`}>
      <div className={`dog__${side}-paw paw`} />
      <div className={`dog__${side}-top top`} />
    </div>
  );
  return (
    <div className="sky-only dog-scene">
      <div className="dog">
        <div className="dog__paws">{leg('bl')}{leg('fl')}{leg('fr')}</div>
        <div className="dog__body"><div className="dog__tail" /></div>
        <div className="dog__head">
          <div className="dog__snout">
            <div className="dog__eyes"><div className="dog__eye-l" /><div className="dog__eye-r" /></div>
          </div>
        </div>
        <div className="dog__head-c"><div className="dog__ear-r" /><div className="dog__ear-l" /></div>
      </div>
    </div>
  );
}

// A hamster running in its wheel, in Retro.
function HamsterWheel() {
  return (
    <div className="retro-only wheel-and-hamster">
      <div className="wheel" />
      <div className="hamster">
        <div className="hamster__body">
          <div className="hamster__head">
            <div className="hamster__ear" />
            <div className="hamster__eye" />
            <div className="hamster__nose" />
          </div>
          <div className="hamster__limb hamster__limb--fr" />
          <div className="hamster__limb hamster__limb--fl" />
          <div className="hamster__limb hamster__limb--br" />
          <div className="hamster__limb hamster__limb--bl" />
          <div className="hamster__tail" />
        </div>
      </div>
      <div className="spoke" />
    </div>
  );
}

// For empty lists. A theme with its own picture shows it in place of the icon that follows.
export function EmptyArt() {
  return (
    <div aria-hidden="true" className="theme-empty">
      <WaitingDog />
      <HamsterWheel />
      <SleepingCat />
      <DoodleFolder />
      <LagoonCloud />
      <ComicBubble />
    </div>
  );
}

// Eight dots that fly off into the distance one after another. The optional themes show it while a page loads.
export function DotLoader() {
  return (
    <div aria-hidden="true" className="dot-loader">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="dot" />)}
    </div>
  );
}
