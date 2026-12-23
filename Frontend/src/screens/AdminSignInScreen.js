import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { signInAdmin } from '../services/adminSession';

const GREEN = '#1F8F3A';

export default function AdminSignInScreen({ notice = '', onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const session = await signInAdmin(email.trim(), password);
      await onSignedIn(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />
      <View style={styles.card}>
        <View style={styles.mark}><Text style={styles.markText}>N</Text></View>
        <Text style={styles.title}>Admin sign in</Text>
        <Text style={styles.subtitle}>Sign in to manage your store.</Text>

        {!!notice && <Text style={styles.notice}>{notice}</Text>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

        <Text style={styles.label}>Email</Text>
        <TextInput
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="admin@example.com"
          placeholderTextColor="#89958C"
          value={email}
          onChangeText={setEmail}
          style={styles.input}
          editable={!busy}
          returnKeyType="next"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          secureTextEntry
          autoComplete="password"
          placeholder="Enter your password"
          placeholderTextColor="#89958C"
          value={password}
          onChangeText={setPassword}
          style={styles.input}
          editable={!busy}
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={handleSubmit}
          style={({ pressed }) => [styles.button, pressed && !busy && styles.pressed, busy && styles.disabled]}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Sign in</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', backgroundColor: '#F4F8F2', padding: 24 },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    padding: 24,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    shadowColor: '#173B20',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  mark: { width: 54, height: 54, borderRadius: 17, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  markText: { color: '#FFFFFF', fontSize: 28, fontWeight: '900' },
  title: { marginTop: 22, fontSize: 28, fontWeight: '800', color: '#1F3D2B' },
  subtitle: { marginTop: 6, marginBottom: 22, fontSize: 15, color: '#6D7B71' },
  notice: { marginBottom: 12, color: '#8A5B00', lineHeight: 20 },
  error: { marginBottom: 12, color: '#B42318', lineHeight: 20 },
  label: { marginTop: 12, marginBottom: 7, fontSize: 13, fontWeight: '700', color: '#34443A' },
  input: { height: 48, paddingHorizontal: 14, borderWidth: 1, borderColor: '#DCE6DF', borderRadius: 12, color: '#1A1A1A' },
  button: { height: 50, marginTop: 24, borderRadius: 13, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88 },
  disabled: { opacity: 0.65 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
