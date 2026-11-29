import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SegmentedButtons, Text, useTheme } from 'react-native-paper';

import { LocalSettings } from '../../data/localSettings';
import { isAdmin, UserRoles } from '../../domain/auth';
import { AppLogo, confirm, Footnote, ListCard, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { PeopleScreen } from '../people/PeopleScreens';
import { services, Session } from '../session';
import { GuardsScreen } from './GuardsScreen';
import { NotificationsScreen, StorageScreen } from './PreferenceScreens';
import { PropertiesScreen } from './PropertiesScreen';
import { ResponseScreen } from './ResponseScreen';

export function SettingsScreen() {
  const nav = useNav();
  const theme = useTheme();
  const [appearance, setAppearance] = useState('system');

  useEffect(() => {
    LocalSettings.appearance().then(setAppearance);
  }, []);

  // The small numbers on the rows. A row without its number is still usable.
  const [numbers, setNumbers] = useState({});
  const load = useCallback(async () => {
    const property = Session.property;
    if (!property || !Session.user) return;
    const set = (key, value) => setNumbers((old) => ({ ...old, [key]: value }));
    try {
      const walls = await services.perimeter.walls(property);
      set('watching', walls.length > 0 && walls.every((w) => w.detectionEnabled));
    } catch { /* without the number */ }
    if (!isAdmin(Session.user)) return;
    try { set('guards', (await services.guards.guards(Session.user)).length); } catch { /* without the number */ }
    try { set('people', (await services.people.people(property)).length); } catch { /* without the number */ }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const user = Session.user;
  const property = Session.property;
  if (!user || !property) return null; // signing out
  const admin = isAdmin(user);
  const open = async (screen) => {
    await nav.push(screen);
    await load();
  };

  const signOut = async () => {
    if (!(await confirm({ title: 'Sign out?', message: 'You will need to sign in again.', action: 'Sign Out', destructive: true }))) return;
    await Session.signOut();
    nav.popToRoot();
    Session.refresh();
  };

  return (
    <Screen title="Settings">
      <View style={{ alignItems: 'center', gap: 4 }}>
        <AppLogo size={110} />
        <Text variant="titleLarge">Aerosentry</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>Version 1.0 · Autonomous perimeter response</Text>
      </View>
      <SectionHeader>Property</SectionHeader>
      <ListCard>
        <Row title={property.name} subtitle={property.address || undefined} onPress={admin ? () => open(PropertiesScreen) : undefined} />
      </ListCard>
      <SectionHeader>Response</SectionHeader>
      <ListCard>
        <Row title="Automatic Response" value={numbers.watching === undefined ? '…' : numbers.watching ? 'Enabled' : 'Not activated'} onPress={() => open(ResponseScreen)} />
        <Row title="Notifications" onPress={() => open(NotificationsScreen)} />
      </ListCard>
      {admin ? (
        <>
          <SectionHeader>Administration</SectionHeader>
          <ListCard>
            <Row title="Guard Management" value={numbers.guards === undefined ? '' : `${numbers.guards} ${numbers.guards === 1 ? 'guard' : 'guards'}`} onPress={() => open(GuardsScreen)} />
            <Row title="Authorized People" value={numbers.people === undefined ? '' : String(numbers.people)} onPress={() => open(PeopleScreen)} />
            <Row title="Storage and Retention" onPress={() => open(StorageScreen)} />
          </ListCard>
        </>
      ) : null}
      <SectionHeader>Appearance</SectionHeader>
      <SegmentedButtons
        value={appearance}
        onValueChange={(value) => {
          setAppearance(value);
          Session.setAppearance(value); // applied at once and remembered
        }}
        buttons={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
      />
      <Footnote>{"System follows your phone's light or dark setting."}</Footnote>
      <SectionHeader>Account</SectionHeader>
      <ListCard>
        <Row title={user.name} subtitle={user.email} value={UserRoles[user.role].title} />
        <Row title="Change Password" value="Not available yet" />
      </ListCard>
      <SecondaryButton title="Sign Out" icon="logout" destructive onPress={signOut} />
    </Screen>
  );
}
