import Svg, { Rect } from 'react-native-svg';
import { useTheme } from '../lib/theme.js';

// Ported verbatim from apps/web/src/components/common/ThemeDecor.jsx.
const PALETTE = {
  k: '#3B2622',
  w: '#FFF8EE',
  r: '#D9695F',
  o: '#E79A66',
  l: '#F6BE96',
  y: '#F3CF8B',
  b: '#8DB8E8',
  p: '#CDB8EA',
  v: '#A58AD6',
  g: '#8CCBA5',
};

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

export function PixelSprite({ name, scale = 2, style, force = false }) {
  const { isRetro } = useTheme();
  if (!force && !isRetro) return null;

  const rows = SPRITES[name];
  if (!rows) return null;
  const width = rows[0].length;
  const height = rows.length;

  return (
    <Svg
      accessible={false}
      width={width * scale}
      height={height * scale}
      viewBox={`0 0 ${width} ${height}`}
      style={style}
    >
      {rows.flatMap((row, y) =>
        [...row].map((pixel, x) =>
          pixel === '.' ? null : (
            <Rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width={1}
              height={1}
              fill={PALETTE[pixel]}
            />
          )
        )
      )}
    </Svg>
  );
}

export default PixelSprite;
