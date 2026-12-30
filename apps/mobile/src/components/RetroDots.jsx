import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { useTheme } from '../lib/theme.js';

// Dotted paper background matching web's Retro radial-gradient(#EBD7C2 1px, transparent 1px) / 12px.
// Pass maskTop on stack screens with a header bar so dots do not bleed into the status bar inset.
export function RetroDots({ maskTop = false }) {
  const { colors, isRetro } = useTheme();
  const insets = useSafeAreaInsets();
  if (!isRetro) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="retro-dots" width="12" height="12" patternUnits="userSpaceOnUse">
            <Circle cx="2" cy="2" r="1.2" fill={colors.dot || '#EBD7C2'} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#retro-dots)" />
      </Svg>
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
