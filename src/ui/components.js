import { Children, createContext, Fragment, useContext, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, RefreshControl, ScrollView, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Appbar, Button, Card, Chip, Divider, FAB, Text, TextInput, TouchableRipple, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNav } from './navigation';

// PRESENTATION - the small building blocks every screen uses, in Android (Material 3) style.

export const Icon = ({ name, size = 24, color }) => {
  const theme = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={color ?? theme.colors.onSurfaceVariant} />;
};

// Inside the tab shell the bottom bar already keeps clear of the system navigation bar.
export const InTabsContext = createContext(false);

// The page layout used by every screen: a top app bar, scrolling content, pull to refresh, an optional floating button.
// `fab` is { label, icon, onPress }.
export function Screen({ title, back = true, actions, onRefresh, fab, scrollEnabled = true, children }) {
  const theme = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const inTabs = useContext(InTabsContext);
  const [refreshing, setRefreshing] = useState(false);
  const bottom = inTabs ? 0 : insets.bottom;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Appbar.Header style={{ backgroundColor: theme.colors.background }}>
        {back ? <Appbar.BackAction onPress={() => nav.pop()} /> : null}
        <Appbar.Content title={title} />
        {actions}
      </Appbar.Header>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 12, paddingBottom: (fab ? 96 : 24) + bottom }}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[theme.colors.primary]} /> : undefined}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      {fab ? (
        <FAB icon={fab.icon ?? 'plus'} label={fab.label} onPress={fab.onPress} style={{ position: 'absolute', right: 16, bottom: 16 + bottom }} />
      ) : null}
    </View>
  );
}

export function SectionHeader({ children }) {
  const theme = useTheme();
  return (
    <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant, marginTop: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>
      {children}
    </Text>
  );
}

export function Footnote({ children, center }) {
  const theme = useTheme();
  return (
    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginHorizontal: 4, lineHeight: 18, textAlign: center ? 'center' : 'left' }}>
      {children}
    </Text>
  );
}

export function ErrorText({ message }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View style={{ backgroundColor: theme.colors.errorContainer, borderRadius: 12, padding: 12 }}>
      <Text variant="bodyMedium" style={{ color: theme.colors.onErrorContainer }}>{message}</Text>
    </View>
  );
}

// A card whose children are separated by thin lines (a Material list).
export function ListCard({ children }) {
  const items = Children.toArray(children);
  return (
    <Card mode="elevated">
      <View style={{ borderRadius: 12, overflow: 'hidden' }}>
        {items.map((child, index) => (
          <Fragment key={child.key ?? index}>
            {index > 0 ? <Divider /> : null}
            {child}
          </Fragment>
        ))}
      </View>
    </Card>
  );
}

// One line of a list: a title, optional second line, a value on the right, and a chevron when it can be tapped.
export function Row({ title, subtitle, value, valueColor, dot, icon, left, right, onPress, onLongPress, testID }) {
  const theme = useTheme();
  const color = valueColor ?? theme.colors.onSurfaceVariant;
  return (
    <TouchableRipple onPress={onPress} onLongPress={onLongPress} disabled={!onPress && !onLongPress} testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, minHeight: 56, gap: 12 }}>
        {left}
        {icon ? <Icon name={icon} color={theme.colors.primary} /> : null}
        <View style={{ flex: 1 }}>
          <Text variant="bodyLarge">{title}</Text>
          {subtitle ? <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{subtitle}</Text> : null}
        </View>
        {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: -6 }} /> : null}
        {value !== undefined && value !== '' ? (
          <Text variant="bodyMedium" style={{ color, maxWidth: '55%', textAlign: 'right' }}>{value}</Text>
        ) : null}
        {right}
        {onPress && !right ? <Icon name="chevron-right" /> : null}
      </View>
    </TouchableRipple>
  );
}

// An outlined Material text field.
export function Field({ label, value, onChangeText, secure, keyboard, multiline, placeholder, icon, trailing, testID }) {
  return (
    <TextInput
      mode="outlined"
      label={label}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={secure}
      keyboardType={keyboard}
      multiline={multiline}
      placeholder={placeholder}
      autoCapitalize={label === 'Name' ? 'words' : 'none'}
      autoCorrect={false}
      left={icon ? <TextInput.Icon icon={icon} /> : undefined}
      right={trailing}
      testID={testID ?? label}
      outlineStyle={{ borderRadius: 12 }}
    />
  );
}

// Android "choice chips", used where one value is picked from a few.
export function Chips({ options, value, onChange, disabled }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((option) => (
        <Chip
          key={String(option.value)}
          selected={option.value === value}
          showSelectedCheck
          mode={option.value === value ? 'flat' : 'outlined'}
          disabled={disabled}
          onPress={() => onChange(option.value)}
        >
          {option.label}
        </Chip>
      ))}
    </View>
  );
}

export const PrimaryButton = ({ title, onPress, loading, disabled, icon }) => (
  <Button mode="contained" icon={icon} onPress={onPress} loading={loading} disabled={disabled || loading} contentStyle={{ height: 48 }}>
    {title}
  </Button>
);

export function SecondaryButton({ title, onPress, destructive, disabled, icon, style }) {
  const theme = useTheme();
  return (
    <Button
      mode="outlined" icon={icon} onPress={onPress} disabled={disabled} style={style} contentStyle={{ height: 48 }}
      textColor={destructive ? theme.colors.error : undefined}
    >
      {title}
    </Button>
  );
}

export function EmptyCard({ title, message, icon = 'information-outline' }) {
  const theme = useTheme();
  return (
    <Card mode="outlined">
      <Card.Content style={{ alignItems: 'center', gap: 6, paddingVertical: 24 }}>
        <Icon name={icon} size={36} color={theme.colors.primary} />
        <Text variant="titleMedium">{title}</Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>{message}</Text>
      </Card.Content>
    </Card>
  );
}

// A note shown wherever the data is not real.
export function DemoNotice({ children }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10, backgroundColor: theme.status.warningContainer, borderRadius: 12, padding: 12 }}>
      <Icon name="flask-outline" size={20} color={theme.status.warning} />
      <Text variant="bodySmall" style={{ flex: 1 }}>{children}</Text>
    </View>
  );
}

export const Loading = ({ text }) => (
  <View style={{ alignItems: 'center', gap: 12, padding: 32 }}>
    <ActivityIndicator />
    {text ? <Text>{text}</Text> : null}
  </View>
);

export function Initials({ text, size = 44 }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.colors.primaryContainer, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: theme.colors.onPrimaryContainer, fontWeight: 'bold', fontSize: size * 0.36 }}>{text}</Text>
    </View>
  );
}

export function AppLogo({ size = 88 }) {
  return (
    <Image
      source={require('../../assets/logo.png')} accessibilityLabel="Aerosentry"
      style={{ alignSelf: 'center', width: size, height: size }} resizeMode="contain"
    />
  );
}

// The top of the Overview: the app's mark, the property and one line about its state.
export function PropertyHeader({ subtitle }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 }}>
      <AppLogo size={48} />
      <View style={{ flex: 1 }}>
        <Text variant="titleLarge">Aerosentry</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{subtitle}</Text>
      </View>
    </View>
  );
}

export function NoticeCard({ title, message }) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.status.warningContainer, borderRadius: 12, padding: 14, gap: 4 }}>
      <Text variant="titleSmall">{title}</Text>
      <Text variant="bodySmall">{message}</Text>
    </View>
  );
}

// A big tick with a title: used when something has just succeeded.
export function ResultMessage({ title, message }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
      <Icon name="check-circle" size={72} color={theme.status.success} />
      <Text variant="headlineSmall" style={{ textAlign: 'center' }}>{title}</Text>
      <Text variant="bodyMedium" style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant }}>{message}</Text>
    </View>
  );
}

// A text button in the top bar, like "Settings" or "Add" on iOS.
export const BarButton = ({ title, onPress }) => <Button onPress={onPress}>{title}</Button>;

// The phone's own Android dialog. Resolves true when the action button is pressed.
export const confirm = ({ title, message, action, destructive }) =>
  new Promise((resolve) => {
    Alert.alert(
      title, message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: action, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
