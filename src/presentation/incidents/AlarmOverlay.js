import { useEffect, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../../ui/components';
import { timeOnly } from '../../ui/format';

// PRESENTATION - how new alerts get your attention while the app is open: pop-ups on top of every screen (one for each
// waiting alert), the siren and vibration. It does nothing when the app is closed or in the background (that would need Google's or Apple's push
// service on the internet, and this system works without internet).

// The alarm of the main screen that is open now (null when signed out). The pop-up listens to this.
export const alarmCentre = {
  alarm: null,
  open: () => {},
  listeners: new Set(),
  show(alarm, open) {
    this.alarm = alarm;
    this.open = open;
    this.listeners.forEach((listener) => listener());
  },
  hide(alarm) {
    if (this.alarm !== alarm) return;
    this.alarm = null;
    this.listeners.forEach((listener) => listener());
  },
};

export function AlarmOverlay() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [, setVersion] = useState(0);
  const redraw = () => setVersion((v) => v + 1);

  useEffect(() => {
    alarmCentre.listeners.add(redraw);
    return () => alarmCentre.listeners.delete(redraw);
  }, []);

  const alarm = alarmCentre.alarm;
  useEffect(() => alarm?.subscribe(redraw), [alarm]);

  const waiting = alarm?.waiting ?? [];
  if (!waiting.length) return null;
  return (
    <View style={{ position: 'absolute', top: insets.top + 8, left: 8, right: 8, zIndex: 100, elevation: 12 }} accessibilityLiveRegion="assertive" testID="alarm-banner">
      {waiting.length > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#7F1D1D', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
          <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>{waiting.length} intruder alerts</Text>
          <Pressable onPress={() => alarm.dismissAll()} hitSlop={12} accessibilityRole="button" testID="alarm-close-all">
            <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Close all</Text>
          </Pressable>
        </View>
      ) : null}
      {/* a long list scrolls and leaves the rest of the screen usable */}
      <ScrollView style={{ maxHeight: height * 0.55 }}>
        {waiting.map((incident) => (
          <View key={incident.id} style={{ flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#D32F2F', borderRadius: 14, marginTop: 8 }}>
            <Pressable onPress={() => alarmCentre.open(incident)} style={{ flex: 1, flexDirection: 'row', gap: 12, padding: 14 }} testID="alarm-open">
              <Icon name="alert" size={30} color="#FFFFFF" />
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: 'bold' }}>Intruder alert</Text>
                <Text style={{ color: '#FFFFFF' }}>{incident.wallName} · cell {incident.cellLabel} · {incident.confidence}%</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 12.5 }}>{incident.id} · {incident.cameraName} · {timeOnly(incident.startedAt)} · Tap to open</Text>
              </View>
            </Pressable>
            <IconButton icon="close" iconColor="#FFFFFF" accessibilityLabel={`Close the pop-up of ${incident.id}`} onPress={() => alarm.dismiss(incident.id)} testID="alarm-dismiss" />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
