import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { errorText } from '../../domain/errors';
import { BarButton, EmptyCard, ErrorText, Footnote, Icon, ListCard, PrimaryButton, Row, Screen, SectionHeader } from '../../ui/components';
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
  const [editing, setEditing] = useState(false);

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
    if (property.id === Session.property?.id) return;
    await services.properties.select(property, Session.user);
    Session.property = property;
    nav.popToRoot();
    Session.refresh();
  };

  const edit = async (property) => {
    const result = await nav.push(PropertyFormScreen, { editing: property, canDelete: true });
    if (result === 'deleted' && Session.property?.id === property.id) {
      Session.property = await services.properties.currentProperty(Session.user); // none left: "Add your first property"
      nav.popToRoot();
      Session.refresh();
      return;
    }
    await load();
  };

  const add = async () => {
    if (await nav.push(PropertyFormScreen, { title: 'Add property' })) {
      nav.popToRoot();
      Session.refresh();
    }
  };

  return (
    <Screen title="Properties" onRefresh={load} actions={admin ? <BarButton title={editing ? 'Done' : 'Edit'} onPress={() => setEditing(!editing)} /> : null}>
      <SectionHeader>Your properties</SectionHeader>
      <ErrorText message={error} />
      {loaded && list.length === 0 ? <EmptyCard title="No properties" message="Nothing here yet." /> : null}
      {list.length > 0 ? (
        <ListCard>
          {list.map((p) => (
            <Row
              key={p.id}
              testID={`property-${p.name}`}
              title={p.name}
              subtitle={p.address || undefined}
              right={editing ? <Icon name="pencil" size={20} color={theme.colors.primary} /> : p.id === Session.property?.id ? <Icon name="check" color={theme.colors.primary} /> : <View />}
              onPress={() => (editing ? edit(p) : select(p))}
            />
          ))}
        </ListCard>
      ) : null}
      <Footnote>Tap a property to switch to it. Each property has its own cameras, walls, laser grids and drones.</Footnote>
      {admin ? <PrimaryButton title="Add Property" onPress={add} /> : null}
    </Screen>
  );
}
