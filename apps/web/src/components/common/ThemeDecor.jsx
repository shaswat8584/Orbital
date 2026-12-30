import React from 'react';

// Decoration for the Sky, Ink and Retro themes. styles/themes.css hides it in every other theme.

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

// For empty lists. The Ink themes show it in place of the icon that follows it.
export function SleepingCat() {
  return (
    <svg aria-hidden="true" className="ink-only ink-sleep" viewBox="0 0 200 110" fill="none">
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
    </>
  );
}
