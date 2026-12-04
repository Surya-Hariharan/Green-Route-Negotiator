/** The cards of the trip screen. */
import { Text, TouchableOpacity, View } from 'react-native';
import { Fuel, Square, ThumbsUp, Volume2 } from 'lucide-react-native';
import { OBJECTIONS, type AgentArgument, type Baseline, type ModeMetrics, type Objection, type Surge as SurgeData, type TravelMode } from '../api/types';
import { AGENTS, fmt, MODE_IDS, MODES } from '../lib/travel';
import { colors } from '../theme';
import { Button, Chip, Section, styles, text, WeightBars } from '../components/Primitives';
import { speak, stopSpeaking, useSpeaking } from '../voice/audio';
import type { VoiceTrip } from '../voice/useVoiceTripFlow';
import type { TripState } from './useTrip';

const METRICS = [
  { label: 'Time', key: 'duration_min', format: fmt.minutes },
  { label: 'Cost', key: 'estimated_cost_inr', format: fmt.cost },
  { label: 'CO₂', key: 'estimated_carbon_g', format: fmt.carbon },
] as const;

/** The spoken recommendation, readable and replayable even when speech is muted. */
export function Spoken({ narration }: { narration: NonNullable<VoiceTrip['narration']> }) {
  const speaking = useSpeaking();
  return (
    <Section title="SPOKEN RECOMMENDATION" variant="accent">
      <Text style={text.body}>{narration.script}</Text>
      <Button
        title={speaking ? 'Stop' : 'Hear it again'}
        variant="glass"
        Icon={speaking ? Square : Volume2}
        onPress={() => (speaking ? stopSpeaking() : speak(narration.script, narration.url))}
      />
    </Section>
  );
}

interface ComparisonProps {
  modes: ModeMetrics[];
  scores: Baseline['scores'];
  recommended: TravelMode;
  blocked: Partial<Record<TravelMode, string>>;
  selected: TravelMode;
  onSelect: (mode: TravelMode) => void;
}

export function Comparison({ modes, scores, recommended, blocked, selected, onSelect }: ComparisonProps) {
  return (
    <Section title="ROUTE COMPARISON" aside={fmt.km(modes.find((m) => m.mode === selected)?.distance_km)}>
      {MODE_IDS.filter((id) => id !== 'shared_car' || modes.some((m) => m.mode === id)).map((id) => {
        const { label, Icon } = MODES[id];
        const metrics = modes.find((m) => m.mode === id);
        const penalty = scores[id]?.penalty;
        return (
          <TouchableOpacity
            key={id}
            disabled={!metrics?.available}
            onPress={() => onSelect(id)}
            style={[styles.box, styles.row, selected === id && styles.chipActive, !metrics?.available && { opacity: 0.5 }]}
          >
            <Icon size={18} color={colors.white} />
            <View style={{ flex: 1 }}>
              <Text style={text.strong}>
                {label}
                {recommended === id && <Text style={text.accent}>  RECOMMENDED</Text>}
                {blocked[id] && <Text style={text.muted}>  RULED OUT: {blocked[id]}</Text>}
              </Text>
              <Text style={text.muted}>
                {metrics?.available ? METRICS.map((m) => m.format(metrics[m.key])).join(' • ') : 'Unavailable for this trip'}
              </Text>
            </View>
            {penalty !== undefined && (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={text.caption}>SCORE ↓</Text>
                <Text style={text.accent}>{penalty.toFixed(2)}</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
    </Section>
  );
}

export function Surge({ trip }: { trip: TripState }) {
  const { surge } = trip.results;
  // The surge is judged against the mode the traveller is on.
  const find = (modes: ModeMetrics[]) => modes.find((m) => m.mode === surge?.verdict.current_mode);
  const before = surge && find(surge.before.modes);
  const after = surge && find(surge.after.modes);
  return (
    <Section title="TRAFFIC SCENARIO" aside={surge ? `Impact on ${MODES[surge.verdict.current_mode].label}` : undefined}>
      {surge ? (
        <>
          <View style={styles.row}>
            {METRICS.map(({ label, key }) => {
              const delta = Math.round((after?.[key] ?? 0) - (before?.[key] ?? 0));
              return (
                <View key={key} style={[styles.box, { flex: 1, alignItems: 'center' }]}>
                  <Text style={text.muted}>{label} impact</Text>
                  <Text style={text.strong}>
                    {delta >= 0 ? '+' : '−'}
                    {key === 'estimated_cost_inr' ? '₹' : ''}
                    {Math.abs(delta)}
                    {key === 'duration_min' ? ' min' : key === 'estimated_carbon_g' ? ' g' : ''}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={text.muted}>{surge.traffic_disclosure}</Text>
        </>
      ) : (
        <>
          <Text style={text.muted}>Simulate a traffic surge to see how the decision and travel metrics change.</Text>
          <Button title="Simulate Traffic Surge" Icon={Fuel} loading={trip.busy.surge} onPress={() => void trip.surge()} />
        </>
      )}
    </Section>
  );
}

export function Decision({ surge }: { surge: SurgeData }) {
  const { decision, current_mode, recommended_mode, reason } = surge.verdict;
  const current = surge.after.modes.find((m) => m.mode === current_mode);
  const other = recommended_mode === current_mode ? undefined : surge.after.modes.find((m) => m.mode === recommended_mode);
  return (
    <Section
      title={{ SWITCH: 'SWITCH ROUTE / MODE', STAY: 'STAY ON ROUTE', RECOMMEND: 'NEW RECOMMENDATION' }[decision]}
      aside="Deterministic"
      variant={decision !== 'STAY' ? 'accent' : 'dark'}
    >
      <Text style={text.body}>{reason}</Text>
      {current?.available && other && (
        <View style={styles.box}>
          {[
            ['Metric', `Current (${MODES[current.mode].label})`, `Alt (${MODES[other.mode].label})`],
            ...METRICS.map((m) => [m.label, m.format(current[m.key]), m.format(other[m.key])]),
          ].map(([label, a, b]) => (
            <View key={label} style={styles.row}>
              <Text style={[text.muted, { width: 52 }]}>{label}</Text>
              <Text style={[text.body, { flex: 1 }]}>{a}</Text>
              <Text style={[text.accent, { flex: 1 }]}>{b}</Text>
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}

export function Choice({ trip }: { trip: TripState }) {
  const { selection } = trip.results;
  return (
    <Section title="YOUR CHOICE" aside={selection && (selection.weights_changed ? 'Preference updated' : 'Recorded')}>
      <Text style={text.muted}>What will you actually do?</Text>
      <Button
        title={selection ? 'Trip recorded' : `Confirm I'm going with ${MODES[trip.selected].label}`}
        variant="glass"
        Icon={ThumbsUp}
        loading={trip.busy.selection}
        disabled={Boolean(selection)}
        onPress={() => void trip.confirm()}
      />
      {selection && <WeightBars preference={selection.preference} />}
    </Section>
  );
}

export function Explain({ trip }: { trip: TripState }) {
  const { explanation, surge } = trip.results;
  return (
    <Section title={surge ? 'WHY THIS DECISION?' : 'WHY THIS RECOMMENDATION?'} aside="Grounded in backend math">
      {trip.busy.explanation ? (
        <Text style={text.accent}>Generating fact-grounded explanation…</Text>
      ) : (
        explanation && (
          <View style={styles.box}>
            <Text style={text.body}>{explanation.summary}</Text>
            {explanation.limitations.map((limitation) => (
              <Text key={limitation} style={text.muted}>• {limitation}</Text>
            ))}
          </View>
        )
      )}
      <View style={styles.wrap}>
        {(Object.entries(OBJECTIONS) as [Objection, string][]).map(([key, label]) => (
          <Chip key={key} label={label} disabled={trip.busy.explanation} onPress={() => void trip.explain(key)} />
        ))}
      </View>
    </Section>
  );
}

function Bubble({ argument }: { argument: AgentArgument }) {
  const { label, Icon, color, bg } = AGENTS[argument.agent];
  return (
    <View style={[styles.box, { backgroundColor: bg, borderColor: color }]}>
      <View style={styles.between}>
        <View style={styles.row}>
          <Icon size={14} color={color} />
          <Text style={[text.strong, { color }]}>{label}</Text>
        </View>
        <Text style={text.muted}>{argument.stance ?? `for ${MODES[argument.mode_advocated].label}`}</Text>
      </View>
      <Text style={text.body}>{argument.message}</Text>
    </View>
  );
}

export function Negotiate({ trip }: { trip: TripState }) {
  const { surge, negotiation: latest } = trip.results;
  // A debate about an earlier scenario would name an outdated winner.
  const negotiation = latest?.verdict.scenario === (surge ? 'surge' : 'baseline') ? latest : undefined;
  if (!negotiation) {
    return (
      <Section title="AGENT NEGOTIATION">
        <Text style={text.muted}>
          Speed, Cost, Carbon and Conditions agents argue over the real route metrics across two rounds, then a Coordinator
          narrates the computed winner.
        </Text>
        <Button title="Start Negotiation" loading={trip.busy.negotiation} onPress={() => void trip.negotiate()} />
      </Section>
    );
  }
  const { winner, summary, provider } = negotiation.coordinator;
  const rounds = [
    ['ROUND 1 — OPENING ARGUMENTS', negotiation.round_1],
    ['ROUND 2 — REBUTTALS', negotiation.round_2],
  ] as const;
  return (
    <Section title="AGENT NEGOTIATION" aside={`Winner: ${MODES[winner].label}`}>
      {rounds.map(([title, round]) => (
        <View key={title} style={{ gap: 6 }}>
          <Text style={text.caption}>{title}</Text>
          {round.map((argument) => <Bubble key={argument.agent} argument={argument} />)}
        </View>
      ))}
      <View style={[styles.box, styles.chipActive]}>
        <View style={styles.between}>
          <Text style={text.caption}>COORDINATOR DECISION</Text>
          <Text style={text.accent}>{provider === 'groq' ? 'AI Narrated' : 'Fallback'}</Text>
        </View>
        <Text style={text.strong}>Winner: {MODES[winner].label}</Text>
        <Text style={text.body}>{summary}</Text>
      </View>
    </Section>
  );
}
