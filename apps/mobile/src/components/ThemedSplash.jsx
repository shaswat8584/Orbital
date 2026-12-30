import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { radii, spacing, useTheme } from '../lib/theme.js';
import { PixelSprite } from './PixelSprite.jsx';
import { RetroDots } from './RetroDots.jsx';

const STEP_COUNT = 5;

function OrbitMark({ size = 76, colors, spin, scale }) {
  const rotation = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const content = (
    <View style={[styles.orbitWrap, { width: size, height: size }]}>
      <Svg
        accessible={false}
        width={size}
        height={size}
        viewBox="0 0 64 64"
        style={StyleSheet.absoluteFill}
      >
        <Circle
          cx="32"
          cy="32"
          r="9"
          fill="none"
          stroke={colors.textPrimary}
          strokeWidth="3.5"
        />
      </Svg>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ rotate: rotation }] },
        ]}
      >
        <Svg accessible={false} width={size} height={size} viewBox="0 0 64 64">
          <Path
            d="M 32 10 A 22 22 0 1 1 10 32"
            fill="none"
            stroke={colors.accent}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <Circle cx="32" cy="10" r="4.5" fill={colors.accent} />
        </Svg>
      </Animated.View>
    </View>
  );

  if (scale) {
    return (
      <Animated.View style={{ transform: [{ scale }] }}>
        {content}
      </Animated.View>
    );
  }

  return content;
}

function RetroSplash({ colors, fonts, reduceMotion, ready }) {
  const bob = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(reduceMotion || ready ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion || ready) {
      bob.setValue(0);
      progress.setValue(1);
      return undefined;
    }

    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: -4,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    bobLoop.start();

    const stepLoop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    stepLoop.start();

    return () => {
      bobLoop.stop();
      stepLoop.stop();
    };
  }, [bob, progress, ready, reduceMotion]);

  const ink = colors.ink || colors.textPrimary;
  const barFill = colors.accentFill || colors.accent;
  const skyBar = colors.tints?.sky || '#A9CBEE';
  const creamChip = colors.tints?.cream || '#F6BE96';
  const mintChip = colors.tints?.mint || '#A9D9BC';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <RetroDots />
      <View style={styles.retroShadowWrap}>
        <View style={[styles.retroShadow, { backgroundColor: ink }]} />
        <View
          style={[
            styles.retroWindow,
            {
              backgroundColor: colors.surface,
              borderColor: ink,
            },
          ]}
        >
          <View
            style={[
              styles.retroTitleBar,
              {
                backgroundColor: skyBar,
                borderBottomColor: ink,
              },
            ]}
          >
            <Text
              style={[
                styles.retroTitleBarText,
                { color: ink, fontFamily: fonts.heading },
              ]}
            >
              Launching Orbital
            </Text>
            <View style={styles.retroWindowControls}>
              <View style={[styles.retroSquare, { backgroundColor: colors.surface, borderColor: ink }]} />
              <View style={[styles.retroSquare, { backgroundColor: creamChip, borderColor: ink }]} />
              <View style={[styles.retroSquare, { backgroundColor: mintChip, borderColor: ink }]} />
            </View>
          </View>

          <View style={styles.retroBody}>
            <View style={styles.retroScene}>
              <View style={styles.retroSpriteLeft}>
                <PixelSprite name="star" scale={2} />
                <View style={styles.retroPlanetWrap}>
                  <PixelSprite name="planet" scale={2} />
                </View>
              </View>
              <Animated.View style={{ transform: [{ translateY: bob }] }}>
                <PixelSprite name="rocket" scale={3} />
              </Animated.View>
              <View style={styles.retroSpriteRight}>
                <PixelSprite name="spark" scale={2} />
              </View>
            </View>

            <Text
              style={[
                styles.retroWordmark,
                { color: colors.accent, fontFamily: fonts.heading },
              ]}
            >
              Orbital
            </Text>

            <View
              style={[
                styles.retroBarTrack,
                {
                  borderColor: ink,
                  backgroundColor: colors.surfaceHover,
                },
              ]}
            >
              {Array.from({ length: STEP_COUNT }).map((_, index) => {
                const start = index / STEP_COUNT;
                const opacity =
                  index === 0
                    ? 1
                    : progress.interpolate({
                        inputRange: [0, start, Math.min(start + 0.01, 1), 1],
                        outputRange: [0, 0, 1, 1],
                        extrapolate: 'clamp',
                      });
                return (
                  <Animated.View
                    key={index}
                    style={[
                      styles.retroBarStep,
                      {
                        backgroundColor: barFill,
                        borderColor: ink,
                        opacity,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function SkySplash({ colors, fonts, reduceMotion, spin }) {
  const entranceScale = useRef(new Animated.Value(reduceMotion ? 1 : 0.86)).current;
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      entranceScale.setValue(1);
      slide.setValue(0.35);
      return undefined;
    }

    const spring = Animated.spring(entranceScale, {
      toValue: 1,
      friction: 7,
      tension: 60,
      useNativeDriver: true,
    });
    spring.start();

    const slideLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(slide, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    slideLoop.start();

    return () => {
      spring.stop();
      slideLoop.stop();
    };
  }, [entranceScale, reduceMotion, slide]);

  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-16, 86],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        pointerEvents="none"
        style={[
          styles.skyOrbTopLeft,
          { backgroundColor: colors.tints?.sky || colors.surfaceHover },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.skyOrbBottomRight,
          { backgroundColor: colors.tints?.lavender || colors.surfaceHover },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.skyOrbCenterRight,
          { backgroundColor: colors.tints?.mint || colors.surfaceHover },
        ]}
      />

      <View style={styles.centerContent}>
        <OrbitMark size={80} colors={colors} spin={spin} scale={entranceScale} />
        <Text
          style={[
            styles.skyWordmark,
            { color: colors.textPrimary, fontFamily: fonts.heading },
          ]}
        >
          Orbital
        </Text>
        <View
          style={[
            styles.skyTrack,
            { backgroundColor: colors.surfaceActive },
          ]}
        >
          <Animated.View
            style={[
              styles.skyIndicator,
              {
                backgroundColor: colors.accentFill || colors.accent,
                transform: [{ translateX }],
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

function DefaultSplash({ colors, reduceMotion, spin }) {
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      slide.setValue(0.3);
      return undefined;
    }

    const slideLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(slide, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    slideLoop.start();

    return () => {
      slideLoop.stop();
    };
  }, [reduceMotion, slide]);

  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-12, 84],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.centerContent}>
        <OrbitMark size={76} colors={colors} spin={spin} />
        <Text style={[styles.defaultWordmark, { color: colors.textPrimary }]}>
          Orbital
        </Text>
        <View style={[styles.defaultTrack, { backgroundColor: colors.border }]}>
          <Animated.View
            style={[
              styles.defaultIndicator,
              {
                backgroundColor: colors.accent,
                transform: [{ translateX }],
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

export function ThemedSplash({ ready = false, onFinish }) {
  const { colors, fonts, isRetro, isSky } = useTheme();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [hidden, setHidden] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const finishedRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});

    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      }
    );

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (isRetro || reduceMotion || hidden) {
      spin.setValue(0);
      return undefined;
    }

    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 2400,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [hidden, isRetro, reduceMotion, spin]);

  useEffect(() => {
    if (!ready || finishedRef.current) return undefined;

    if (reduceMotion) {
      finishedRef.current = true;
      setHidden(true);
      onFinish?.();
      return undefined;
    }

    const anim = Animated.timing(fade, {
      toValue: 0,
      duration: 240,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished && !finishedRef.current) {
        finishedRef.current = true;
        setHidden(true);
        onFinish?.();
      }
    });

    return () => {
      anim.stop();
    };
  }, [fade, onFinish, ready, reduceMotion]);

  if (hidden) return null;

  return (
    <Animated.View
      pointerEvents={ready ? 'none' : 'auto'}
      accessibilityLabel="Loading Orbital"
      style={[StyleSheet.absoluteFill, styles.overlay, { opacity: fade }]}
    >
      {isRetro ? (
        <RetroSplash
          colors={colors}
          fonts={fonts}
          reduceMotion={reduceMotion}
          ready={ready}
        />
      ) : isSky ? (
        <SkySplash
          colors={colors}
          fonts={fonts}
          reduceMotion={reduceMotion}
          spin={spin}
        />
      ) : (
        <DefaultSplash
          colors={colors}
          reduceMotion={reduceMotion}
          spin={spin}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 100,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: spacing.xl,
  },
  centerContent: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  orbitWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  defaultWordmark: {
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: -0.4,
  },
  defaultTrack: {
    width: 120,
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
  },
  defaultIndicator: {
    width: 48,
    height: 2,
    borderRadius: 1,
  },
  skyOrbTopLeft: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    top: -60,
    left: -70,
    opacity: 0.72,
  },
  skyOrbBottomRight: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    bottom: -80,
    right: -80,
    opacity: 0.68,
  },
  skyOrbCenterRight: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    top: '34%',
    right: -50,
    opacity: 0.55,
  },
  skyWordmark: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  skyTrack: {
    width: 136,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  skyIndicator: {
    width: 56,
    height: 6,
    borderRadius: 3,
  },
  retroShadowWrap: {
    width: '100%',
    maxWidth: 280,
    position: 'relative',
  },
  retroShadow: {
    position: 'absolute',
    top: 4,
    left: 4,
    right: -4,
    bottom: -4,
    borderRadius: radii.sm,
  },
  retroWindow: {
    borderWidth: 2,
    borderRadius: radii.sm,
    overflow: 'hidden',
  },
  retroTitleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 2,
  },
  retroTitleBarText: {
    fontSize: 13,
    fontWeight: '600',
  },
  retroWindowControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  retroSquare: {
    width: 10,
    height: 10,
    borderWidth: 1.5,
  },
  retroBody: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  retroScene: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    minHeight: 56,
  },
  retroSpriteLeft: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  retroPlanetWrap: {
    marginTop: spacing.xs,
  },
  retroSpriteRight: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  retroWordmark: {
    fontSize: 32,
    fontWeight: '600',
  },
  retroBarTrack: {
    width: 180,
    height: 20,
    borderWidth: 2,
    padding: 2,
    flexDirection: 'row',
    gap: 2,
  },
  retroBarStep: {
    flex: 1,
    borderWidth: 1,
  },
});

export default ThemedSplash;
