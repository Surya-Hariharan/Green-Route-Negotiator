import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Sprout } from 'lucide-react-native';
import { api, messageOf } from '../api/client';
import type { LearnedPreference, User } from '../api/types';
import { useSession } from '../providers/SessionProvider';
import { light, radii } from '../theme';
import { LightButton, LightCard, LightScreen, lightStyles as s } from '../components/LightPrimitives';

const SLICES = [
  { key: 'w_time', label: 'Speed', color: '#1D6DA8', leaning: 'getting there quickly' },
  { key: 'w_cost', label: 'Cost', color: '#C97F14', leaning: 'keeping costs down' },
  { key: 'w_carbon', label: 'Carbon', color: '#256B3C', leaning: 'lower emissions' },
] as const;

function describe(preference: LearnedPreference) {
  const ranked = [...SLICES].sort((a, b) => preference[b.key] - preference[a.key]);
  const spread = preference[ranked[0].key] - preference[ranked[2].key];
  return spread < 0.08 ? 'You weigh time, cost, and emissions fairly evenly.' : `You lean toward ${ranked[0].leaning}.`;
}

function Learned({ preference, error }: { preference: LearnedPreference | null; error: string | null }) {
  return (
    <LightCard>
      <Text style={s.label}>WHAT MATTERS TO YOU</Text>
      {error ? (
        <Text style={s.error}>{error} Pull down to retry.</Text>
      ) : !preference ? (
        <ActivityIndicator color={light.moss} />
      ) : !preference.has_learned ? (
        <>
          <Text style={s.strong}>Nothing learned yet</Text>
          <Text style={s.body}>
            Confirm which mode you actually used. When your choice differs from the recommendation, GreenRoute shifts how
            it weighs time, cost, and emissions for you.
          </Text>
        </>
      ) : (
        <>
          <Text style={s.strong}>{describe(preference)}</Text>
          <View style={{ flexDirection: 'row', height: 12, borderRadius: radii.full, overflow: 'hidden', gap: 2 }}>
            {SLICES.map(({ key, color }) => <View key={key} style={{ flex: preference[key], backgroundColor: color }} />)}
          </View>
          {SLICES.map(({ key, label, color }) => (
            <View key={key} style={s.between}>
              <Text style={[s.body, { color }]}>{label}</Text>
              <Text style={s.strong}>{Math.round(preference[key] * 100)}%</Text>
            </View>
          ))}
          <Text style={s.body}>Learned from the modes you actually picked, over {preference.trip_count} trip(s).</Text>
        </>
      )}
    </LightCard>
  );
}

function SignedIn({ user }: { user: User }) {
  const { logout, speakAloud, setSpeakAloud } = useSession();
  const [preference, setPreference] = useState<LearnedPreference | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setPreference(await api.preference());
      setError(null);
    } catch (failure) {
      setError(messageOf(failure));
    }
  }, []);
  useFocusEffect(useCallback(() => void refresh(), [refresh]));

  const since = user.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
    : 'recently';

  return (
    <ScrollView
      contentContainerStyle={s.scroll}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={light.moss}
          onRefresh={async () => {
            setRefreshing(true);
            await refresh();
            setRefreshing(false);
          }}
        />
      }
    >
      <LightCard>
        <Text style={s.heading} numberOfLines={1}>{user.name}</Text>
        <Text style={s.body}>{user.email ?? user.phone}</Text>
        <Text style={s.body}>Member since {since} · {preference?.trip_count ?? '—'} learned trips</Text>
      </LightCard>
      <Learned preference={preference} error={error} />
      <LightCard>
        <View style={s.between}>
          <View style={{ flex: 1 }}>
            <Text style={s.strong}>Speak recommendations</Text>
            <Text style={s.body}>Read the result aloud after a voice-planned trip.</Text>
          </View>
          <Switch value={speakAloud} onValueChange={setSpeakAloud} trackColor={{ true: light.moss }} />
        </View>
      </LightCard>
      <LightButton
        ghost
        title="Sign out"
        onPress={() =>
          Alert.alert('Sign out?', "You'll need to log in again to see your learned preferences.", [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => void logout() },
          ])
        }
      />
      <LightButton
        ghost
        title="Delete account"
        onPress={() =>
          Alert.alert('Delete account?', 'Your trips, preferences and rides are removed. This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => void api.deleteMe().then(logout, (failure) => setError(messageOf(failure))) },
          ])
        }
      />
    </ScrollView>
  );
}

export function ProfileScreen() {
  const navigation = useNavigation<any>();
  const { user } = useSession();
  return (
    <LightScreen>
      {user ? (
        <SignedIn key={user.id} user={user} />
      ) : (
        <View style={s.scroll}>
          <LightCard>
            <Sprout size={22} color={light.mossDeep} />
            <Text style={s.heading}>Your profile</Text>
            <Text style={s.body}>
              Log in to keep the priorities GreenRoute learns for you. You can plan trips without an account — they just
              won't follow you to another device.
            </Text>
            <LightButton title="Log in" onPress={() => navigation.navigate('Login')} />
            <LightButton ghost title="Create an account" onPress={() => navigation.navigate('SignUp')} />
          </LightCard>
        </View>
      )}
    </LightScreen>
  );
}
