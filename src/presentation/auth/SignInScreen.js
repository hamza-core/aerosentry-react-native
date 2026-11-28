import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { Button, Dialog, Portal, SegmentedButtons, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { network } from '../../data/networkLayer';
import { UserRoles } from '../../domain/auth';
import { errorText } from '../../domain/errors';
import { AppLogo, ErrorText, Field, PrimaryButton } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { Session } from '../session';
import { CreateAccountScreen } from './CreateAccountScreen';

// Sign in as an administrator or a guard.
export function SignInScreen() {
  const nav = useNav();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [role, setRole] = useState('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [forgot, setForgot] = useState(false);
  // the "Server address" dialog (the address changes with the Wi-Fi network)
  const [server, setServer] = useState(null); // the text being edited, or null when the dialog is closed
  const [serverProblem, setServerProblem] = useState(null);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await Session.signIn(email, password, role);
      Session.refresh();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const saveServer = async () => {
    const problem = network.checkServerUrl(server);
    if (problem) return setServerProblem(problem);
    await network.setServerUrl(server);
    setServer(null);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.colors.background }} behavior="padding">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24, gap: 14 }}
      >
        <AppLogo size={96} />
        <Text variant="headlineMedium" style={{ textAlign: 'center' }}>Aerosentry</Text>
        <Text variant="bodyLarge" style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant, marginBottom: 8 }}>
          Sign in to protect your property
        </Text>
        <SegmentedButtons
          value={role}
          onValueChange={setRole}
          buttons={Object.entries(UserRoles).map(([value, r]) => ({ value, label: r.title }))}
        />
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{UserRoles[role].hint}</Text>
        <Field label="Email" value={email} onChangeText={setEmail} keyboard="email-address" icon="email-outline" testID="email" />
        <Field
          label="Password" value={password} onChangeText={setPassword} secure={hidden} icon="lock-outline" testID="password"
          trailing={<TextInput.Icon icon={hidden ? 'eye-outline' : 'eye-off-outline'} onPress={() => setHidden(!hidden)} />}
        />
        <ErrorText message={error ?? Session.notice} />
        <PrimaryButton title="Sign In" loading={busy} onPress={signIn} />
        <Button onPress={() => setForgot(true)}>Forgot password?</Button>
        <Button mode="outlined" onPress={() => nav.push(CreateAccountScreen)}>New to Aerosentry? Create account</Button>
        <Button compact textColor={theme.colors.onSurfaceVariant} icon="server-network" onPress={() => { setServerProblem(null); setServer(network.serverUrl); }}>
          {network.serverUrl}
        </Button>
      </ScrollView>

      <Portal>
        <Dialog visible={server !== null} onDismiss={() => setServer(null)}>
          <Dialog.Title>Server address</Dialog.Title>
          <Dialog.Content>
            <View style={{ gap: 8 }}>
              <Field label="Address" value={server ?? ''} onChangeText={setServer} keyboard="url" placeholder="http://192.168.0.20:5078" />
              <ErrorText message={serverProblem} />
            </View>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setServer(null)}>Cancel</Button>
            <Button onPress={saveServer}>Save</Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={forgot} onDismiss={() => setForgot(false)}>
          <Dialog.Title>Forgot password</Dialog.Title>
          <Dialog.Content>
            <Text>Resetting a password is not available on the server yet. Ask your administrator.</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setForgot(false)}>OK</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </KeyboardAvoidingView>
  );
}
