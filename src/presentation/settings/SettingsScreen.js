import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Card, SegmentedButtons, Text, useTheme } from 'react-native-paper';

import { LocalSettings } from '../../data/localSettings';
import { isAdmin, UserRoles } from '../../domain/auth';
import { initials } from '../../domain/person';
import { confirm, Initials, ListCard, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { PeopleScreen } from '../people/PeopleScreens';
import { Session } from '../session';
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

  const user = Session.user;
  if (!user) return null; // signing out
  const admin = isAdmin(user);

  const signOut = async () => {
    if (!(await confirm({ title: 'Sign out?', message: 'You will need to sign in again.', action: 'Sign Out', destructive: true }))) return;
    await Session.signOut();
    nav.popToRoot();
    Session.refresh();
  };

  return (
    <Screen title="Settings">
      <Card mode="elevated">
        <Card.Content style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Initials text={initials(user.name)} size={52} />
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium">{user.name}</Text>
            <Text style={{ color: theme.colors.onSurfaceVariant }}>{user.email}</Text>
            {user.phone ? <Text style={{ color: theme.colors.onSurfaceVariant }}>{user.phone}</Text> : null}
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{UserRoles[user.role].title}</Text>
          </View>
        </Card.Content>
      </Card>
      <SectionHeader>Property</SectionHeader>
      <ListCard>
        <Row icon="home-city-outline" title="Properties" value={Session.property?.name ?? ''} onPress={() => nav.push(PropertiesScreen)} />
      </ListCard>
      {admin ? (
        <>
          <SectionHeader>Team</SectionHeader>
          <ListCard>
            <Row icon="shield-account-outline" title="Guard Management" onPress={() => nav.push(GuardsScreen)} />
            <Row icon="account-check-outline" title="Authorized People" onPress={() => nav.push(PeopleScreen)} />
          </ListCard>
        </>
      ) : null}
      <SectionHeader>Response</SectionHeader>
      <ListCard>
        <Row icon="shield-search" title="Automatic Response" onPress={() => nav.push(ResponseScreen)} />
      </ListCard>
      <SectionHeader>Preferences</SectionHeader>
      <ListCard>
        <Row icon="bell-outline" title="Notifications" onPress={() => nav.push(NotificationsScreen)} />
        {admin ? <Row icon="harddisk" title="Storage and Retention" onPress={() => nav.push(StorageScreen)} /> : null}
      </ListCard>
      <SectionHeader>Appearance</SectionHeader>
      <SegmentedButtons
        value={appearance}
        onValueChange={(value) => {
          setAppearance(value);
          Session.setAppearance(value); // applied at once and remembered
        }}
        buttons={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
      />
      <SectionHeader>Account</SectionHeader>
      <ListCard>
        <Row icon="lock-reset" title="Change Password" value="Not available yet" />
      </ListCard>
      <SecondaryButton title="Sign Out" icon="logout" destructive onPress={signOut} />
    </Screen>
  );
}
