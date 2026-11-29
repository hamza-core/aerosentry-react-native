import { useState } from 'react';

import { formFor } from '../../domain/camera';
import { errorText } from '../../domain/errors';
import { ErrorText, Field, Footnote, PrimaryButton, Screen, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';

// The edit form. The kind of camera cannot be changed; add a new camera for that. Closes with the saved camera.
export function EditCameraScreen({ camera, usedByWall }) {
  const nav = useNav();
  const [form, setForm] = useState(() => formFor(camera));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const text = (key) => (value) => setForm((old) => ({ ...old, [key]: value }));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      nav.pop(await services.cameras.update(camera, form, Session.property));
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  };

  return (
    <Screen title="Edit Camera">
      <SectionHeader>Device</SectionHeader>
      <Field label="Name" value={form.name} onChangeText={text('name')} />
      {camera.source === 'rtsp' ? (
        <Field label="URL" value={form.rtspUrl} onChangeText={text('rtspUrl')} keyboard="url" />
      ) : (
        <>
          <Field label="IP address" value={form.ipAddress} onChangeText={text('ipAddress')} keyboard="numeric" />
          <Field label="Port" value={form.port} onChangeText={text('port')} keyboard="numeric" />
        </>
      )}
      {camera.source === 'mobileApp' ? <Field label="Stream path" value={form.streamPath} onChangeText={text('streamPath')} /> : null}
      {usedByWall ? <Footnote>A wall is drawn on this camera&apos;s picture. If the new address shows a different view, draw the wall and its cells again.</Footnote> : null}
      <SectionHeader>Credentials</SectionHeader>
      <Field label="Username" value={form.username} onChangeText={text('username')} placeholder="Optional" />
      <Field label="Password" value={form.password} onChangeText={text('password')} placeholder="Type again if saved" secure />
      <Footnote>A saved password is never shown. If this camera has one, type it again when you save.</Footnote>
      <ErrorText message={error} />
      <PrimaryButton title="Save Changes" loading={saving} onPress={save} />
    </Screen>
  );
}
