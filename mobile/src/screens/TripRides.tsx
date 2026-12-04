/** Offered rides that fit this trip, and asking for a seat on one. */
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { api, messageOf } from '../api/client';
import type { Cooperation, RideMatch } from '../api/types';
import { Button, ErrorBanner, Section, styles, text } from '../components/Primitives';
import { fmt, fmtWhen, MODES } from '../lib/travel';

export function TripRides({ tripId }: { tripId: string }) {
  const navigation = useNavigation<any>();
  const [found, setFound] = useState<Cooperation>();
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setFound(await api.cooperation(tripId));
      setError(null);
    } catch (failure) {
      setError(messageOf(failure));
    }
  }, [tripId]);

  useEffect(() => {
    setFound(undefined);
    void load();
  }, [load]);

  async function ask(match: RideMatch) {
    setAsking(match.offer_id);
    try {
      await api.requestRide({ offer_id: match.offer_id, trip_id: tripId });
      await load();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setAsking(null);
    }
  }

  return (
    <Section title="RIDE SHARING">
      <ErrorBanner message={error} />
      {!found && !error && <Text style={text.muted}>Looking for rides…</Text>}
      {found && !found.candidates.length && <Text style={text.muted}>No offered ride fits this trip yet.</Text>}
      {found?.candidates.map((match) => {
        const asked = match.request && match.request.status !== 'cancelled';
        return (
          <View key={match.offer_id} style={styles.box}>
            <Text style={text.strong}>{match.driver_name}{match.is_demo ? ' (demo)' : ''} · {MODES[match.driver_mode].label}</Text>
            <Text style={text.muted}>{match.origin_name} → {match.destination_name}</Text>
            <Text style={text.muted}>
              {fmtWhen(match.departs_at)} · starts {match.pickup_gap_m} m from you · {match.seats_left} seat(s) left
            </Text>
            <Text style={text.accent}>
              Save about {fmt.cost(match.estimated_user_cost_saving_inr)} and {fmt.carbon(match.estimated_carbon_saved_g)}
            </Text>
            {found.can_request && (
              <Button
                title={asked ? `Request ${match.request!.status}` : 'Ask for a seat'}
                disabled={Boolean(asked)}
                loading={asking === match.offer_id}
                onPress={() => void ask(match)}
              />
            )}
          </View>
        );
      })}
      {found && <Text style={text.muted}>{found.note}</Text>}
      <Button title="Offer or manage rides" variant="glass" onPress={() => navigation.navigate('Rides')} />
    </Section>
  );
}
