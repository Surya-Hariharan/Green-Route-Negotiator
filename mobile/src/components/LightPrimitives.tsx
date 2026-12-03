/** Building blocks for the light account screens. */
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { light, radii } from '../theme';

export function LightScreen({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={[light.sand, light.paper, light.mossPale]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

export function LightCard({ children }: { children: ReactNode }) {
  return (
    <View style={lightStyles.card}>
      <BlurView intensity={40} tint="light" style={StyleSheet.absoluteFill} />
      <View style={lightStyles.cardBody}>{children}</View>
    </View>
  );
}

export function LightButton({ title, onPress, ghost, disabled, busy }: { title: string; onPress: () => void; ghost?: boolean; disabled?: boolean; busy?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      style={({ pressed }) => [lightStyles.button, ghost && lightStyles.ghost, (disabled || pressed) && { opacity: 0.6 }]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={ghost ? light.moss : light.paper} />
      ) : (
        <Text style={{ fontSize: 13.5, fontWeight: '700', color: ghost ? light.mossDeep : light.paper }}>{title}</Text>
      )}
    </Pressable>
  );
}

export const lightStyles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 14 },
  card: {
    borderRadius: radii.xxl, borderWidth: 1, borderColor: light.glassBorder, overflow: 'hidden',
    backgroundColor: light.glassFill, elevation: 3,
  },
  cardBody: { padding: 18, gap: 12 },
  heading: { fontSize: 22, fontWeight: '800', color: light.ink },
  body: { fontSize: 12.5, lineHeight: 18, color: light.inkSoft },
  label: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, color: light.inkFaint },
  strong: { fontSize: 13.5, fontWeight: '700', color: light.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: radii.md, backgroundColor: light.mossDeep },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: light.hairline },
  input: {
    backgroundColor: light.paper, borderWidth: 1, borderColor: light.hairline, borderRadius: radii.md,
    paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: light.ink,
  },
  error: { fontSize: 11.5, color: light.danger },
});
