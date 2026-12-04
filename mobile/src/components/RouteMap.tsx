import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import type { ModeMetrics, TravelMode } from '../api/types';
import { useMeta } from '../lib/meta';
import { MODES } from '../lib/travel';
import { colors, radii } from '../theme';

const SPAN = { latitudeDelta: 0.05, longitudeDelta: 0.05 };
const PADDING = { top: 28, right: 28, bottom: 28, left: 28 };

export function RouteMap({ routes, selected, caption }: { routes: ModeMetrics[]; selected: TravelMode; caption: string }) {
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const lines = useMemo(
    () =>
      routes
        .map((r) => ({
          mode: r.mode,
          points: (r.route_geometry?.coordinates ?? []).map(([longitude, latitude]) => ({ latitude, longitude })),
        }))
        .filter((l) => l.points.length > 1),
    [routes],
  );
  const main = lines.find((l) => l.mode === selected) ?? lines[0];
  // Without a route the map rests on the default city.
  const meta = useMeta();
  const city = meta?.cities.find((c) => c.id === meta.default_city);
  const start = main?.points[0] ?? (city && { longitude: city.center[0], latitude: city.center[1] });

  useEffect(() => {
    if (ready && main) map.current?.fitToCoordinates(main.points, { edgePadding: PADDING, animated: true });
  }, [ready, main]);

  return (
    <View style={styles.frame}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        initialRegion={start && { ...start, ...SPAN }}
        onMapReady={() => setReady(true)}
        rotateEnabled={false}
        pitchEnabled={false}
      >
        {lines.map((line) => (
          <Polyline
            key={`${line.mode}-${line === main}`}
            coordinates={line.points}
            strokeColor={line === main ? colors.green : MODES[line.mode].color}
            strokeWidth={line === main ? 5 : 3}
            zIndex={line === main ? 2 : 1}
          />
        ))}
        {main && (
          <>
            <Marker coordinate={main.points[0]} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={[styles.pin, { backgroundColor: colors.white }]} />
            </Marker>
            <Marker coordinate={main.points[main.points.length - 1]} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={[styles.pin, { backgroundColor: colors.green }]} />
            </Marker>
          </>
        )}
      </MapView>
      <Text style={styles.caption} numberOfLines={1} pointerEvents="none">
        {!ready ? 'Loading map…' : main ? caption : 'No route to show'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { height: 220, borderRadius: radii.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderLight, backgroundColor: '#0B140F' },
  pin: { width: 15, height: 15, borderRadius: 8, borderWidth: 2, borderColor: '#000' },
  caption: {
    position: 'absolute', top: 8, left: 8, maxWidth: '85%', color: colors.white, fontSize: 10, fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: radii.full, paddingHorizontal: 8, paddingVertical: 3,
  },
});
