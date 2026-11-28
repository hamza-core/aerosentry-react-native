import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useTheme } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { errorText } from '../../domain/errors';
import { confirm, EmptyCard, ErrorText, Footnote, Icon, ListCard, Row, Screen } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { PropertyFormScreen } from '../onboarding/PropertyFormScreen';
import { services, Session } from '../session';

// All properties of this person: switch, add (admin), edit (admin), delete (admin).
export function PropertiesScreen() {
  const nav = useNav();
  const theme = useTheme();
  const [list, setList] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setList(await services.properties.properties(Session.user));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!Session.user) return null;
  const admin = isAdmin(Session.user);

  const select = async (property) => {
    await services.properties.select(property, Session.user);
    Session.property = property;
    nav.popToRoot();
    Session.refresh();
  };

  const add = async () => {
    if (await nav.push(PropertyFormScreen, { title: 'Add property' })) {
      nav.popToRoot();
      Session.refresh();
    }
  };

  const remove = async (property) => {
    if (!(await confirm({ title: `Delete ${property.name}?`, message: 'The property, its cameras, walls and alerts will be removed.', action: 'Delete', destructive: true }))) return;
    try {
      await services.properties.delete(property, Session.user);
      Session.property = await services.properties.currentProperty(Session.user);
      if (!Session.property) nav.popToRoot();
      Session.refresh();
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const options = (property) =>
    Alert.alert(property.name, undefined, [
      { text: 'Delete', style: 'destructive', onPress: () => remove(property) },
      { text: 'Edit', onPress: async () => { await nav.push(PropertyFormScreen, { editing: property }); load(); } },
      { text: 'Cancel', style: 'cancel' },
    ], { cancelable: true });

  return (
    <Screen title="Properties" onRefresh={load} fab={admin ? { label: 'Add Property', onPress: add } : undefined}>
      <ErrorText message={error} />
      {loaded && list.length === 0 ? <EmptyCard title="No properties" message="Nothing here yet." /> : null}
      {list.length > 0 ? (
        <ListCard>
          {list.map((p) => (
            <Row
              key={p.id}
              icon="home-city-outline"
              title={p.name}
              subtitle={p.address || undefined}
              right={p.id === Session.property?.id ? <Icon name="check-circle" color={theme.colors.primary} /> : undefined}
              onPress={() => select(p)}
              onLongPress={admin ? () => options(p) : undefined}
            />
          ))}
        </ListCard>
      ) : null}
      {admin ? <Footnote>Tap a property to switch to it. Press and hold to edit or delete it.</Footnote> : null}
    </Screen>
  );
}
