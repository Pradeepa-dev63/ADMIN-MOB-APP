import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

// Shows for a moment, then calls onDone (-> Admin Sign In)
export default function AdminLandingScreen({ onDone, durationMs = 3000 }) {
  const logoScale = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textSlide = useRef(new Animated.Value(20)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    Animated.spring(logoScale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }).start();

    Animated.sequence([
      Animated.delay(400),
      Animated.parallel([
        Animated.timing(textOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(textSlide, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
    ]).start();

    Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false, // animates width
    }).start();

    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    loop.start();

    const timer = setTimeout(() => onDoneRef.current?.(), durationMs);
    return () => {
      clearTimeout(timer);
      loop.stop();
      logoScale.stopAnimation();
      textOpacity.stopAnimation();
      textSlide.stopAnimation();
      progress.stopAnimation();
      pulse.stopAnimation();
    };
  }, [durationMs, logoScale, textOpacity, textSlide, progress, pulse]);

  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] });
  const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });
  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <LinearGradient colors={['#0B2E1B', '#14602B', '#1F8F3A']} style={styles.screen}>
      <StatusBar style="light" />

      <View style={styles.center}>
        <View style={styles.logoWrap}>
          <Animated.View style={[styles.pulse, { opacity: pulseOpacity, transform: [{ scale: pulseScale }] }]} />
          <Animated.View style={[styles.logo, { transform: [{ scale: logoScale }] }]}>
            <Ionicons name="shield-checkmark" size={54} color="#1F8F3A" />
          </Animated.View>
        </View>

        <Animated.View style={{ opacity: textOpacity, transform: [{ translateY: textSlide }], alignItems: 'center' }}>
          <Text style={styles.title}>NearShop</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>ADMIN PORTAL</Text>
          </View>
          <Text style={styles.tagline}>Manage shops, products and sellers</Text>
        </Animated.View>
      </View>

      <View style={styles.barTrack}>
        <Animated.View style={[styles.barFill, { width: barWidth }]} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center' },
  logoWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  pulse: { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: '#FFFFFF' },
  logo: {
    width: 100,
    height: 100,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  title: { fontSize: 36, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.5 },
  badge: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  tagline: { marginTop: 16, color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  barTrack: {
    position: 'absolute',
    bottom: 70,
    width: 180,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: '#FFFFFF' },
});
