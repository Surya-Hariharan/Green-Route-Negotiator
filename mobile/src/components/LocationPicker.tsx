import { useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import type { Place } from '../api/types';
import { usePlaceSearch } from '../lib/location';
import { colors, radii } from '../theme';
import { Button, ErrorBanner, styles as shared, text } from './Primitives';

export type PickerTarget = 'origin' | 'destination' | null;

export function LocationPicker({ target, onSelect, onClose }: { target: PickerTarget; onSelect: (place: Place) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const { results, loading, error, search, reset } = usePlaceSearch();
  const clear = () => {
    setQuery('');
    reset();
  };
  const close = () => {
    clear();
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
            onSubmitEditing={() => void search(query)}
            returnKeyType="search"
            placeholder="Search for a place"
            placeholderTextColor={colors.dim}
            autoCorrect={false}
          />
          <Button title="Search" loading={loading} disabled={query.trim().length < 2} onPress={() => void search(query)} />
          <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
            {loading && <ActivityIndicator color={colors.green} />}
            <ErrorBanner message={error} />
            {!loading && !error && results?.length === 0 && <Text style={text.muted}>No places found.</Text>}
            {results?.map((place) => (
              <TouchableOpacity
                key={`${place.lat},${place.lon},${place.label}`}
                style={styles.item}
                onPress={() => {
                  clear();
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
