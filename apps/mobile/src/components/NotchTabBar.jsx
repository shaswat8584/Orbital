import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Bell, CircleDot, Home, Search, Settings } from 'lucide-react-native';
import { useTheme } from '../lib/theme.js';

const BAR_HEIGHT = 72;
const RADIUS = 26; // 52px circle diameter
const RAISE = 26;
const SIDE_PAD = 0;
const CORNER = 20;
const NOTCH_HALF = 36; // 72px notch diameter

const TAB_ICONS = {
  home: Home,
  index: CircleDot,
  inbox: Bell,
  search: Search,
  settings: Settings,
};

function clampCx(w, x, corner) {
  const minCx = corner + NOTCH_HALF;
  const maxCx = Math.max(minCx, w - corner - NOTCH_HALF);
  return Math.min(maxCx, Math.max(minCx, x));
}

function notchPath(w, h, x, r, corner, pad = 0) {
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  const depth = r + 10; // exact cradle for 52px circle inside 72px notch
  const cx = clampCx(iw, x - pad, corner);

  return [
    `M ${pad} ${pad + corner}`,
    `Q ${pad} ${pad} ${pad + corner} ${pad}`,
    `L ${pad + cx - NOTCH_HALF} ${pad}`,
    `C ${pad + cx - NOTCH_HALF + 10} ${pad} ${pad + cx - r - 6} ${pad + depth} ${pad + cx} ${pad + depth}`,
    `C ${pad + cx + r + 6} ${pad + depth} ${pad + cx + NOTCH_HALF - 10} ${pad} ${pad + cx + NOTCH_HALF} ${pad}`,
    `L ${pad + iw - corner} ${pad}`,
    `Q ${pad + iw} ${pad} ${pad + iw} ${pad + corner}`,
    `L ${pad + iw} ${pad + ih}`,
    `L ${pad} ${pad + ih}`,
    'Z',
  ].join(' ');
}

export function NotchTabBar({ state, descriptors, navigation }) {
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const insets = useSafeAreaInsets();

  const [barWidth, setBarWidth] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [animPos, setAnimPos] = useState(state.index);

  const posAnim = useRef(new Animated.Value(state.index)).current;

  useEffect(() => {
    const id = posAnim.addListener(({ value }) => setAnimPos(value));
    return () => posAnim.removeListener(id);
  }, [posAnim]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) =>
      setReduceMotion(Boolean(enabled))
    );
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      posAnim.setValue(state.index);
      return;
    }
    Animated.timing(posAnim, {
      toValue: state.index,
      duration: 360,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [posAnim, reduceMotion, state.index]);

  const useFillAccent = isRetro || isSky || isInk || isSketch || isLagoon || isComic;
  const barColor = isRetro || isSketch ? colors.navBg : colors.surface;
  const circleColor = useFillAccent ? colors.accentFill : colors.accent;
  const onCircle = colors.onAccent;
  const idleColor = isRetro
    ? colors.textSecondary
    : isSketch
      ? colors.textPrimary
      : isComic
        ? colors.textSecondary
        : colors.textMuted;
  const outlineColor =
    isRetro || isComic || isSketch ? colors.ink : isSky ? null : colors.border;
  const outlineWidth = isRetro || isComic ? 2 : isSketch ? 1.5 : 1;
  const corner = isRetro ? 14 : isComic ? 10 : isSketch ? 18 : CORNER;

  const svgPad = outlineColor ? outlineWidth : 0;
  const count = state.routes.length;
  const slotWidth = barWidth > 0 ? (barWidth - SIDE_PAD * 2) / count : 0;
  const centerOf = (i) => {
    const raw = SIDE_PAD + slotWidth * (i + 0.5);
    if (barWidth <= 0) return raw;
    return svgPad + clampCx(barWidth - svgPad * 2, raw - svgPad, corner);
  };

  const cx = centerOf(animPos);
  const frac = animPos - Math.floor(animPos);
  const lift = Math.sin(frac * Math.PI) * 10;
  const activeRouteIdx = Math.max(0, Math.min(count - 1, Math.round(animPos)));
  const activeRoute = state.routes[activeRouteIdx];
  const ActiveIcon = TAB_ICONS[activeRoute?.name] || CircleDot;

  const d = useMemo(() => {
    if (barWidth <= 0) return '';
    return notchPath(barWidth, BAR_HEIGHT, cx, RADIUS, corner, svgPad);
  }, [barWidth, corner, cx, svgPad]);

  if (keyboardOpen) return null;

  return (
    <View
      pointerEvents="box-none"
      style={styles.outer}
    >
      {insets.bottom > 0 ? (
        <View style={[styles.bottomInset, { height: insets.bottom, backgroundColor: barColor }]} />
      ) : null}
      <View
        style={[styles.container, { bottom: insets.bottom }]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {barWidth > 0 ? (
          <>
            <View style={styles.barSvg}>
              <Svg width={barWidth} height={BAR_HEIGHT}>
                <Path
                  d={d}
                  fill={barColor}
                  stroke={outlineColor || 'none'}
                  strokeWidth={outlineColor ? outlineWidth : 0}
                />
              </Svg>
            </View>

            {state.routes.map((route, i) => {
              const { options } = descriptors[route.key];
              const label = options.title || route.name;
              const isFocused = state.index === i;
              const Icon = TAB_ICONS[route.name] || CircleDot;
              const badge = options.tabBarBadge;
              const opacity = Math.min(1, Math.max(0, Math.abs(animPos - i)));

              const onPress = () => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!isFocused && !event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              };

              return (
                <Pressable
                  key={route.key}
                  onPress={onPress}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isFocused }}
                  accessibilityLabel={label}
                  style={[
                    styles.slot,
                    {
                      left: centerOf(i) - slotWidth / 2,
                      width: slotWidth,
                    },
                  ]}
                >
                  <View style={[styles.slotContent, { opacity }]}>
                    <View style={styles.iconWrap}>
                      <Icon color={idleColor} size={24} strokeWidth={1.85} />
                      {badge ? (
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor: useFillAccent ? colors.accentFill : colors.accent,
                              borderColor: isRetro || isComic || isSketch ? colors.ink : barColor,
                            },
                          ]}
                        >
                          <Text style={[styles.badgeText, { color: colors.onAccent }]}>
                            {badge}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.slotLabel,
                        {
                          color: idleColor,
                          fontFamily: isRetro ? fonts.heading : fonts.medium,
                          fontWeight: isRetro ? '400' : '500',
                        },
                      ]}
                    >
                      {label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}

            <View
              pointerEvents="none"
              style={[
                styles.bubble,
                {
                  left: cx - RADIUS,
                  top: RAISE - RADIUS + 7 - lift,
                  width: RADIUS * 2,
                  height: RADIUS * 2,
                  borderRadius: RADIUS,
                  backgroundColor: circleColor,
                  borderWidth: outlineColor ? outlineWidth : 0,
                  borderColor: outlineColor || 'transparent',
                },
              ]}
            >
              <ActiveIcon color={onCircle} size={24} strokeWidth={2.1} />
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottomInset: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  container: {
    position: 'relative',
    height: RAISE + BAR_HEIGHT,
  },
  barSvg: {
    position: 'absolute',
    top: RAISE,
    left: 0,
    right: 0,
    height: BAR_HEIGHT,
  },
  slot: {
    position: 'absolute',
    top: RAISE,
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  slotLabel: {
    fontSize: 12,
    lineHeight: 14,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
});

export default NotchTabBar;
