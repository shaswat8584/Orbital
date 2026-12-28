import React from 'react';

// Decoration for the Sky and Retro themes. styles/themes.css hides it in every other theme.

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
    </>
  );
}
