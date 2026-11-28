import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Card, ProgressBar, Switch, Text } from 'react-native-paper';

import { LocalSettings, storageDemo } from '../../data/localSettings';
import { Chips, DemoNotice, ListCard, Row, Screen, SectionHeader } from '../../ui/components';
import { Session } from '../session';

const choices = [
  { key: 'intruderDetected', title: 'Intruder detected', text: 'A person was found at a watched wall' },
  { key: 'missionFailures', title: 'Mission failures', text: 'A drone mission could not finish' },
  { key: 'cameraOffline', title: 'Camera offline', text: 'A camera stopped sending pictures' },
];

// Which events notify this user. DEMO: kept on this phone (the server has no settings functions yet), and push
// notifications to the phone are not built, so these choices do not send anything yet.
export function NotificationsScreen() {
  const [values, setValues] = useState(null);

  useEffect(() => {
    LocalSettings.notifications(Session.user.id).then(setValues);
  }, []);

  const set = (key, value) => {
    const next = { ...values, [key]: value };
    setValues(next);
    LocalSettings.saveNotifications(Session.user.id, next);
  };

  return (
    <Screen title="Notifications">
      <DemoNotice>Your choices are saved on this phone. Alerts always appear in the Incidents tab while the app is open; notifications outside the app are not built yet.</DemoNotice>
      {values ? (
        <ListCard>
          {choices.map((c) => (
            <Row
              key={c.key} title={c.title} subtitle={c.text}
              right={<View><Switch value={values[c.key]} onValueChange={(v) => set(c.key, v)} /></View>}
            />
          ))}
        </ListCard>
      ) : null}
    </Screen>
  );
}

// How long recordings are kept. DEMO: the used / total figures are not a real disk reading.
export function StorageScreen() {
  const [days, setDays] = useState(30);

  useEffect(() => {
    LocalSettings.retentionDays(Session.property.id).then(setDays);
  }, []);

  return (
    <Screen title="Storage and retention">
      <DemoNotice>The storage figures are demo values and the retention choice is saved on this phone only: the server does not record or delete footage yet.</DemoNotice>
      <Card mode="elevated">
        <Card.Content style={{ gap: 10 }}>
          <Text variant="titleMedium">{storageDemo.usedGB} GB of {storageDemo.totalGB} GB used</Text>
          <ProgressBar progress={storageDemo.usedGB / storageDemo.totalGB} style={{ height: 8, borderRadius: 4 }} />
        </Card.Content>
      </Card>
      <SectionHeader>Keep recordings for</SectionHeader>
      <Chips
        options={storageDemo.retentionChoices.map((d) => ({ value: d, label: `${d} days` }))}
        value={days}
        onChange={(d) => {
          setDays(d);
          LocalSettings.saveRetentionDays(Session.property.id, d);
        }}
      />
    </Screen>
  );
}
