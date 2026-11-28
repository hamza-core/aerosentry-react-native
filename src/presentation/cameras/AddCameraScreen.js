import { useState } from 'react';
import { SegmentedButtons, useTheme } from 'react-native-paper';

import { MobileCameraApps } from '../../domain/camera';
import { errorText } from '../../domain/errors';
import { Chips, ErrorText, Field, Footnote, ListCard, PrimaryButton, Row, Screen, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';

const blank = {
  source: 'mobileApp', appName: MobileCameraApps[0].title, name: '', ipAddress: '', port: '8080', streamPath: '/video',
  rtspUrl: '', username: '', password: '',
};

// Add a camera: fill the form, test the connection from this phone, then save.
export function AddCameraScreen() {
  const nav = useNav();
  const theme = useTheme();
  const [form, setForm] = useState(blank);
  const [tested, setTested] = useState(null); // { camera, result } of the camera that passed the test
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // any edit means the old test no longer counts
  const change = (values) => {
    setForm((old) => ({ ...old, ...values }));
    setTested(null);
  };
  const text = (key) => (value) => change({ [key]: value });

  const test = async () => {
    setBusy(true);
    setError(null);
    setTested(null);
    try {
      const camera = await services.cameras.prepare(form, Session.property);
      setTested({ camera, result: await services.cameras.testStream(camera) });
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      nav.pop(await services.cameras.save(tested.camera, Session.property));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const mobile = form.source === 'mobileApp';
  const app = MobileCameraApps.find((a) => a.title === form.appName);

  return (
    <Screen title="Add camera">
      <SectionHeader>Camera type</SectionHeader>
      <SegmentedButtons
        value={form.source}
        onValueChange={(source) => change({ source, port: source === 'onvif' ? '80' : '8080' })}
        buttons={[{ value: 'mobileApp', label: 'Phone' }, { value: 'rtsp', label: 'RTSP' }, { value: 'onvif', label: 'ONVIF' }]}
      />
      {mobile ? (
        <>
          <SectionHeader>Phone app</SectionHeader>
          <Chips
            options={MobileCameraApps.map((a) => ({ value: a.title, label: a.title }))}
            value={form.appName}
            onChange={(title) => {
              const next = MobileCameraApps.find((a) => a.title === title);
              change({ appName: title, port: String(next.port), streamPath: next.path });
            }}
          />
          <Footnote>{app.hint}</Footnote>
        </>
      ) : null}
      <SectionHeader>Camera</SectionHeader>
      <Field label="Name" value={form.name} onChangeText={text('name')} placeholder="Front gate" />
      {form.source === 'rtsp' ? (
        <Field label="RTSP URL" value={form.rtspUrl} onChangeText={text('rtspUrl')} keyboard="url" placeholder="rtsp://192.168.1.20:554/stream1" />
      ) : (
        <>
          <Field label="IP address" value={form.ipAddress} onChangeText={text('ipAddress')} keyboard="numeric" placeholder="192.168.1.50" />
          <Field label="Port" value={form.port} onChangeText={text('port')} keyboard="numeric" />
          {mobile ? <Field label="Stream path" value={form.streamPath} onChangeText={text('streamPath')} placeholder="/video" /> : null}
        </>
      )}
      <Field label="Username (optional)" value={form.username} onChangeText={text('username')} />
      <Field label="Password (optional)" value={form.password} onChangeText={text('password')} secure />
      {mobile ? (
        <Footnote>Use /video for a picture stream this phone can test, or /h264.sdp so the media server and the detection worker can read the camera (the phone app serves only one kind at a time).</Footnote>
      ) : null}
      {tested ? (
        <ListCard>
          <Row icon="check-circle-outline" title="Connected" valueColor={theme.status.success} />
          <Row title="Picture" value={tested.result.resolution} />
          <Row title="Delay" value={`${tested.result.latencyMs} ms`} />
        </ListCard>
      ) : null}
      <ErrorText message={error} />
      {tested ? (
        <PrimaryButton title="Save Camera" icon="content-save-outline" loading={busy} onPress={save} />
      ) : (
        <PrimaryButton title="Test Stream" icon="lan-connect" loading={busy} onPress={test} />
      )}
    </Screen>
  );
}
