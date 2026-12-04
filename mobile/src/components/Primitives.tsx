/** Shared building blocks for the dark screens. */
import type { ReactNode } from 'react';
import {
  ActivityIndicator, ImageBackground, ScrollView, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, type LucideIcon } from 'lucide-react-native';
import type { Preference } from '../api/types';
import { colors, radii } from '../theme';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <ImageBackground source={require('../../assets/home.jpg')} style={{ flex: 1 }} resizeMode="cover">
      <ScrollView style={styles.overlay} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </ImageBackground>
  );
}

const CARDS = {
  dark: { tint: 'dark', overlay: ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.3)'], border: colors.border },
  light: { tint: 'light', overlay: ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.04)'], border: colors.borderLight },
  accent: { tint: 'light', overlay: ['rgba(142,224,116,0.2)', 'rgba(77,124,62,0.12)'], border: colors.greenBorder },
} as const;

export function Card({ children, variant = 'dark', style }: { children: ReactNode; variant?: keyof typeof CARDS; style?: StyleProp<ViewStyle> }) {
  const { tint, overlay, border } = CARDS[variant];
  return (
    <View style={[styles.card, { borderColor: border }]}>
      <BlurView intensity={35} tint={tint} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={overlay} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[styles.cardBody, style]}>{children}</View>
    </View>
  );
}

/** A titled card. */
export function Section({ title, aside, variant, children }: { title: string; aside?: string; variant?: keyof typeof CARDS; children: ReactNode }) {
  return (
    <Card variant={variant}>
      <View style={styles.between}>
        <Text style={text.heading}>{title}</Text>
        {aside ? <Text style={text.accent}>{aside}</Text> : null}
      </View>
      {children}
    </Card>
  );
}

const BUTTONS = {
  primary: { bg: colors.green, fg: colors.ink },
  forest: { bg: colors.greenDark, fg: colors.white },
  glass: { bg: 'rgba(255,255,255,0.12)', fg: colors.white },
};

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: keyof typeof BUTTONS;
  loading?: boolean;
  disabled?: boolean;
  Icon?: LucideIcon;
}

export function Button({ title, onPress, variant = 'forest', loading, disabled, Icon }: ButtonProps) {
  const { bg, fg } = BUTTONS[variant];
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={[styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }]}
    >
      {loading && <ActivityIndicator size="small" color={fg} />}
      <Text style={{ color: fg, fontSize: 14, fontWeight: '700' }}>{title}</Text>
      {!loading && Icon && <Icon size={15} color={fg} />}
    </TouchableOpacity>
  );
}

export function ErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.error} accessibilityRole="alert">
      <AlertTriangle size={14} color={colors.red} />
      <Text style={{ flex: 1, fontSize: 12, color: colors.red }}>{message}</Text>
    </View>
  );
}

export function Chip({ label, active, disabled, onPress, Icon }: { label: string; active?: boolean; disabled?: boolean; onPress: () => void; Icon?: LucideIcon }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      style={[styles.chip, active && styles.chipActive, disabled && { opacity: 0.5 }]}
    >
      {Icon && <Icon size={14} color={active ? colors.green : colors.muted} />}
      <Text style={active ? text.chipActive : text.muted}>{label}</Text>
    </TouchableOpacity>
  );
}

export function WeightBars({ preference }: { preference: Preference }) {
  const rows = [
    ['Speed', preference.w_time, colors.sky],
    ['Cost', preference.w_cost, colors.amber],
    ['Carbon', preference.w_carbon, colors.green],
  ] as const;
  return (
    <View style={{ gap: 6 }}>
      <Text style={text.caption}>LEARNED WEIGHTS · FROM {preference.trip_count} {preference.trip_count === 1 ? 'TRIP' : 'TRIPS'}</Text>
      {rows.map(([label, value, color]) => (
        <View key={label} style={styles.row}>
          <Text style={[text.muted, { width: 52 }]}>{label}</Text>
          <Meter percent={Math.round(value * 100)} color={color} />
          <Text style={[text.muted, { width: 36, textAlign: 'right' }]}>{Math.round(value * 100)}%</Text>
        </View>
      ))}
    </View>
  );
}

export function Meter({ percent, color }: { percent: number; color: string }) {
  return (
    <View style={styles.track}>
      <View style={{ width: `${percent}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

export const text = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '800', color: colors.white },
  heading: { fontSize: 10, fontWeight: '800', color: colors.dim, letterSpacing: 0.8 },
  strong: { fontSize: 12.5, fontWeight: '700', color: colors.white },
  body: { fontSize: 12, lineHeight: 17, color: colors.subtle },
  muted: { fontSize: 11, lineHeight: 15, color: colors.muted },
  caption: { fontSize: 9, fontWeight: '800', color: colors.dim, letterSpacing: 0.6 },
  accent: { fontSize: 10, fontWeight: '700', color: colors.green },
  chipActive: { fontSize: 11, fontWeight: '700', color: colors.white },
});

export const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(10, 20, 14, 0.74)' },
  scroll: { padding: 16, paddingBottom: 40, gap: 14 },
  card: { borderRadius: radii.xl, borderWidth: 1, overflow: 'hidden', elevation: 6 },
  cardBody: { padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  box: { backgroundColor: colors.bgInput, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, padding: 10, gap: 4 },
  input: {
    backgroundColor: colors.bgInput, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md,
    paddingHorizontal: 12, paddingVertical: 10, color: colors.white, fontSize: 13,
  },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: 44, borderRadius: radii.md, paddingHorizontal: 16, paddingVertical: 12,
  },
  error: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.redSoft,
    borderColor: colors.red, borderWidth: 1, borderRadius: radii.sm, padding: 8,
  },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7,
    borderRadius: radii.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgInput,
  },
  chipActive: { backgroundColor: 'rgba(77, 124, 62, 0.7)', borderColor: colors.green },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
});
