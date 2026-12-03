import { useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import type { Place } from '../api/types';
import { usePlaceSearch } from '../lib/location';
import { PLACES } from '../lib/travel';
import { colors, radii } from '../theme';
import { Button, ErrorBanner, styles as shared, text } from './Primitives';

export type PickerTarget = 'origin' | 'destination' | null;

export function LocationPicker({ target, onSelect, onClose }: { target: PickerTarget; onSelect: (place: Place) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const search = usePlaceSearch(target ? query : '');
  const searching = query.trim().length >= 3;
  const list = searching ? search.results : PLACES;
  const close = () => {
    setQuery('');
    onClose();
  };
  return (
    <Modal visible={target !== null} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Text style={text.title}>Select {target === 'origin' ? 'Origin' : 'Destination'}</Text>
          <TextInput
            style={shared.input}
            value={query}
            onChangeText={setQuery}
            placeholder="Search any location, e.g. Chennai Central"
            placeholderTextColor={colors.dim}
            autoCorrect={false}
          />
          <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
            {!searching && <Text style={text.muted}>Suggested places, or type 3+ characters to search anywhere</Text>}
            {search.loading && <ActivityIndicator color={colors.green} />}
            <ErrorBanner message={searching ? search.error : null} />
            {searching && !search.loading && !search.error && !list.length && <Text style={text.muted}>No locations found.</Text>}
            {list.map((place) => (
              <TouchableOpacity
                key={`${place.lat},${place.lon},${place.label}`}
                style={styles.item}
                onPress={() => {
                  setQuery('');
                  onSelect(place);
                }}
              >
                <MapPin size={16} color={colors.green} />
                <Text style={[text.body, { flex: 1 }]} numberOfLines={2}>{place.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <Button title="Cancel" variant="glass" onPress={close} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0, 0, 0, 0.75)' },
  sheet: { backgroundColor: '#1E2D24', borderRadius: radii.xl, borderWidth: 1, borderColor: colors.borderLight, padding: 18, gap: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
});
