import { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';

const GREEN = '#1F8F3A';
const CONFETTI_COLORS = ['#1F8F3A', '#F6B93B', '#E55039', '#4A90E2', '#9B59B6', '#2ECC71'];
const PIECES = 28;

// variant: 'signup' (account created) or 'signin' (welcome back)
export default function SuccessScreen({
  variant = 'signup',
  onContinue,
  autoContinueMs = 4000, // opens the next screen by itself; set 0 to turn off
}) {
  const { width, height } = useWindowDimensions();
  const isSignup = variant === 'signup';

  const circleScale = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textSlide = useRef(new Animated.Value(24)).current;
  const buttonOpacity = useRef(new Animated.Value(0)).current;
  const onContinueRef = useRef(onContinue);

  useEffect(() => {
    onContinueRef.current = onContinue;
  }, [onContinue]);

  // Confetti pieces (created once)
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        key: i,
        x: Math.random() * width,
        size: 6 + Math.random() * 8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        delay: Math.random() * 900,
        duration: 2400 + Math.random() * 1600,
        spin: 360 + Math.random() * 720,
        sway: (Math.random() - 0.5) * 60,
        round: i % 3 === 0,
        fall: new Animated.Value(0),
      })),
    [width]
  );

  useEffect(() => {
    Animated.spring(circleScale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }).start();

    Animated.sequence([
      Animated.delay(300),
      Animated.spring(checkScale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
    ]).start();

    const ringLoop = Animated.loop(
      Animated.timing(ring, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    ringLoop.start();

    Animated.sequence([
      Animated.delay(600),
      Animated.parallel([
        Animated.timing(textOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(textSlide, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
    ]).start();

    Animated.sequence([
      Animated.delay(1100),
      Animated.timing(buttonOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();

    pieces.forEach(p => {
      Animated.timing(p.fall, {
        toValue: 1,
        duration: p.duration,
        delay: p.delay,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    });

    return () => {
      ringLoop.stop();
      circleScale.stopAnimation();
      checkScale.stopAnimation();
      ring.stopAnimation();
      textOpacity.stopAnimation();
      textSlide.stopAnimation();
      buttonOpacity.stopAnimation();
      pieces.forEach(piece => piece.fall.stopAnimation());
    };
  }, [circleScale, checkScale, ring, textOpacity, textSlide, buttonOpacity, pieces]);

  // Go to the next screen automatically
  useEffect(() => {
    if (!autoContinueMs || !onContinue) return undefined;
    const timer = setTimeout(() => onContinueRef.current?.(), autoContinueMs);
    return () => clearTimeout(timer);
  }, [autoContinueMs, onContinue]);

  const ringScale = ring.interpolate({ inputRange: [0, 1], outputRange: [1, 2] });
  const ringOpacity = ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* Confetti */}
      {pieces.map(p => (
        <Animated.View
          key={p.key}
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: p.x,
            width: p.size,
            height: p.round ? p.size : p.size * 1.6,
            borderRadius: p.round ? p.size / 2 : 2,
            backgroundColor: p.color,
            opacity: p.fall.interpolate({ inputRange: [0, 0.05, 0.85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: p.fall.interpolate({ inputRange: [0, 1], outputRange: [-30, height + 30] }) },
              { translateX: p.fall.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.sway, -p.sway] }) },
              { rotate: p.fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
            ],
          }}
        />
      ))}

      <View style={styles.center}>
        {/* Check mark with ripple */}
        <View style={styles.badgeWrap}>
          <Animated.View
            style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]}
          />
          <Animated.View style={[styles.circle, { transform: [{ scale: circleScale }] }]}>
            <Animated.View style={{ transform: [{ scale: checkScale }] }}>
              <Ionicons name="checkmark" size={72} color="#FFFFFF" />
            </Animated.View>
          </Animated.View>
        </View>

        <Animated.View
          style={{ opacity: textOpacity, transform: [{ translateY: textSlide }], alignItems: 'center' }}
        >
          <Text style={styles.title}>{isSignup ? 'Congratulations!' : 'Welcome back!'}</Text>
          <Text style={styles.message}>
            {isSignup
              ? 'Your account has been created successfully.'
              : 'You have signed in successfully.'}
          </Text>
        </Animated.View>
      </View>

      <Animated.View style={[styles.footer, { opacity: buttonOpacity }]}>
        <Pressable style={styles.button} onPress={onContinue}>
          <Text style={styles.buttonText}>Continue</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  badgeWrap: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center', marginBottom: 36 },
  ring: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: GREEN,
  },
  circle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 32, fontWeight: '800', color: '#1F3D2B', textAlign: 'center' },
  message: { marginTop: 10, fontSize: 17, lineHeight: 25, color: '#555555', textAlign: 'center' },
  footer: { paddingHorizontal: 24, paddingBottom: 40 },
  button: { paddingVertical: 16, borderRadius: 14, backgroundColor: GREEN, alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
});
