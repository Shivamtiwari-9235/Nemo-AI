import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
} from 'react-native';

const ASSET_MAP = {
  waving: require('../../../assets/nemo/nemo-waving.png'),
  coinJar: require('../../../assets/nemo/nemo-coin-jar.png'),
};

const SIZE_PRESETS = {
  xs: 28,
  sm: 40,
  md: 72,
  lg: 140,
  xl: 200,
};

const EXPRESSION_CONFIG = {
  neutral: { asset: 'waving', label: 'Nemo', rotation: '0deg', droop: 0 },
  happy: { asset: 'coinJar', label: 'Nemo is happy', rotation: '0deg', droop: 0 },
  thinking: { asset: 'waving', label: 'Nemo is thinking', rotation: '0deg', droop: 0 },
  concerned: { asset: 'waving', label: 'Nemo is concerned', rotation: '4deg', droop: 2 },
  curious: { asset: 'waving', label: 'Nemo is curious', rotation: '-3deg', droop: 0 },
  celebrating: { asset: 'coinJar', label: 'Nemo is celebrating', rotation: '0deg', droop: 0 },
};

const LEGACY_EXPRESSIONS = {
  idle: 'neutral',
  listening: 'curious',
  answering: 'happy',
  concern: 'concerned',
};

const MASCOT_STATES = ['idle', 'listening', 'thinking', 'speaking', 'happy'];

function resolveSize(size) {
  if (typeof size === 'string') return SIZE_PRESETS[size] || SIZE_PRESETS.md;
  return typeof size === 'number' && Number.isFinite(size) ? size : SIZE_PRESETS.md;
}

export default function NemoMascot({
  expression = 'neutral',
  state,
  size = 'md',
  animate = true,
  float,
  onPress,
  style,
}) {
  const resolvedSize = resolveSize(size);
  const normalizedExpression = LEGACY_EXPRESSIONS[expression] || expression;
  const cfg = EXPRESSION_CONFIG[normalizedExpression] || EXPRESSION_CONFIG.neutral;
  const shouldFloat = float === undefined ? resolvedSize > SIZE_PRESETS.sm : float;
  const motion = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const motionState = MASCOT_STATES.includes(state)
    ? state
    : normalizedExpression === 'thinking'
      ? 'thinking'
      : normalizedExpression === 'happy' || normalizedExpression === 'celebrating'
        ? 'happy'
        : 'idle';

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    motion.stopAnimation();
    halo.stopAnimation();
    motion.setValue(0);
    halo.setValue(reduceMotion && motionState === 'listening' ? 0.45 : 0);
    if (!animate || (motionState === 'idle' && !shouldFloat) || reduceMotion) return undefined;

    const timing = (value, toValue, duration) => Animated.timing(value, {
      toValue,
      duration,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    });
    let animation;

    if (motionState === 'happy') {
      animation = Animated.sequence([
        Animated.spring(motion, { toValue: 1, speed: 20, bounciness: 12, useNativeDriver: true }),
        Animated.spring(motion, { toValue: 0, speed: 14, bounciness: 8, useNativeDriver: true }),
      ]);
    } else if (motionState === 'listening') {
      animation = Animated.parallel([
        Animated.loop(Animated.sequence([timing(motion, 1, 900), timing(motion, 0, 900)])),
        Animated.loop(Animated.sequence([timing(halo, 1, 1000), timing(halo, 0, 1000)])),
      ]);
    } else if (motionState === 'thinking') {
      animation = Animated.loop(
        Animated.sequence([
          timing(motion, 1, 700),
          timing(motion, 0, 700),
          timing(motion, -1, 700),
          timing(motion, 0, 700),
        ])
      );
    } else if (motionState === 'speaking') {
      animation = Animated.loop(
        Animated.sequence([
          timing(motion, 1, 220),
          timing(motion, 0, 260),
          timing(motion, 0.6, 200),
          timing(motion, 0, 320),
        ])
      );
    } else {
      animation = Animated.loop(Animated.sequence([timing(motion, 1, 1400), timing(motion, 0, 1400)]));
    }

    animation.start();
    return () => animation.stop();
  }, [animate, halo, motion, motionState, reduceMotion, shouldFloat]);

  const translateY = motion.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [3, 0, motionState === 'happy' ? -9 : motionState === 'speaking' ? -4 : -5],
  });
  const scale = motion.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [
      1.01,
      motionState === 'listening' ? 1.035 : 1,
      motionState === 'happy' ? 1.16 : motionState === 'speaking' ? 1.045 : 1.015,
    ],
  });
  const rotation = motion.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: motionState === 'thinking'
      ? ['-4deg', '0deg', '4deg']
      : motionState === 'speaking'
        ? ['-1deg', '0deg', '1deg']
        : ['0deg', '0deg', '0deg'],
  });
  const haloOpacity = halo.interpolate({
    inputRange: [0, 1],
    outputRange: [0.2, 0.04],
  });
  const haloScale = halo.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1.28],
  });
  const groundScale = motion.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1.05, 1, 0.82],
  });

  const mascot = (
    <Animated.View
      style={[
        styles.frame,
        {
          width: resolvedSize,
          height: resolvedSize + 12,
        },
        style,
      ]}
      accessible={!onPress}
      accessibilityRole={onPress ? undefined : 'image'}
      accessibilityLabel={cfg.label}
    >
      {motionState === 'listening' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              width: resolvedSize * 0.9,
              height: resolvedSize * 0.9,
              borderRadius: resolvedSize,
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ground,
          {
            width: resolvedSize * 0.55,
            opacity: motionState === 'idle' ? 0.12 : 0.09,
            transform: [{ scaleX: groundScale }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.character,
          {
            width: resolvedSize,
            height: resolvedSize,
            transform: [
              { translateY: Animated.add(translateY, cfg.droop) },
              { rotate: motionState === 'thinking' || motionState === 'speaking' ? rotation : cfg.rotation },
              { scale },
            ],
          },
        ]}
      >
        <Image
          source={ASSET_MAP[cfg.asset]}
          style={{ width: resolvedSize, height: resolvedSize }}
          resizeMode="contain"
        />
      </Animated.View>
    </Animated.View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={cfg.label}
        style={styles.pressable}
      >
        {mascot}
      </Pressable>
    );
  }

  return mascot;
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    overflow: 'visible',
  },
  halo: {
    position: 'absolute',
    backgroundColor: 'rgba(25, 188, 171, 0.34)',
  },
  ground: {
    position: 'absolute',
    bottom: 1,
    height: 7,
    borderRadius: 999,
    backgroundColor: '#153c3a',
  },
  character: {
    position: 'absolute',
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  pressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
