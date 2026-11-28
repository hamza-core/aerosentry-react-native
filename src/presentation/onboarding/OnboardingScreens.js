import { View } from 'react-native';
import { Appbar, Button, Text, useTheme } from 'react-native-paper';

import { AppLogo, Footnote, Icon, ListCard, PrimaryButton, Row, Screen } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { Session } from '../session';
import { PropertyFormScreen } from './PropertyFormScreen';

const signOut = async () => {
  await Session.signOut();
  Session.refresh();
};

// Shown to an administrator who has no property yet.
export function OnboardingScreen() {
  const nav = useNav();
  return (
    <Screen title="Step 1 of 2" back={false} actions={<Appbar.Action icon="logout" onPress={signOut} accessibilityLabel="Sign Out" />}>
      <AppLogo size={84} />
      <Text variant="headlineSmall" style={{ textAlign: 'center' }}>Add your first property</Text>
      <Footnote center>
        Welcome, {Session.user?.name}. Aerosentry protects one property at a time. Register yours to continue.
      </Footnote>
      <ListCard>
        <Row icon="map-marker-outline" title="Name and locate it" subtitle="Give the site a name and its address." />
        <Row icon="video-outline" title="Set up its protection" subtitle="Add cameras, mark the walls and the laser grid." />
        <Row icon="playlist-plus" title="Add more any time" subtitle="You can register more properties later." />
      </ListCard>
      <PrimaryButton title="Add Property" icon="plus" onPress={() => nav.push(PropertyFormScreen)} />
    </Screen>
  );
}

// A guard whose administrator has not registered a property for them yet.
export function GuardWaitingScreen() {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
      <Icon name="clock-outline" size={48} color={theme.status.warning} />
      <Text variant="titleLarge" style={{ textAlign: 'center' }}>Waiting for your administrator</Text>
      <Text style={{ color: theme.colors.onSurfaceVariant }}>No property is set up for your account yet.</Text>
      <Button onPress={signOut}>Sign Out</Button>
    </View>
  );
}
