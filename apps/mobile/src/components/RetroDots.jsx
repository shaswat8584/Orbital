import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';
import { useTheme } from '../lib/theme.js';

// Theme-aware subtle paper/backdrop decorations.
// Retro: dotted paper matching web's radial-gradient(#EBD7C2 1px, transparent 1px) / 12px.
// Comic: subtle halftone dots matching web's radial-gradient(rgb(0 0 0 / 0.08) 1px, transparent 1.4px) / 8px.
// Sketch: subtle notebook pen grid lines.
// Lagoon: subtle deep-teal curved wave/arc line strokes.
// Pass maskTop on stack screens with a header bar so the pattern does not bleed into the status bar inset.
export function RetroDots({ maskTop = false }) {
  const { colors, isRetro, isComic, isSketch, isLagoon } = useTheme();
  const insets = useSafeAreaInsets();
  if (!isRetro && !isComic && !isSketch && !isLagoon) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      {isRetro ? (
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="retro-dots" width="12" height="12" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1.2" fill={colors.dot || '#EBD7C2'} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#retro-dots)" />
        </Svg>
      ) : null}

      {isComic ? (
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="comic-halftone" width="8" height="8" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill={colors.dot || 'rgba(0, 0, 0, 0.08)'} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#comic-halftone)" />
        </Svg>
      ) : null}

      {isSketch ? (
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="sketch-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <Line
                x1="0"
                y1="23.5"
                x2="24"
                y2="23.5"
                stroke={colors.ink || '#1E1F1C'}
                strokeWidth="0.75"
                strokeOpacity="0.06"
              />
              <Line
                x1="23.5"
                y1="0"
                x2="23.5"
                y2="24"
                stroke={colors.ink || '#1E1F1C'}
                strokeWidth="0.75"
                strokeOpacity="0.05"
              />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#sketch-grid)" />
        </Svg>
      ) : null}

      {isLagoon ? (
        <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
          <Path
            d="M -20 120 Q 120 70 220 130 T 430 100"
            fill="none"
            stroke={colors.accent || '#8CC3D3'}
            strokeWidth="1.25"
            strokeOpacity="0.1"
          />
          <Path
            d="M -20 260 Q 140 310 260 250 T 430 290"
            fill="none"
            stroke={colors.accent || '#8CC3D3'}
            strokeWidth="1"
            strokeOpacity="0.08"
          />
          <Path
            d="M -20 520 Q 100 470 240 530 T 430 490"
            fill="none"
            stroke={colors.accent || '#8CC3D3'}
            strokeWidth="1.25"
            strokeOpacity="0.09"
          />
          <Path
            d="M -20 680 Q 150 730 280 670 T 430 710"
            fill="none"
            stroke={colors.accent || '#8CC3D3'}
            strokeWidth="1"
            strokeOpacity="0.07"
          />
        </Svg>
      ) : null}

      {maskTop && insets.top > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: insets.top,
            backgroundColor: colors.headerBg,
          }}
        />
      ) : null}
    </View>
  );
}

export default RetroDots;
