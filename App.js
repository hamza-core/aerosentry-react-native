import { useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LocalSettings } from './src/data/localSettings';
import { network } from './src/data/networkLayer';
import { TokenStore } from './src/data/tokenStore';
import { sessionEndedMessage } from './src/domain/errors';
import { isAdmin } from './src/domain/auth';
import { SignInScreen } from './src/presentation/auth/SignInScreen';
import { SplashScreen, WelcomeScreen } from './src/presentation/auth/SplashAndWelcome';
import { AlarmOverlay } from './src/presentation/incidents/AlarmOverlay';
import { GuardWaitingScreen, OnboardingScreen } from './src/presentation/onboarding/OnboardingScreens';
import { Session } from './src/presentation/session';
import { MainShell } from './src/presentation/shell/MainShell';
import { Navigator, useNav } from './src/ui/navigation';
import { darkTheme, lightTheme } from './src/ui/theme';

// Decides which part of the app to show:
//   not signed in             -> sign-in
//   admin without a property  -> onboarding
//   everyone else             -> the main app (bottom tabs)
// Any screen that changes who is signed in, or which property is selected, calls Session.refresh().
function RootGate() {
  const nav = useNav();
  const [, setVersion] = useState(0);
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    Session.refresh = () => setVersion((v) => v + 1);
    const timer = setTimeout(() => setSplash(false), 1500);
    // The server refused our token (expired, or the account was suspended): back to the sign-in screen.
    const stop = network.onSessionExpired(async () => {
      if (!Session.user) return;
      await Session.signOut(sessionEndedMessage);
      nav.popToRoot();
      Session.refresh();
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [nav]);

  if (splash) return <SplashScreen />;
  if (!Session.user) return <SignInScreen />;
  if (Session.welcome) {
    return <WelcomeScreen kind={Session.welcome} name={Session.user.name} onContinue={() => { Session.welcome = null; Session.refresh(); }} />;
  }
  if (!Session.property) return isAdmin(Session.user) ? <OnboardingScreen /> : <GuardWaitingScreen />;
  // A different property starts the main screens fresh.
  return <MainShell key={Session.property.id} />;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [appearance, setAppearance] = useState('system');
  const systemScheme = useColorScheme();

  useEffect(() => {
    Session.setAppearance = async (value) => {
      setAppearance(value);
      await LocalSettings.saveAppearance(value);
    };
    (async () => {
      // The login token lives only while someone is signed in: the app always opens at the sign-in screen,
      // so a token left over from an earlier run is removed.
      await TokenStore.delete();
      await network.loadServerUrl();
      setAppearance(await LocalSettings.appearance());
      setReady(true);
    })();
  }, []);

  const dark = appearance === 'dark' || (appearance === 'system' && systemScheme === 'dark');
  const theme = dark ? darkTheme : lightTheme;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {});
  }, [theme]);

  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme} settings={{ icon: (props) => <MaterialCommunityIcons {...props} /> }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {ready ? (
          <Navigator overlay={<AlarmOverlay />}>
            <RootGate />
          </Navigator>
        ) : (
          <View style={{ flex: 1, backgroundColor: theme.colors.background }} />
        )}
      </PaperProvider>
    </SafeAreaProvider>
  );
}
