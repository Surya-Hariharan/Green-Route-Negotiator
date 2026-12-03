/** The mic orb, the "from" chip, and the progress sheet. */
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Check, Crosshair, MapPin, Mic, MicOff, Navigation, TriangleAlert, X } from 'lucide-react-native';
import type { Place } from '../api/types';
import { colors, radii } from '../theme';
import { Button, ErrorBanner, text } from '../components/Primitives';
import { STAGES, type Stage, type VoiceFlow } from './useVoiceTripFlow';

const ORB = 84;

export function VoiceOrb({ flow, onPressIn, onPressOut }: { flow: VoiceFlow; onPressIn: () => void; onPressOut: () => void }) {
  const { isRecording, metering, permissionDenied } = flow.recorder;
  const pulse = useRef(new Animated.Value(0)).current;
  const level = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isRecording) return pulse.setValue(0);
    const to = (toValue: number) =>
      Animated.timing(pulse, { toValue, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([to(1), to(0)]));
    loop.start();
    return () => loop.stop();
  }, [isRecording, pulse]);

  useEffect(() => {
    Animated.timing(level, { toValue: metering, duration: 120, useNativeDriver: true }).start();
  }, [level, metering]);

  const source = isRecording ? level : pulse;
  const range = (a: number, b: number) => source.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const Icon = permissionDenied ? MicOff : Mic;
  return (
    <View style={styles.orbWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.halo,
          { transform: [{ scale: isRecording ? range(1.05, 1.7) : range(1, 1.18) }] },
          { opacity: isRecording ? range(0.25, 0.55) : range(0.28, 0.08) },
        ]}
      />
      <Pressable
        onPressIn={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onPressIn();
        }}
        onPressOut={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPressOut();
        }}
        accessibilityRole="button"
        accessibilityLabel="Hold to speak your destination"
        style={({ pressed }) => [styles.orb, isRecording && styles.orbLive, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        <Icon size={30} color={isRecording ? colors.bgDark : colors.white} />
      </Pressable>
      <Text style={text.muted}>
        {permissionDenied ? 'Microphone access is off' : isRecording ? 'Listening — release when done' : 'Hold to speak'}
      </Text>
    </View>
  );
}

export function OriginChip({ origin, loading, denied, onPress }: { origin: Place | null; loading: boolean; denied: boolean; onPress: () => void }) {
  const label =
    origin?.label ??
    (loading ? 'Finding your location…' : denied ? 'Location off — tap to pick a start' : 'Tap to set your starting point');
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Starting point: ${label}`} style={styles.chip}>
      {loading && !origin ? (
        <ActivityIndicator size="small" color={colors.green} />
      ) : origin ? (
        <MapPin size={13} color={colors.green} />
      ) : (
        <TriangleAlert size={13} color={colors.amber} />
      )}
      <View style={{ flex: 1 }}>
        <Text style={text.caption}>FROM</Text>
        <Text style={text.strong} numberOfLines={1}>{label}</Text>
      </View>
      <Crosshair size={14} color={colors.dim} />
    </Pressable>
  );
}

function Step({ stage, flow }: { stage: Stage; flow: VoiceFlow }) {
  const status = flow.statusOf(stage);
  return (
    <View style={styles.row}>
      <View style={[styles.dot, status === 'done' && styles.dotDone, status === 'failed' && styles.dotFailed]}>
        {status === 'done' && <Check size={11} color={colors.bgDark} />}
        {status === 'active' && <ActivityIndicator size="small" color={colors.green} />}
        {status === 'failed' && <X size={11} color={colors.white} />}
      </View>
      <Text style={status === 'pending' ? text.muted : text.strong}>{STAGES[stage]}</Text>
    </View>
  );
}

export function VoiceSheet({ visible, flow, onClose }: { visible: boolean; flow: VoiceFlow; onClose: () => void }) {
  const { interpretation, transcript, clarification, error } = flow;
  const places = interpretation?.origin && interpretation.destination && [
    { caption: 'FROM', Icon: MapPin, label: interpretation.origin.label },
    { caption: 'TO', Icon: Navigation, label: interpretation.destination.label },
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={styles.sheet}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={text.title}>Planning your trip</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <X size={18} color={colors.muted} />
            </Pressable>
          </View>
          {transcript && <Text style={[text.body, styles.quote]}>"{transcript}"</Text>}
          {(Object.keys(STAGES) as Stage[]).map((stage) => <Step key={stage} stage={stage} flow={flow} />)}
          {places &&
            places.map(({ caption, Icon, label }) => (
              <View key={caption} style={styles.row}>
                <Icon size={13} color={colors.green} />
                <View style={{ flex: 1 }}>
                  <Text style={text.caption}>{caption}</Text>
                  <Text style={text.strong} numberOfLines={2}>{label}</Text>
                </View>
              </View>
            ))}
          {clarification && <Text style={styles.clarify}>{clarification}</Text>}
          <ErrorBanner message={error} />
          {(error || clarification) && <Button title="Try again" variant="primary" onPress={onClose} />}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  orbWrap: { alignItems: 'center', gap: 10 },
  halo: { position: 'absolute', top: 0, width: ORB, height: ORB, borderRadius: radii.full, backgroundColor: colors.green },
  orb: {
    width: ORB, height: ORB, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.greenDark, borderWidth: 2, borderColor: colors.green,
  },
  orbLive: { backgroundColor: colors.green, borderColor: colors.white },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch', backgroundColor: colors.bgInput,
    borderWidth: 1, borderColor: colors.border, borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: 9,
  },
  backdrop: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, backgroundColor: 'rgba(8, 16, 11, 0.6)' },
  sheet: { backgroundColor: '#132018', borderRadius: radii.xxl, borderWidth: 1, borderColor: colors.border, padding: 18, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quote: { fontStyle: 'italic', backgroundColor: colors.greenSoft, borderRadius: radii.md, padding: 10 },
  dot: {
    width: 20, height: 20, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border,
  },
  dotDone: { backgroundColor: colors.green, borderColor: colors.green },
  dotFailed: { backgroundColor: colors.red, borderColor: colors.red },
  clarify: { color: colors.amber, backgroundColor: colors.amberSoft, borderRadius: radii.md, padding: 10, fontSize: 12.5 },
});
