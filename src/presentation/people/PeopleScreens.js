import { useCallback, useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Searchbar, SegmentedButtons, Switch, Text, useTheme } from 'react-native-paper';

import { errorText } from '../../domain/errors';
import { initials, isAuthorized, isExpired, PersonCategories } from '../../domain/person';
import { confirm, EmptyCard, ErrorText, Field, Footnote, Initials, ListCard, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { dateOnly, dateTime, two } from '../../ui/format';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { LivenessScreen } from './LivenessScreen';

// "valid until" is stored as the end of the last day: show the last day itself
const lastDay = (endOfDay) => new Date(endOfDay.getFullYear(), endOfDay.getMonth(), endOfDay.getDate() - 1);
const dateText = (endOfDay) => {
  if (!endOfDay) return '';
  const d = lastDay(endOfDay);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const statusText = (p) => {
  if (!p.isEnabled) return 'Access disabled';
  if (isExpired(p)) return 'Expired';
  return p.validUntil ? `Authorized until ${dateOnly(lastDay(p.validUntil))}` : 'Authorized';
};

// Authorized people: faces that are NOT treated as intruders. Admin only (faces are biometric data).
export function PeopleScreen() {
  const nav = useNav();
  const [people, setPeople] = useState([]);
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setPeople(await services.people.people(Session.property));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (screen, props) => {
    await nav.push(screen, props);
    await load();
  };

  return (
    <Screen title="Authorized people" onRefresh={load} fab={{ label: 'Enroll Person', icon: 'face-recognition', onPress: () => open(EnrollPersonScreen) }}>
      <Footnote>Not treated as intruders: a person at a wall who is recognised here is marked in the alert, and a guard confirms it. Faces are private: only you can see this list.</Footnote>
      <ErrorText message={error} />
      {loaded && people.length === 0 && !error ? <EmptyCard icon="account-check-outline" title="No authorized people yet" message="Enroll the people who are allowed at the wall." /> : null}
      {people.length > 0 ? <Searchbar placeholder="Search people" value={query} onChangeText={setQuery} /> : null}
      {PersonCategories.map((category) => {
        const wanted = query.trim().toLowerCase();
        const group = people.filter((p) => p.category === category && `${p.name} ${p.category} ${statusText(p)}`.toLowerCase().includes(wanted));
        if (group.length === 0) return null;
        return (
          <View key={category} style={{ gap: 12 }}>
            <SectionHeader>{category}s</SectionHeader>
            <ListCard>
              {group.map((p) => (
                <Row key={p.id} left={<Initials text={initials(p.name)} />} title={p.name} subtitle={statusText(p)} onPress={() => open(PersonProfileScreen, { person: p })} />
              ))}
            </ListCard>
          </View>
        );
      })}
    </Screen>
  );
}

// Enroll a new person, or edit the details of one (editing does not change the face).
function EnrollPersonScreen({ editing }) {
  const nav = useNav();
  const theme = useTheme();
  const [form, setForm] = useState({
    name: editing?.name ?? '',
    phone: editing?.phone ?? '',
    category: editing?.category ?? PersonCategories[0],
    validUntil: dateText(editing?.validUntil),
    note: editing?.note ?? '',
  });
  const [video, setVideo] = useState(null); // { uri }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const text = (key) => (value) => setForm((old) => ({ ...old, [key]: value }));

  const record = async () => {
    const recorded = await nav.push(LivenessScreen);
    if (recorded) {
      setVideo(recorded);
      setError(null);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = editing
        ? await services.people.edit(editing, form, Session.property)
        : await services.people.enroll(form, video, Session.property);
      nav.pop(saved);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen title={editing ? 'Edit person' : 'Enroll person'}>
      <SectionHeader>Details</SectionHeader>
      <Field label="Name" value={form.name} onChangeText={text('name')} icon="account-outline" />
      <Field label="Phone (optional)" value={form.phone} onChangeText={text('phone')} keyboard="phone-pad" icon="phone-outline" />
      <SegmentedButtons value={form.category} onValueChange={text('category')} buttons={PersonCategories.map((c) => ({ value: c, label: c }))} />
      <Field label="Valid until (optional)" value={form.validUntil} onChangeText={text('validUntil')} keyboard="numbers-and-punctuation" placeholder="dd/mm/yyyy" icon="calendar-outline" />
      <Field label="Note (optional)" value={form.note} onChangeText={text('note')} multiline icon="note-text-outline" />
      {!editing ? (
        <>
          <SectionHeader>Face verification</SectionHeader>
          <ListCard>
            {video ? (
              <Row icon="check-circle" title="Liveness video recorded" subtitle="Tap to record it again" onPress={record} />
            ) : (
              <Row icon="video-outline" title="Record liveness video" subtitle="About 16 seconds, front camera" onPress={record} />
            )}
          </ListCard>
          <Footnote>The phone tells you what to do: look straight, turn your head left, turn right, tilt it up, then down. The server then picks the sharpest picture of each angle and learns the face from them. Use good light, hold the phone at arm's length and keep only one face in view.</Footnote>
        </>
      ) : null}
      <ErrorText message={error} />
      {busy && !editing ? <Footnote>Sending the video and analysing it. This takes a few seconds...</Footnote> : null}
      <PrimaryButton title={editing ? 'Save Changes' : 'Enroll'} loading={busy} onPress={save} />
      {busy ? <View style={{ height: 4, backgroundColor: theme.colors.background }} /> : null}
    </Screen>
  );
}

function PersonProfileScreen({ person: first }) {
  const nav = useNav();
  const theme = useTheme();
  const [person, setPerson] = useState(first);
  const [error, setError] = useState(null);

  const toggle = async (enabled) => {
    setError(null);
    try {
      setPerson(await services.people.setEnabled(enabled, person, Session.property));
    } catch (e) {
      setError(errorText(e));
    }
  };

  const edit = async () => {
    const saved = await nav.push(EnrollPersonScreen, { editing: person });
    if (saved) setPerson(saved);
  };

  const remove = async () => {
    if (!(await confirm({ title: `Remove ${person.name}?`, message: 'Their photos and face data are deleted for good. They will be treated as an unknown person.', action: 'Remove', destructive: true }))) return;
    try {
      await services.people.delete(person, Session.property);
      nav.pop();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Screen title={person.name}>
      <View style={{ alignItems: 'center' }}><Initials text={initials(person.name)} size={88} /></View>
      <FacePhotos person={first} />
      <ListCard>
        <Row
          title="Status" value={!person.isEnabled ? 'Access disabled' : isExpired(person) ? 'Expired' : 'Authorized'}
          valueColor={isAuthorized(person) ? theme.status.success : theme.status.warning} dot
        />
        <Row title="Category" value={person.category} />
        {person.phone ? <Row title="Phone" value={person.phone} /> : null}
        <Row title="Valid until" value={person.validUntil ? dateText(person.validUntil) : 'No expiry'} />
        <Row title="Enrolled" value={dateTime(person.enrolledAt)} />
        {person.note ? <Row title="Note" value={person.note} /> : null}
      </ListCard>
      <ListCard>
        <Row title="Access allowed" right={<View><Switch value={person.isEnabled} onValueChange={toggle} /></View>} />
      </ListCard>
      <ErrorText message={error} />
      <SecondaryButton title="Edit Details" icon="pencil-outline" onPress={edit} />
      <SecondaryButton title="Remove Person" icon="delete-outline" destructive onPress={remove} />
    </Screen>
  );
}

// The pictures the face profile was built from. They are fetched with the login token, never linked.
function FacePhotos({ person }) {
  const [photos, setPhotos] = useState([]);

  useEffect(() => {
    let left = false;
    Promise.all(person.photoAngles.map((angle) =>
      services.people.photo(person, angle, Session.property).then((picture) => ({ angle, uri: picture.uri })).catch(() => null)))
      .then((list) => { if (!left) setPhotos(list.filter(Boolean)); });
    return () => { left = true; };
  }, [person]);

  if (photos.length === 0) return null;
  return (
    <>
      <SectionHeader>Face photos</SectionHeader>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {photos.map((photo) => (
          <View key={photo.angle} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 12 }} resizeMode="cover" />
            <Text variant="labelMedium">{photo.angle}</Text>
          </View>
        ))}
      </View>
    </>
  );
}
