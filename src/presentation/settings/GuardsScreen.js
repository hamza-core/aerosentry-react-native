import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Chip, Switch, useTheme } from 'react-native-paper';

import { errorText } from '../../domain/errors';
import { initials } from '../../domain/person';
import { confirm, EmptyCard, ErrorText, Field, Footnote, Initials, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';

// Guard management: add a guard, choose which properties each guard sees, suspend or re-activate, remove.
export function GuardsScreen() {
  const nav = useNav();
  const theme = useTheme();
  const [data, setData] = useState(null); // { guards, properties, assignments }
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const guards = await services.guards.guards(Session.user);
      const properties = await services.properties.properties(Session.user);
      const assignments = await services.guards.assignments(properties);
      setData({ guards, properties, assignments });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (screen, props) => {
    await nav.push(screen, props);
    await load();
  };

  return (
    <Screen
      title="Guard management"
      onRefresh={load}
      fab={data ? { label: 'Add Guard', icon: 'account-plus', onPress: () => open(AddGuardScreen, { properties: data.properties }) } : undefined}
    >
      <ErrorText message={error} />
      {!data && !error ? <Loading /> : null}
      {data && data.guards.length === 0 ? <EmptyCard icon="shield-account-outline" title="No guards yet" message="Add a guard so they can sign in and respond to incidents." /> : null}
      {data && data.guards.length > 0 ? (
        <ListCard>
          {data.guards.map((g) => {
            const count = data.assignments[g.id]?.length ?? 0;
            return (
              <Row
                key={g.id}
                left={<Initials text={initials(g.name)} />}
                title={g.name}
                subtitle={`${g.email}\nSees ${count} of ${data.properties.length} ${data.properties.length === 1 ? 'property' : 'properties'}`}
                value={g.isSuspended ? 'Suspended' : 'Active'}
                valueColor={g.isSuspended ? theme.status.warning : theme.status.success}
                onPress={() => open(GuardDetailScreen, { guard: g, properties: data.properties, assigned: data.assignments[g.id] ?? [] })}
              />
            );
          })}
        </ListCard>
      ) : null}
      <Footnote>A suspended guard is signed out at once. A guard sees only the properties you choose, never their address, and cannot change anything.</Footnote>
    </Screen>
  );
}

function GuardDetailScreen({ guard: first, properties, assigned: firstAssigned }) {
  const nav = useNav();
  const theme = useTheme();
  const [guard, setGuard] = useState(first);
  const [assigned, setAssigned] = useState(firstAssigned);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (work, done) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      done();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  const toggleProperty = (id, value) =>
    run(() => services.guards.setAssigned(guard.id, id, value),
      () => setAssigned((old) => (value ? [...old, id] : old.filter((x) => x !== id))));

  const toggleStatus = async () => {
    const suspend = !guard.isSuspended;
    const ok = await confirm({
      title: `${suspend ? 'Suspend' : 'Re-activate'} ${guard.name}?`,
      message: suspend ? 'They are signed out and cannot sign in until re-activated.' : 'They will be able to sign in again.',
      action: suspend ? 'Suspend' : 'Re-activate',
      destructive: suspend,
    });
    if (ok) await run(() => services.guards.setSuspended(suspend, guard.id), () => setGuard({ ...guard, isSuspended: suspend }));
  };

  const remove = async () => {
    if (await confirm({ title: `Remove ${guard.name}?`, message: 'Their account is deleted and any open session is closed.', action: 'Remove', destructive: true })) {
      await run(() => services.guards.remove(guard.id), () => nav.pop());
    }
  };

  return (
    <Screen title={guard.name}>
      <ListCard>
        <Row title="Email" value={guard.email} />
        <Row title="Status" value={guard.isSuspended ? 'Suspended' : 'Active'} valueColor={guard.isSuspended ? theme.status.warning : theme.status.success} dot />
      </ListCard>
      <SectionHeader>Can see these properties</SectionHeader>
      <ListCard>
        {properties.map((p) => (
          <Row
            key={p.id}
            title={p.name}
            right={<View><Switch value={assigned.includes(p.id)} disabled={busy} onValueChange={(v) => toggleProperty(p.id, v)} /></View>}
          />
        ))}
      </ListCard>
      <ErrorText message={error} />
      <SecondaryButton title={guard.isSuspended ? 'Re-activate Guard' : 'Suspend Guard'} icon={guard.isSuspended ? 'account-check' : 'account-off'} disabled={busy} onPress={toggleStatus} />
      <SecondaryButton title="Remove Guard" icon="delete-outline" destructive disabled={busy} onPress={remove} />
    </Screen>
  );
}

function AddGuardScreen({ properties }) {
  const nav = useNav();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [chosen, setChosen] = useState(() => properties.map((p) => p.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await services.guards.add(name, email, password, Session.user, phone, chosen);
      nav.pop(true);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen title="Add guard">
      <Field label="Name" value={name} onChangeText={setName} icon="account-outline" />
      <Field label="Email" value={email} onChangeText={setEmail} keyboard="email-address" icon="email-outline" />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboard="phone-pad" icon="phone-outline" />
      <Field label="Password (8 or more)" value={password} onChangeText={setPassword} secure icon="lock-outline" />
      <SectionHeader>Can see these properties</SectionHeader>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {properties.map((p) => {
          const on = chosen.includes(p.id);
          return (
            <Chip key={p.id} selected={on} showSelectedCheck mode={on ? 'flat' : 'outlined'} onPress={() => setChosen(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}>
              {p.name}
            </Chip>
          );
        })}
      </View>
      <Footnote>The guard signs in with this email and password.</Footnote>
      <ErrorText message={error} />
      <PrimaryButton title="Add Guard" loading={busy} onPress={save} />
    </Screen>
  );
}
