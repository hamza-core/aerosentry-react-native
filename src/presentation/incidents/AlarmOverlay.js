import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../../ui/components';

// PRESENTATION - how a new alert gets your attention while the app is open: a pop-up on top of every screen, the siren
// and vibration. It does nothing when the app is closed or in the background (that would need Google's or Apple's push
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
  const [, setVersion] = useState(0);
  const redraw = () => setVersion((v) => v + 1);

  useEffect(() => {
    alarmCentre.listeners.add(redraw);
    return () => alarmCentre.listeners.delete(redraw);
  }, []);

  const alarm = alarmCentre.alarm;
  useEffect(() => alarm?.subscribe(redraw), [alarm]);

  const incident = alarm?.shown;
  if (!incident) return null;
  return (
    <View style={{ position: 'absolute', top: insets.top + 8, left: 8, right: 8, zIndex: 100, elevation: 12 }} accessibilityLiveRegion="assertive">
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#D32F2F', borderRadius: 14 }} testID="alarm-banner">
        <Pressable onPress={() => alarmCentre.open()} style={{ flex: 1, flexDirection: 'row', gap: 12, padding: 14 }} testID="alarm-open">
          <Icon name="alert" size={30} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: 'bold' }}>Intruder alert</Text>
            <Text style={{ color: '#FFFFFF' }}>{incident.wallName} · cell {incident.cellLabel} · {incident.confidence}%</Text>
            <Text style={{ color: '#FFFFFF', fontSize: 12.5 }}>{incident.id}{alarm.more > 0 ? ` and ${alarm.more} more` : ''} · Tap to open</Text>
          </View>
        </Pressable>
        <IconButton icon="close" iconColor="#FFFFFF" accessibilityLabel="Dismiss and silence" onPress={() => alarm.dismiss()} />
      </View>
    </View>
  );
}
