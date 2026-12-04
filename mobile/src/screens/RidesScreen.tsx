/** Offer a ride, answer the people asking, and follow your own requests. */
import { useCallback, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { api, messageOf } from '../api/client';
import type { Contact, OfferView, OutgoingRequest, Place } from '../api/types';
import { LocationPicker, type PickerTarget } from '../components/LocationPicker';
import { Button, Chip, ErrorBanner, Screen, Section, styles, text } from '../components/Primitives';
import { fmtWhen, MODES, nextTimeOfDay } from '../lib/travel';
import { useSession } from '../providers/SessionProvider';
import { colors } from '../theme';

const reach = (contact: Contact | null) => (contact ? [contact.email, contact.phone].filter(Boolean).join(' · ') : '');

function Publish({ onPublished }: { onPublished: () => void }) {
  const [origin, setOrigin] = useState<Place | null>(null);
  const [destination, setDestination] = useState<Place | null>(null);
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [mode, setMode] = useState<'car' | 'two_wheeler'>('car');
  const [seats, setSeats] = useState('1');
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function publish() {
    const departs = nextTimeOfDay(time);
    if (!departs) return setError('Enter the leaving time as HH:MM, for example 18:30.');
    setBusy(true);
    setError(null);
    try {
      await api.publishRide({
        mode, seats: mode === 'car' ? Number(seats) || 1 : 1, window_min: 30, departs_at: departs.toISOString(),
        origin_lat: origin!.lat, origin_lon: origin!.lon, origin_name: origin!.label,
        dest_lat: destination!.lat, dest_lon: destination!.lon, destination_name: destination!.label,
      });
      setOrigin(null);
      setDestination(null);
      setTime('');
      onPublished();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="OFFER A RIDE">
      {(['origin', 'destination'] as const).map((target) => (
        <TouchableOpacity key={target} style={[styles.box, styles.row]} onPress={() => setPicker(target)}>
          <Text style={[text.muted, { width: 34 }]}>{target === 'origin' ? 'From' : 'To'}</Text>
          <Text style={[text.strong, { flex: 1 }]} numberOfLines={1}>
            {(target === 'origin' ? origin : destination)?.label ?? 'Choose a place'}
          </Text>
        </TouchableOpacity>
      ))}
      <View style={styles.wrap}>
        {(['car', 'two_wheeler'] as const).map((id) => (
          <Chip key={id} label={MODES[id].label} Icon={MODES[id].Icon} active={mode === id} onPress={() => setMode(id)} />
        ))}
      </View>
      <TextInput style={styles.input} value={time} onChangeText={setTime} placeholder="Leaving at (HH:MM)" placeholderTextColor={colors.dim} keyboardType="numbers-and-punctuation" />
      {mode === 'car' && (
        <TextInput style={styles.input} value={seats} onChangeText={setSeats} placeholder="Seats (1-6)" placeholderTextColor={colors.dim} keyboardType="number-pad" />
      )}
      <Text style={text.muted}>Matching riders see your first name and these places. Contact details are shared only when you accept someone.</Text>
      <ErrorBanner message={error} />
      <Button title="Publish ride" variant="primary" loading={busy} disabled={!origin || !destination || !time} onPress={() => void publish()} />
      <LocationPicker
        target={picker}
        onClose={() => setPicker(null)}
        onSelect={(place) => {
          (picker === 'origin' ? setOrigin : setDestination)(place);
          setPicker(null);
        }}
      />
    </Section>
  );
}

function Mine() {
  const [offers, setOffers] = useState<OfferView[]>([]);
  const [requests, setRequests] = useState<OutgoingRequest[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [mine, asked] = await Promise.all([api.myOffers(), api.myRequests()]);
      setOffers(mine);
      setRequests(asked);
      setError(null);
    } catch (failure) {
      setError(messageOf(failure));
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const act = (call: () => Promise<unknown>) => void call().then(load, (failure) => setError(messageOf(failure)));

  return (
    <>
      <Publish onPublished={() => void load()} />
      <ErrorBanner message={error} />
      <Section title="RIDES YOU OFFER">
        {!offers.length && <Text style={text.muted}>You have not offered a ride yet.</Text>}
        {offers.map((offer) => (
          <View key={offer.id} style={styles.box}>
            <Text style={text.strong}>{offer.origin_name} → {offer.destination_name}</Text>
            <Text style={text.muted}>{fmtWhen(offer.departs_at)} · {offer.seats_left}/{offer.seats} seats left · {offer.status}</Text>
            {offer.requests.map((request) => (
              <View key={request.id} style={{ gap: 4 }}>
                <Text style={text.body}>{request.rider_name} · {request.status} {reach(request.contact)}</Text>
                {request.status === 'pending' && (
                  <View style={styles.row}>
                    <Button title="Accept" variant="primary" onPress={() => act(() => api.decideRequest(request.id, true))} />
                    <Button title="Decline" variant="glass" onPress={() => act(() => api.decideRequest(request.id, false))} />
                  </View>
                )}
              </View>
            ))}
            {offer.status === 'open' && <Button title="Cancel ride" variant="glass" onPress={() => act(() => api.cancelOffer(offer.id))} />}
          </View>
        ))}
      </Section>
      <Section title="SEATS YOU ASKED FOR">
        {!requests.length && <Text style={text.muted}>Plan a trip by car to find rides you can join.</Text>}
        {requests.map((request) => (
          <View key={request.id} style={styles.box}>
            <Text style={text.strong}>{request.driver_name}: {request.origin_name} → {request.destination_name}</Text>
            <Text style={text.muted}>{fmtWhen(request.departs_at)} · {request.status}</Text>
            {request.contact && <Text style={text.accent}>{reach(request.contact)}</Text>}
            {(request.status === 'pending' || request.status === 'accepted') && (
              <Button title="Withdraw" variant="glass" onPress={() => act(() => api.withdrawRequest(request.id))} />
            )}
          </View>
        ))}
      </Section>
    </>
  );
}

export function RidesScreen() {
  const navigation = useNavigation<any>();
  const { user } = useSession();
  return (
    <Screen>
      {user ? (
        <Mine key={user.id} />
      ) : (
        <Section title="RIDE SHARING">
          <Text style={text.body}>Sign in to offer a ride or ask for a seat.</Text>
          <Button title="Log in" variant="primary" onPress={() => navigation.navigate('Login')} />
          <Button title="Create an account" variant="glass" onPress={() => navigation.navigate('SignUp')} />
        </Section>
      )}
    </Screen>
  );
}
