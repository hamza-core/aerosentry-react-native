import { useState } from 'react';
import * as Location from 'expo-location';

import { errorText } from '../../domain/errors';
import { confirm, ErrorText, Field, Footnote, PrimaryButton, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';

// One form for adding AND editing a property. When `editing` is given the form is pre-filled and saves changes.
// `canDelete`: the form also offers Delete, and closes with 'deleted'.
export function PropertyFormScreen({ editing, title, canDelete }) {
  const nav = useNav();
  const [name, setName] = useState(editing?.name ?? '');
  const [address, setAddress] = useState(editing?.address ?? '');
  const [latitude, setLatitude] = useState(editing?.latitude != null ? String(editing.latitude) : '');
  const [longitude, setLongitude] = useState(editing?.longitude != null ? String(editing.longitude) : '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // The phone's own GPS. It needs no internet, but indoors it can take a while or fail.
  const useMyLocation = async () => {
    setLocating(true);
    setError(null);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) throw new Error('Location access is not allowed.');
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 15000)),
      ]);
      setLatitude(position.coords.latitude.toFixed(6));
      setLongitude(position.coords.longitude.toFixed(6));
    } catch {
      setError('Your location is not available. Allow location access and try outdoors, or type the coordinates.');
    }
    setLocating(false);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      let saved;
      if (editing) {
        saved = await services.properties.update(editing, name, address, latitude, longitude, Session.user, note);
        if (Session.property?.id === saved.id) Session.property = saved;
      } else {
        saved = await Session.registerProperty(name, address, latitude, longitude, note);
      }
      nav.pop(saved);
      Session.refresh();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${editing.name}?`, message: 'The property, its cameras, walls and alerts will be removed.', action: 'Delete', destructive: true }))) return;
    setError(null);
    try {
      await services.properties.delete(editing, Session.user);
      nav.pop('deleted');
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Screen title={title ?? (editing ? 'Edit property' : 'Property details')}>
      <SectionHeader>Property</SectionHeader>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Head Office" icon="home-city-outline" />
      <Field label="Address" value={address} onChangeText={setAddress} placeholder="Street, city" icon="map-marker-outline" />
      <SectionHeader>Location</SectionHeader>
      <Field label="Latitude" value={latitude} onChangeText={setLatitude} keyboard="numbers-and-punctuation" placeholder="-90 to 90" icon="latitude" />
      <Field label="Longitude" value={longitude} onChangeText={setLongitude} keyboard="numbers-and-punctuation" placeholder="-180 to 180" icon="longitude" />
      <SecondaryButton title={locating ? 'Finding you...' : 'Use My Location'} icon="crosshairs-gps" disabled={locating} onPress={useMyLocation} />
      <Footnote>The location is used by the drone later. Stand at the property and use your location, or type the coordinates. (There is no map, because map pictures need the internet.)</Footnote>
      <Field label="Note (optional)" value={note} onChangeText={setNote} multiline icon="note-text-outline" />
      <ErrorText message={error} />
      <PrimaryButton title={editing ? 'Save Changes' : 'Register and Continue'} loading={busy} onPress={save} />
      {editing && canDelete ? <SecondaryButton title="Delete Property" icon="delete-outline" destructive onPress={remove} /> : null}
    </Screen>
  );
}
