import { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { MODE_IDS, MODES } from '../lib/travel';
import { colors } from '../theme';
import { Button, Card, Chip, ErrorBanner, Screen, Section, styles, text } from '../components/Primitives';
import { LocationPicker, type PickerTarget } from '../components/LocationPicker';
import { RouteMap } from '../components/RouteMap';
import { TripRides } from './TripRides';
import { Choice, Comparison, Decision, Explain, Negotiate, Spoken, Surge } from './TripSections';
import { useTrip, type TripParams } from './useTrip';

export function TripScreen() {
  const trip = useTrip(useRoute().params as TripParams | undefined);
  const [picker, setPicker] = useState<PickerTarget>(null);

  if (!trip.trip) {
    return (
      <Screen>
        {trip.error ? (
          <>
            <ErrorBanner message={trip.error} />
            <Button title="Try again" onPress={() => trip.retry()} />
          </>
        ) : trip.hasDemo || trip.busy.plan ? (
          <Card style={{ alignItems: 'center' }}>
            <ActivityIndicator color={colors.green} />
            <Text style={text.muted}>Planning the demo route…</Text>
          </Card>
        ) : (
          <Card style={{ alignItems: 'center' }}>
            <Text style={text.strong}>No trip yet</Text>
            <Text style={text.muted}>Plan one from the Home tab.</Text>
          </Card>
        )}
      </Screen>
    );
  }

  const { baseline, origin, destination, narration } = trip.trip;
  const { surge } = trip.results;
  const planning = Boolean(trip.busy.plan);
  const modes = surge?.after.modes ?? baseline.modes;
  // The verdict in force: the surge's once applied, otherwise the baseline's.
  const verdict = surge?.verdict ?? baseline.verdict;
  const mapMode = surge && verdict.decision !== 'STAY' ? verdict.recommended_mode : trip.selected;
  const short = (label: string) => label.split(',')[0];

  return (
    <Screen>
      <Section title="ROUTE PLANNER" aside={planning ? 'Planning…' : undefined}>
        {(['origin', 'destination'] as const).map((target) => (
          <TouchableOpacity key={target} style={[styles.box, styles.row]} disabled={planning} onPress={() => setPicker(target)}>
            <Text style={[text.muted, { width: 34 }]}>{target === 'origin' ? 'From' : 'To'}</Text>
            <Text style={[text.strong, { flex: 1 }]} numberOfLines={1}>{(target === 'origin' ? origin : destination).label}</Text>
          </TouchableOpacity>
        ))}
        <View style={styles.wrap}>
          {MODE_IDS.filter((id) => id !== 'shared_car' || baseline.modes.some((m) => m.mode === id)).map((id) => (
            <Chip
              key={id}
              label={MODES[id].label}
              Icon={MODES[id].Icon}
              active={trip.selected === id}
              disabled={planning || !baseline.modes.find((m) => m.mode === id)?.available}
              onPress={() => void trip.plan(origin, destination, id)}
            />
          ))}
        </View>
      </Section>

      <ErrorBanner message={trip.error} />
      {!baseline.city.covers_trip && (
        <Card>
          <Text style={text.muted}>This trip starts outside the covered cities, so {baseline.city.name}'s fares and emission figures are used.</Text>
        </Card>
      )}
      <RouteMap routes={modes} selected={mapMode} caption={`${short(origin.label)} → ${short(destination.label)}`} />
      {narration && !surge && <Spoken narration={narration} />}
      <Comparison
        modes={modes}
        scores={surge?.after.scores ?? baseline.scores}
        recommended={verdict.recommended_mode}
        blocked={verdict.blocked}
        selected={trip.selected}
        onSelect={trip.select}
      />
      <Surge trip={trip} />
      {surge && <Decision surge={surge} />}
      {(trip.selected === 'car' || trip.selected === 'shared_car') && <TripRides tripId={baseline.trip_id} />}
      <Choice trip={trip} />
      <Explain trip={trip} />
      <Negotiate trip={trip} />

      <LocationPicker
        target={picker}
        onClose={() => setPicker(null)}
        onSelect={(place) => {
          setPicker(null);
          void trip.plan(picker === 'origin' ? place : origin, picker === 'destination' ? place : destination);
        }}
      />
    </Screen>
  );
}
