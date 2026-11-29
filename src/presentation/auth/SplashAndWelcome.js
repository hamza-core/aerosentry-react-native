import { useEffect } from 'react';
import { View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppLogo, PrimaryButton, ResultMessage } from '../../ui/components';

// Shown for a moment when the app starts.
export function SplashScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dim = { color: theme.colors.onSurfaceVariant };
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingBottom: insets.bottom }}>
      <AppLogo size={170} />
      <Text style={dim}>Autonomous perimeter response</Text>
      <Text variant="displaySmall" style={{ fontWeight: 'bold' }}>Aerosentry</Text>
      <View style={{ position: 'absolute', bottom: insets.bottom + 40, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ActivityIndicator size={16} />
        <Text variant="bodySmall" style={dim}>Starting system</Text>
      </View>
    </View>
  );
}

// After signing in it carries on by itself; after creating an account it waits for the tap.
export function WelcomeScreen({ kind, name, onContinue }) {
  const created = kind === 'accountCreated';
  useEffect(() => {
    if (created) return undefined;
    const timer = setTimeout(onContinue, 1500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
      <ResultMessage
        title={created ? 'Account created' : 'Login successful'}
        message={created ? `Welcome, ${name}. Next you will register the property you want to protect.` : `Welcome back, ${name}.`}
      />
      <PrimaryButton title="Continue" onPress={onContinue} />
    </View>
  );
}
