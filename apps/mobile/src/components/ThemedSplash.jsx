import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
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

function InkSplash({ colors, fonts, reduceMotion, spin }) {
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      slide.setValue(0.35);
      return undefined;
    }

    const slideLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, {
          toValue: 1,
          duration: 1150,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(slide, {
          toValue: 0,
          duration: 1150,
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

  const edge = colors.edge || colors.border;
  const pageBg = colors.page || colors.background;
  const trackFill = colors.accentFill || colors.accent;
  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 102],
  });

  return (
    <View style={[styles.container, { backgroundColor: pageBg }]}>
      <View style={styles.inkShadowWrap}>
        <View style={[styles.inkShadow, { backgroundColor: edge }]} />
        <View
          style={[
            styles.inkCard,
            {
              backgroundColor: colors.surface,
              borderColor: edge,
            },
          ]}
        >
          <View
            style={[
              styles.inkMarkWell,
              {
                backgroundColor: colors.banner || colors.surfaceHover,
                borderColor: colors.border,
              },
            ]}
          >
            <OrbitMark size={72} colors={colors} spin={spin} />
          </View>

          <Text
            style={[
              styles.inkWordmark,
              { color: colors.textPrimary, fontFamily: fonts.heading },
            ]}
          >
            Orbital
          </Text>
          <Text
            style={[
              styles.inkSubtitle,
              { color: colors.textMuted, fontFamily: fonts.body },
            ]}
          >
            Loading workspace
          </Text>

          <View
            style={[
              styles.inkTrack,
              {
                borderColor: colors.textPrimary,
                backgroundColor: colors.background,
              },
            ]}
          >
            <Animated.View
              style={[
                styles.inkIndicator,
                {
                  backgroundColor: trackFill,
                  transform: [{ translateX }],
                },
              ]}
            />
          </View>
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

function SketchSplash({ colors, fonts, mode, reduceMotion, spin }) {
  const bob = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      bob.setValue(0);
      slide.setValue(0.35);
      return undefined;
    }

    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: -4,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    bobLoop.start();

    const slideLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, {
          toValue: 1,
          duration: 1150,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(slide, {
          toValue: 0,
          duration: 1150,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    slideLoop.start();

    return () => {
      bobLoop.stop();
      slideLoop.stop();
    };
  }, [bob, reduceMotion, slide]);

  const ink = colors.ink || colors.textPrimary;
  const pop = colors.accentFill || colors.accent;
  const popSoft = colors.tints?.popSoft || colors.surfaceActive;
  const sea = colors.tints?.sea || colors.navBg;
  const isCitrus = mode === 'sketch-citrus';
  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 102],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <RetroDots />
      <View style={styles.sketchShadowWrap}>
        <View
          style={[
            styles.sketchUnderCard,
            isCitrus
              ? { backgroundColor: colors.tints?.under || pop, borderColor: ink }
              : {
                  backgroundColor: 'transparent',
                  borderColor: ink,
                  borderStyle: 'dotted',
                },
          ]}
        />
        <View
          style={[
            styles.sketchCard,
            {
              backgroundColor: popSoft,
              borderColor: ink,
            },
          ]}
        >
          <View style={[styles.sketchPin, { backgroundColor: colors.background, borderColor: ink }]} />

          <Animated.View style={{ transform: [{ translateY: bob }] }}>
            {isCitrus ? (
              <Svg accessible={false} width={96} height={44} viewBox="0 0 96 44" fill="none">
                <Rect x="4" y="6" width="32" height="32" rx="10" fill={pop} stroke={ink} strokeWidth="2.5" />
                <Path d="M16 14v16l12-8z" fill={ink} />
                {[12, 22, 16, 28, 18, 24, 14].map((h, i) => (
                  <Rect
                    key={i}
                    x={46 + i * 7}
                    y={22 - h / 2}
                    width="3.5"
                    height={h}
                    rx="1.75"
                    fill={i < 3 ? colors.tints?.popDeep || pop : sea}
                  />
                ))}
              </Svg>
            ) : (
              <OrbitMark size={72} colors={colors} spin={spin} />
            )}
          </Animated.View>

          <Text
            style={[
              styles.sketchWordmark,
              { color: ink, fontFamily: fonts.heading },
            ]}
          >
            Orbital
          </Text>
          <Text
            style={[
              styles.inkSubtitle,
              { color: colors.textSecondary, fontFamily: fonts.body },
            ]}
          >
            Sketching workspace
          </Text>

          <View
            style={[
              styles.sketchTrack,
              {
                borderColor: ink,
                backgroundColor: colors.background,
              },
            ]}
          >
            <Animated.View
              style={[
                styles.sketchIndicator,
                {
                  backgroundColor: pop,
                  transform: [{ translateX }],
                },
              ]}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function LagoonSplash({ colors, fonts, reduceMotion, spin }) {
  const float = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      float.setValue(0);
      slide.setValue(0.35);
      return undefined;
    }

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: -5,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    floatLoop.start();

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
      floatLoop.stop();
      slideLoop.stop();
    };
  }, [float, reduceMotion, slide]);

  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-16, 94],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <RetroDots />
      <View
        style={[
          styles.lagoonPanel,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <Animated.View style={{ transform: [{ translateY: float }] }}>
          <Svg accessible={false} width={112} height={72} viewBox="0 0 112 72" fill="none">
            <Path
              d="M28 50a14 14 0 0 1 4-27 18 18 0 0 1 35-3 15 15 0 0 1 15 30z"
              stroke={colors.textPrimary}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M96 14v8M92 18h8M14 26v6M11 29h6"
              stroke={colors.accent}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>

        <OrbitMark size={64} colors={colors} spin={spin} />

        <Text
          style={[
            styles.lagoonWordmark,
            { color: colors.textPrimary, fontFamily: fonts.heading },
          ]}
        >
          Orbital
        </Text>

        <View
          style={[
            styles.lagoonTrack,
            { backgroundColor: colors.page || colors.surfaceActive },
          ]}
        >
          <Animated.View
            style={[
              styles.lagoonIndicator,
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

function ComicSplash({ colors, fonts, reduceMotion, spin }) {
  const pulse = useRef(new Animated.Value(reduceMotion ? 1 : 0.94)).current;
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(1);
      slide.setValue(0.35);
      return undefined;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.04,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.94,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    const slideLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, {
          toValue: 1,
          duration: 1050,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(slide, {
          toValue: 0,
          duration: 1050,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    slideLoop.start();

    return () => {
      pulseLoop.stop();
      slideLoop.stop();
    };
  }, [pulse, reduceMotion, slide]);

  const ink = colors.ink || colors.textPrimary;
  const yellow = colors.accentFill || colors.headerBg;
  const red = colors.tints?.red || colors.danger;
  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-16, 102],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <RetroDots />
      <View style={styles.comicShadowWrap}>
        <View style={[styles.comicShadow, { backgroundColor: ink }]} />
        <View
          style={[
            styles.comicCard,
            {
              backgroundColor: yellow,
              borderColor: ink,
            },
          ]}
        >
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Svg accessible={false} width={128} height={88} viewBox="0 0 160 120">
              <Path
                d="M80 4l12 22 24-12-4 26 28-2-18 20 22 16-28 4 8 26-24-14-14 22-10-24-26 12 6-26-28-2 22-16-16-22 28 4-2-26 24 14z"
                fill={red}
                stroke={ink}
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <SvgText
                x="80"
                y="68"
                textAnchor="middle"
                fill={colors.surface}
                stroke={ink}
                strokeWidth="2.5"
                fontSize="30"
                fontWeight="700"
              >
                Pow
              </SvgText>
            </Svg>
          </Animated.View>

          <Text
            style={[
              styles.comicWordmark,
              { color: ink, fontFamily: fonts.heading },
            ]}
          >
            Orbital
          </Text>

          <OrbitMark size={48} colors={{ ...colors, accent: ink }} spin={spin} />

          <View
            style={[
              styles.comicTrack,
              {
                borderColor: ink,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Animated.View
              style={[
                styles.comicIndicator,
                {
                  backgroundColor: red,
                  transform: [{ translateX }],
                },
              ]}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

export function ThemedSplash({ ready = false, onFinish }) {
  const { colors, fonts, mode, isRetro, isSky, isInk, isSketch, isLagoon, isComic } = useTheme();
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
      ) : isInk ? (
        <InkSplash
          colors={colors}
          fonts={fonts}
          reduceMotion={reduceMotion}
          spin={spin}
        />
      ) : isSketch ? (
        <SketchSplash
          colors={colors}
          fonts={fonts}
          mode={mode}
          reduceMotion={reduceMotion}
          spin={spin}
        />
      ) : isLagoon ? (
        <LagoonSplash
          colors={colors}
          fonts={fonts}
          reduceMotion={reduceMotion}
          spin={spin}
        />
      ) : isComic ? (
        <ComicSplash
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
  inkShadowWrap: {
    width: '100%',
    maxWidth: 268,
    position: 'relative',
  },
  inkShadow: {
    position: 'absolute',
    top: 4,
    left: 2,
    right: -2,
    bottom: -4,
    borderRadius: 20,
  },
  inkCard: {
    alignItems: 'center',
    borderWidth: 2,
    borderRadius: 20,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  inkMarkWell: {
    width: 104,
    height: 104,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inkWordmark: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  inkSubtitle: {
    fontSize: 13,
    marginTop: -spacing.sm,
  },
  inkTrack: {
    width: 160,
    height: 12,
    borderWidth: 2,
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  inkIndicator: {
    width: 68,
    height: '100%',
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
  sketchShadowWrap: {
    width: '100%',
    maxWidth: 268,
    position: 'relative',
  },
  sketchUnderCard: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: -6,
    bottom: -6,
    borderRadius: 20,
    borderWidth: 2,
  },
  sketchCard: {
    alignItems: 'center',
    borderWidth: 2,
    borderRadius: 20,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    position: 'relative',
  },
  sketchPin: {
    position: 'absolute',
    top: -7,
    right: 24,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  sketchWordmark: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sketchTrack: {
    width: 160,
    height: 12,
    borderWidth: 2,
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  sketchIndicator: {
    width: 68,
    height: '100%',
  },
  lagoonPanel: {
    width: '100%',
    maxWidth: 264,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 24,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  lagoonWordmark: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  lagoonTrack: {
    width: 144,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  lagoonIndicator: {
    width: 60,
    height: 8,
    borderRadius: 4,
  },
  comicShadowWrap: {
    width: '100%',
    maxWidth: 268,
    position: 'relative',
  },
  comicShadow: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: -6,
    bottom: -6,
    borderRadius: 10,
  },
  comicCard: {
    alignItems: 'center',
    borderWidth: 3,
    borderRadius: 10,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  comicWordmark: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  comicTrack: {
    width: 160,
    height: 14,
    borderWidth: 2.5,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  comicIndicator: {
    width: 68,
    height: '100%',
  },
});

export default ThemedSplash;
