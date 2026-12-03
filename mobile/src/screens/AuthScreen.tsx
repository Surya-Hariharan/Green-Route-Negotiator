/** Log in and sign up share one form. */
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, Eye, EyeOff, Leaf } from 'lucide-react-native';
import { useSession } from '../providers/SessionProvider';
import { isIdentifier, MIN_PASSWORD, passwordError, passwordStrength } from '../lib/travel';
import { light } from '../theme';
import { LightButton, LightCard, LightScreen, lightStyles as s } from '../components/LightPrimitives';

const STRENGTH = ['Too short', 'Okay', 'Good', 'Strong'];

function Field({ label, error, secure, ...input }: TextInputProps & { label: string; error?: string | null; secure?: boolean }) {
  const [touched, setTouched] = useState(false);
  const [reveal, setReveal] = useState(false);
  const Icon = reveal ? EyeOff : Eye;
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.label}>{label.toUpperCase()}</Text>
      <View style={s.row}>
        <TextInput
          {...input}
          style={[s.input, { flex: 1 }]}
          placeholderTextColor={light.inkFaint}
          secureTextEntry={secure && !reveal}
          autoCapitalize={input.autoCapitalize ?? 'none'}
          autoCorrect={false}
          onBlur={() => setTouched(true)}
          accessibilityLabel={label}
        />
        {secure && (
          <Pressable onPress={() => setReveal(!reveal)} hitSlop={10} accessibilityLabel={reveal ? 'Hide password' : 'Show password'}>
            <Icon size={18} color={light.inkSoft} />
          </Pressable>
        )}
      </View>
      {touched && error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

function AuthScreen({ signingUp }: { signingUp: boolean }) {
  const navigation = useNavigation<any>();
  const { login, register, busy, error, clearError } = useSession();
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  useEffect(clearError, [clearError, name, identifier, password]);

  const problems = {
    name: signingUp && !name.trim() ? 'Enter your name.' : null,
    identifier: isIdentifier(identifier) ? null : 'Enter a valid email address or phone number.',
    password: signingUp ? passwordError(password) : password ? null : 'Enter your password.',
  };
  const valid = !Object.values(problems).some(Boolean);

  async function submit() {
    if (!valid) return;
    const ok = signingUp ? await register(name.trim(), identifier.trim(), password) : await login(identifier.trim(), password);
    if (ok) navigation.goBack();
  }

  return (
    <LightScreen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={[s.row, { padding: 16 }]} onPress={() => navigation.goBack()} accessibilityRole="button">
          <ArrowLeft size={16} color={light.inkSoft} />
          <Text style={s.body}>Back</Text>
        </Pressable>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <LightCard>
            <Leaf size={22} color={light.mossDeep} />
            <Text style={s.heading}>{signingUp ? 'Create your account' : 'Welcome back'}</Text>
            <Text style={s.body}>
              {signingUp
                ? 'Your priorities start getting remembered from your very first trip.'
                : 'Log in to pick up the priorities GreenRoute has learned for you.'}
            </Text>
            {error ? <Text style={s.error}>{error}</Text> : null}
            {signingUp && (
              <Field label="Full name" value={name} onChangeText={setName} error={problems.name} placeholder="Your name" autoCapitalize="words" />
            )}
            <Field
              label="Email or phone"
              value={identifier}
              onChangeText={setIdentifier}
              error={problems.identifier}
              placeholder="you@example.com"
              autoComplete="username"
              keyboardType="email-address"
            />
            <Field
              label="Password"
              secure
              value={password}
              onChangeText={setPassword}
              error={problems.password}
              placeholder={signingUp ? `At least ${MIN_PASSWORD} characters` : 'Your password'}
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              onSubmitEditing={() => void submit()}
            />
            {signingUp && password ? <Text style={s.body}>Strength: {STRENGTH[passwordStrength(password)]}</Text> : null}
            <LightButton title={signingUp ? 'Create account' : 'Log in'} onPress={() => void submit()} disabled={!valid} busy={busy} />
            <LightButton
              ghost
              title={signingUp ? 'Already have an account? Log in' : 'New to GreenRoute? Create an account'}
              onPress={() => navigation.replace(signingUp ? 'Login' : 'SignUp')}
            />
          </LightCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </LightScreen>
  );
}

export const LoginScreen = () => <AuthScreen signingUp={false} />;
export const SignUpScreen = () => <AuthScreen signingUp />;
