import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { Searchbar, SegmentedButtons, Text, useTheme } from 'react-native-paper';

import { discardPictures } from '../../data/pictureFiles';
import { errorText } from '../../domain/errors';
import { initials, isAuthorized, isExpired, PersonCategories } from '../../domain/person';
import { BarButton, confirm, EmptyCard, ErrorText, Field, Footnote, Initials, ListCard, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { dateOnly, dateTime, two } from '../../ui/format';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { FaceCaptureScreen } from './FaceCaptureScreen';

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
  const [faces, setFaces] = useState(null); // the chosen face pictures [{ uri }]
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const text = (key) => (value) => setForm((old) => ({ ...old, [key]: value }));

  const capture = async () => {
    const taken = await nav.push(FaceCaptureScreen, { property: Session.property });
    if (taken) {
      discardPictures(faces);
      setFaces(taken);
      setError(null);
    }
  };
  // face pictures must not stay on the phone after this screen is left
  const kept = useRef(null);
  kept.current = faces;
  useEffect(() => () => discardPictures(kept.current), []);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = editing
        ? await services.people.edit(editing, form, Session.property)
        : await services.people.enroll(form, faces, Session.property);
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
          <SectionHeader>Face capture</SectionHeader>
          <ListCard>
            {faces ? (
              <Row icon="check-circle" title="Face captured" value="Retake" onPress={capture} />
            ) : (
              <Row icon="face-recognition" title="Capture face" onPress={capture} />
            )}
          </ListCard>
          <Footnote>One person only. Follow the instructions on the screen and move your head slowly. This does not check that a live person is in front of the camera, so enroll only people who are present and agree. The face pictures are deleted when the person is removed.</Footnote>
        </>
      ) : null}
      <ErrorText message={error} />
      {busy && !editing ? <Footnote>Saving the face. This takes a few seconds...</Footnote> : null}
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
    <Screen title="Profile" actions={<BarButton title="Edit" onPress={edit} />}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <FacePhoto person={first} />
        <Text variant="titleLarge">{person.name}</Text>
        <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>{person.category.toUpperCase()}</Text>
      </View>
      <SectionHeader>Access</SectionHeader>
      <ListCard>
        <Row
          title="Status" value={!person.isEnabled ? 'Disabled' : isExpired(person) ? 'Expired' : 'Authorized'}
          valueColor={isAuthorized(person) ? theme.status.success : theme.status.warning} dot
        />
        <Row title="Valid until" value={person.validUntil ? dateText(person.validUntil) : 'No expiry'} />
        <Row title="Enrolled" value={dateTime(person.enrolledAt)} />
      </ListCard>
      <Footnote>Recognised by face on every camera at this property.</Footnote>
      <SectionHeader>Contact</SectionHeader>
      <ListCard>
        <Row title="Phone" value={person.phone || '—'} />
        <Row title="Note" subtitle={person.note || '—'} />
      </ListCard>
      <ErrorText message={error} />
      <SecondaryButton title={person.isEnabled ? 'Disable access' : 'Enable access'} onPress={() => toggle(!person.isEnabled)} />
      <SecondaryButton title="Remove person" icon="delete-outline" destructive onPress={remove} />
    </Screen>
  );
}

// The face picture of the profile. It is fetched with the login token, never linked.
function FacePhoto({ person }) {
  const [uri, setUri] = useState(null);

  useEffect(() => {
    let left = false;
    const angle = person.photoAngles.includes('Front') ? 'Front' : [...person.photoAngles].sort()[0];
    if (angle) services.people.photo(person, angle, Session.property).then((picture) => { if (!left) setUri(picture.uri); }).catch(() => {});
    return () => { left = true; };
  }, [person]);

  if (!uri) return <Initials text={initials(person.name)} size={88} />;
  return <Image source={{ uri }} style={{ width: 120, height: 120, borderRadius: 60 }} resizeMode="cover" accessibilityLabel={`Face of ${person.name}`} />;
}
