import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Chip, Switch, useTheme } from 'react-native-paper';

import { errorText } from '../../domain/errors';
import { confirm, EmptyCard, ErrorText, Field, Footnote, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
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

  const admin = Session.user;
  return (
    <Screen title="Guard Management" onRefresh={load}>
      <SectionHeader>Security administrators</SectionHeader>
      <ListCard><Row title={admin?.name ?? ''} subtitle={admin?.email} value="Administrator" /></ListCard>
      <Footnote>Administrators configure the system. Guards monitor and close incidents.</Footnote>
      <ErrorText message={error} />
      {!data && !error ? <Loading /> : null}
      <SectionHeader>{`Guards · ${data?.guards.length ?? 0}`}</SectionHeader>
      {data && data.guards.length === 0 ? <EmptyCard icon="shield-account-outline" title="No guards yet" message="Add a guard below so they can sign in." /> : null}
      {data && data.guards.length > 0 ? (
        <ListCard>
          {data.guards.map((g) => {
            const count = data.assignments[g.id]?.length ?? 0;
            return (
              <Row
                key={g.id}
                title={g.name}
                subtitle={`${g.email}\nSees ${count} of ${data.properties.length} ${data.properties.length === 1 ? 'property' : 'properties'}`}
                value={g.isSuspended ? 'Suspended' : 'Active'}
                valueColor={g.isSuspended ? theme.status.warning : theme.status.success}
                dot
                onPress={() => open(GuardDetailScreen, { guard: g, properties: data.properties, assigned: data.assignments[g.id] ?? [] })}
              />
            );
          })}
        </ListCard>
      ) : null}
      {data ? <AddGuardForm key={data.properties.map((p) => p.id).join()} properties={data.properties} onAdded={load} /> : null}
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
      <SectionHeader>Account</SectionHeader>
      <ListCard>
        <Row title="Name" value={guard.name} />
        <Row title="Email" value={guard.email} />
        <Row title="Role" value="Guard" />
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
      <SectionHeader>Access</SectionHeader>
      <SecondaryButton title={guard.isSuspended ? 'Re-activate Guard' : 'Suspend Guard'} icon={guard.isSuspended ? 'account-check' : 'account-off'} disabled={busy} onPress={toggleStatus} />
      <SecondaryButton title="Remove Guard" icon="delete-outline" destructive disabled={busy} onPress={remove} />
      <Footnote>Suspended guards cannot sign in. Their history stays in incident logs.</Footnote>
    </Screen>
  );
}

function AddGuardForm({ properties, onAdded }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [chosen, setChosen] = useState(() => properties.map((p) => p.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await services.guards.add(name, email, password, Session.user, '', chosen);
      setName('');
      setEmail('');
      setPassword('');
      await onAdded();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  return (
    <>
      <SectionHeader>Add a guard</SectionHeader>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Full name" />
      <Field label="Email" value={email} onChangeText={setEmail} keyboard="email-address" placeholder="guard@company.com" />
      <Field label="Password" value={password} onChangeText={setPassword} secure placeholder="At least 8 characters" />
      {properties.length > 1 ? (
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
      ) : null}
      <Footnote>Type the password the guard will sign in with.{properties.length > 1 ? ' Choose the properties they can see.' : ' They get access to your property.'}</Footnote>
      <ErrorText message={error} />
      <PrimaryButton title="Add Guard" loading={busy} disabled={!name || !email || !password} onPress={save} />
    </>
  );
}
