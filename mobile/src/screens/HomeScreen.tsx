import { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  ArrowRight, Car, ChevronDown, ChevronUp, Clock, Crosshair, Fuel, IndianRupee, Keyboard, Leaf, MapPin,
  MessageSquareText, Minus, Plus, Scale, Zap,
} from 'lucide-react-native';
import { api, getBaseUrl, messageOf, setManualBaseUrl } from '../api/client';
import type { BaselineRequest, Place, Priority, Weights } from '../api/types';
import { useCurrentLocation } from '../lib/location';
import { useSession } from '../providers/SessionProvider';
import { useMeta } from '../lib/meta';
import { between } from '../lib/travel';
import { colors } from '../theme';
import { Button, Card, Chip, ErrorBanner, Meter, Screen, Section, styles, text } from '../components/Primitives';
import { LocationPicker, type PickerTarget } from '../components/LocationPicker';
import { useVoiceTripFlow } from '../voice/useVoiceTripFlow';
import { OriginChip, VoiceOrb, VoiceSheet } from '../voice/VoiceControls';
import type { TripParams } from './useTrip';

const PRIORITIES = [
  { id: 'speed', label: 'Speed', Icon: Zap },
  { id: 'cost', label: 'Cost', Icon: IndianRupee },
  { id: 'carbon', label: 'Carbon', Icon: Leaf },
  { id: 'balanced', label: 'Balanced', Icon: Car },
] as const;
const WEIGHTS = [
  { key: 'time', label: 'Speed (Time)', color: colors.sky },
  { key: 'cost', label: 'Cost (INR)', color: colors.amber },
  { key: 'carbon', label: 'Carbon (CO₂)', color: colors.green },
] as const;
const FACTS = [
  { Icon: Car, value: 'Share', label: 'Rides With\nOthers' },
  { Icon: MessageSquareText, value: '4', label: 'Specialist\nAgents' },
  { Icon: Scale, value: '2', label: 'Negotiation\nRounds' },
  { Icon: Leaf, value: 'Learns', label: 'Your\nPreference' },
];
const REASONS = [
  { Icon: Clock, title: 'Save Travel Time', body: 'Multi-modal routing and a surge re-check to beat traffic bottlenecks.' },
  { Icon: Fuel, title: 'Cut Fuel & Costs', body: 'Transparent direct operating costs across every mode.' },
  { Icon: Leaf, title: 'Lower Emissions', body: 'CO₂ estimates comparing cycling, two-wheelers, cars and transit.' },
];

/** Moves one weight by `delta`, keeping the total at 100 and every weight at least 5. */
function adjust(weights: Weights, key: keyof Weights, delta: number): Weights {
  const value = Math.max(5, Math.min(90, weights[key] + delta));
  const [a, b] = (['time', 'cost', 'carbon'] as const).filter((k) => k !== key);
  const rest = 100 - value;
  const share = Math.round((weights[a] / (weights[a] + weights[b])) * rest);
  const first = Math.max(5, Math.min(rest - 5, share));
  return { ...weights, [key]: value, [a]: first, [b]: rest - first };
}

function greeting(name?: string) {
  const hour = new Date().getHours();
  const time = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${time}, ${name.trim().split(/\s+/)[0]}` : time;
}

/** Development only: point the app at a backend by address. */
function ConnectionTool() {
  const [url, setUrl] = useState(getBaseUrl());
  const [status, setStatus] = useState('');
  async function test() {
    setManualBaseUrl(url.trim().replace(/\/+$/, ''));
    setStatus('Testing…');
    setStatus(await api.health().then(() => 'Reachable.', messageOf));
  }
  return (
    <Section title="DEVELOPER · BACKEND ADDRESS">
      <TextInput style={styles.input} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Button title="Test & use" onPress={() => void test()} />
      {status ? <Text style={text.muted}>{status}</Text> : null}
    </Section>
  );
}

export function HomeScreen() {
  const navigation = useNavigation<any>();
  const { user, ready } = useSession();
  const location = useCurrentLocation();
  const [origin, setOrigin] = useState<Place | null>(null);
  const [destination, setDestination] = useState<Place | null>(null);
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [typed, setTyped] = useState(false);
  const [priority, setPriority] = useState<Priority>('balanced');
  const [custom, setCustom] = useState<Weights | null>(null);
  const [loading, setLoading] = useState<'route' | 'demo' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const voice = useVoiceTripFlow(origin);
  const demo = useMeta()?.demo_trip;

  useEffect(() => {
    if (location.point) setOrigin((chosen) => chosen ?? location.point); // never overrides a manual choice
  }, [location.point]);

  const open = (params: TripParams) => navigation.navigate('TripWorkspace', params);

  async function plan(kind: 'route' | 'demo', from: Place, to: Place, options: Partial<BaselineRequest>) {
    if (!ready) return;
    setLoading(kind);
    setError(null);
    try {
      const baseline = await api.baseline({ ...between(from, to), ...options });
      open({ baseline, origin: from, destination: to, options });
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setLoading(null);
    }
  }

  async function releaseMic() {
    const result = await voice.finish();
    if (!result) return;
    setSheet(false);
    setOrigin(result.origin);
    setDestination(result.destination);
    open(result);
  }

  async function locate() {
    const { point, problem } = await location.refresh();
    if (point) setOrigin(point);
    setError(problem ?? null);
  }

  return (
    <Screen>
      <View>
        <Text style={text.muted}>{greeting(user?.name)}</Text>
        <Text style={[text.title, { fontSize: 22 }]}>
          Where do you <Text style={{ color: colors.green }}>want to go?</Text>
        </Text>
      </View>

      <Card variant="accent" style={{ alignItems: 'center', gap: 16, paddingVertical: 22 }}>
        <OriginChip origin={origin} loading={location.loading} denied={location.denied} onPress={() => setPicker('origin')} />
        <VoiceOrb
          flow={voice}
          onPressIn={() => {
            setSheet(true);
            void voice.beginListening();
          }}
          onPressOut={() => void releaseMic()}
        />
        <Text style={[text.body, { textAlign: 'center' }]}>
          {voice.recorder.permissionDenied
            ? 'Microphone access is off. Enable it in Settings, or type your route below.'
            : "Try “Take me to the railway station” — I'll compare your options and tell you the best way."}
        </Text>
      </Card>

      <TouchableOpacity style={[styles.row, { justifyContent: 'center' }]} onPress={() => setTyped(!typed)}>
        <Keyboard size={13} color={colors.muted} />
        <Text style={text.muted}>{typed ? 'Hide typed planner' : 'Or type it instead'}</Text>
        {typed ? <ChevronUp size={14} color={colors.muted} /> : <ChevronDown size={14} color={colors.muted} />}
      </TouchableOpacity>

      {typed && (
        <Card variant="light">
          <Text style={text.title}>Plan Your Route</Text>
          {(['origin', 'destination'] as const).map((target) => {
            const place = target === 'origin' ? origin : destination;
            return (
              <TouchableOpacity key={target} style={[styles.box, styles.row]} onPress={() => setPicker(target)}>
                <MapPin size={16} color={target === 'origin' ? colors.muted : colors.green} />
                <Text style={[text.strong, { flex: 1 }]} numberOfLines={1}>
                  {place?.label ?? (target === 'origin' ? 'Starting point' : 'Destination')}
                </Text>
                {target === 'origin' && (
                  <TouchableOpacity onPress={() => void locate()} hitSlop={10} accessibilityLabel="Use my location">
                    <Crosshair size={16} color={colors.green} />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          })}
          <View style={styles.between}>
            <Text style={text.heading}>WHAT MATTERS MOST TO YOU?</Text>
            <TouchableOpacity onPress={() => setCustom(custom ? null : { time: 45, cost: 30, carbon: 25 })}>
              <Text style={text.accent}>{custom ? 'Presets' : 'Custom'}</Text>
            </TouchableOpacity>
          </View>
          {custom ? (
            WEIGHTS.map(({ key, label, color }) => (
              <View key={key} style={{ gap: 4 }}>
                <View style={styles.between}>
                  <Text style={text.muted}>{label}</Text>
                  <Text style={text.strong}>{custom[key]}%</Text>
                </View>
                <View style={styles.row}>
                  <TouchableOpacity onPress={() => setCustom(adjust(custom, key, -5))} style={styles.chip} accessibilityLabel={`Less ${label}`}>
                    <Minus size={12} color={colors.white} />
                  </TouchableOpacity>
                  <Meter percent={custom[key]} color={color} />
                  <TouchableOpacity onPress={() => setCustom(adjust(custom, key, 5))} style={styles.chip} accessibilityLabel={`More ${label}`}>
                    <Plus size={12} color={colors.white} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.wrap}>
              {PRIORITIES.map(({ id, label, Icon }) => (
                <Chip key={id} label={label} Icon={Icon} active={priority === id} onPress={() => setPriority(id)} />
              ))}
            </View>
          )}
          <Button
            title={loading === 'route' ? 'Finding Optimal Route…' : 'Find Best Route'}
            Icon={ArrowRight}
            loading={loading === 'route'}
            disabled={!origin || !destination || !ready}
            onPress={() => void plan('route', origin!, destination!, custom ? { custom_weights: custom } : { stated_priority: priority })}
          />
        </Card>
      )}

      <ErrorBanner message={error} />

      <Card style={styles.between}>
        {FACTS.map(({ Icon, value, label }) => (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            <Icon size={14} color={colors.green} />
            <Text style={text.title}>{value}</Text>
            <Text style={[text.muted, { textAlign: 'center' }]}>{label}</Text>
          </View>
        ))}
      </Card>

      <Section title="WHY GREENROUTE?">
        {REASONS.map(({ Icon, title, body }) => (
          <View key={title} style={styles.row}>
            <Icon size={16} color={colors.green} />
            <View style={{ flex: 1 }}>
              <Text style={text.strong}>{title}</Text>
              <Text style={text.muted}>{body}</Text>
            </View>
          </View>
        ))}
      </Section>

      {demo && (
        <Section title="TRY THE DEMO ROUTE" variant="accent">
          <Text style={text.strong}>{demo.origin.label} → {demo.destination.label}</Text>
          <Text style={text.muted}>Demo mode: invented drivers. Transit estimates need live routing.</Text>
          <Button
            title={loading === 'demo' ? 'Loading…' : 'View Route'}
            variant="glass"
            Icon={ArrowRight}
            loading={loading === 'demo'}
            disabled={!ready}
            onPress={() => void plan('demo', demo.origin, demo.destination, { current_mode: 'car' })}
          />
        </Section>
      )}

      {__DEV__ && <ConnectionTool />}

      <LocationPicker
        target={picker}
        onClose={() => setPicker(null)}
        onSelect={(place) => {
          (picker === 'origin' ? setOrigin : setDestination)(place);
          setPicker(null);
        }}
      />
      <VoiceSheet
        visible={sheet}
        flow={voice}
        onClose={() => {
          setSheet(false);
          voice.cancel();
        }}
      />
    </Screen>
  );
}
