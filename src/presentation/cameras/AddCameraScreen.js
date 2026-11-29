import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ActivityIndicator, SegmentedButtons, Text, useTheme } from 'react-native-paper';

import { usesRtspPath, cameraAddress, CameraSources, MobileCameraApps } from '../../domain/camera';
import { errorText } from '../../domain/errors';
import { Chips, ErrorText, Field, Footnote, Icon, ListCard, PrimaryButton, ResultMessage, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { LiveVideo } from './LiveVideo';

// Adding a camera, in the same steps as the iOS app:
//   choose source -> form -> stream test -> camera saved.
// Each step closes with how the flow ended: 'done', or 'wall' (go on to create a wall). Going back returns nothing, so
// the person stays on the earlier step.

// Step 1: a phone, or CCTV?
export function AddCameraScreen() {
  const nav = useNav();
  const choose = async (source) => {
    const result = await nav.push(CameraFormScreen, { source });
    if (result) nav.pop(result);
  };
  return (
    <Screen title="Add Camera">
      <SectionHeader>Choose source</SectionHeader>
      <ListCard>
        <Row title="Mobile camera" subtitle="Phone streaming over Wi-Fi" onPress={() => choose('mobileApp')} />
        <Row title="CCTV / NVR / IP camera" subtitle="Discover or enter stream details" onPress={() => choose('onvif')} />
      </ListCard>
      <Footnote>Both source types converge into the same stream test and camera list.</Footnote>
    </Screen>
  );
}

// Step 2: the details. The CCTV form can switch between ONVIF and a direct RTSP address.
function CameraFormScreen({ source: chosen }) {
  const nav = useNav();
  const mobile = chosen === 'mobileApp';
  const [form, setForm] = useState({
    source: chosen, appName: MobileCameraApps[0].title, name: '', ipAddress: '',
    port: mobile ? String(MobileCameraApps[0].port) : '80', streamPath: '/video', rtspUrl: '', username: '', password: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const text = (key) => (value) => setForm((old) => ({ ...old, [key]: value }));
  const onvif = form.source === 'onvif';
  const app = MobileCameraApps.find((a) => a.title === form.appName);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const camera = await services.cameras.prepare(form, Session.property);
      setBusy(false);
      const result = await nav.push(StreamTestScreen, { camera });
      if (result) nav.pop(result);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen title={mobile ? 'Mobile Camera' : 'CCTV / NVR'}>
      {!mobile ? (
        <SegmentedButtons
          value={form.source}
          onValueChange={(source) => { setForm((old) => ({ ...old, source })); setError(null); }}
          buttons={[{ value: 'onvif', label: 'ONVIF' }, { value: 'rtsp', label: 'RTSP URL' }]}
        />
      ) : null}
      {mobile ? (
        <>
          <SectionHeader>Camera app</SectionHeader>
          <Chips
            options={MobileCameraApps.map((a) => ({ value: a.title, label: a.title }))}
            value={form.appName}
            onChange={(title) => {
              const next = MobileCameraApps.find((a) => a.title === title);
              setForm((old) => ({ ...old, appName: title, port: String(next.port), streamPath: next.path }));
            }}
          />
          <Footnote>{app.hint}</Footnote>
        </>
      ) : null}
      <SectionHeader>{onvif ? 'ONVIF device' : 'Device'}</SectionHeader>
      <Field label="Name" value={form.name} onChangeText={text('name')} placeholder={mobile ? 'Parking Wall - Mobile 01' : 'Parking Wall - Gate CCTV'} />
      {form.source !== 'rtsp' ? (
        <>
          <Field label="IP address" value={form.ipAddress} onChangeText={text('ipAddress')} keyboard="numeric" placeholder={mobile ? '192.168.1.50' : '192.168.1.20'} />
          <Field label={onvif ? 'ONVIF port' : 'Port'} value={form.port} onChangeText={text('port')} keyboard="numeric" />
        </>
      ) : null}
      {mobile ? (
        <>
          <Field label="Stream path" value={form.streamPath} onChangeText={text('streamPath')} placeholder="/video" />
          <Footnote>{`Stream URL: http://${form.ipAddress || '192.168.1.50'}:${form.port || '8080'}${form.streamPath}`}</Footnote>
          <Footnote>For detection use /h264.sdp, so the media server and the camera worker can read the phone. A phone app serves only one kind of stream at a time.</Footnote>
        </>
      ) : null}
      {onvif ? (
        <>
          <ListCard><Row title="Profile" value="Main stream" /></ListCard>
          <Footnote>ONVIF discovers the stream address, codec and resolution from the device.</Footnote>
        </>
      ) : null}
      {form.source === 'rtsp' ? (
        <>
          <SectionHeader>Stream URL</SectionHeader>
          <Field label="URL" value={form.rtspUrl} onChangeText={text('rtspUrl')} keyboard="url" placeholder="rtsp://192.168.1.20:554/stream1" />
          <Footnote>Paste the full RTSP address from the camera or NVR.</Footnote>
        </>
      ) : null}
      <ErrorText message={error} />
      <SectionHeader>Credentials</SectionHeader>
      <Field label="Username" value={form.username} onChangeText={text('username')} placeholder={onvif ? 'Required' : 'Optional'} />
      <Field label="Password" value={form.password} onChangeText={text('password')} placeholder={onvif ? 'Required' : 'Optional'} secure />
      <Footnote>{onvif ? 'Required. ONVIF cameras need a device user.' : 'Optional. Stored on the server; it is never sent back to the apps.'}</Footnote>
      <PrimaryButton title={onvif ? 'Connect Device' : 'Test Stream'} loading={busy} onPress={submit} />
    </Screen>
  );
}

// Step 3: one screen, three states: connecting, success, failed.
function StreamTestScreen({ camera }) {
  const nav = useNav();
  const theme = useTheme();
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const run = useRef(0); // the answer of an older try is ignored

  const test = useCallback(async () => {
    const mine = ++run.current;
    setResult(null);
    setFailure(null);
    try {
      const answer = await services.cameras.testStream(camera);
      if (mine === run.current) setResult(answer);
    } catch (e) {
      if (mine === run.current) setFailure(errorText(e));
    }
  }, [camera]);

  useEffect(() => {
    test();
    return () => { run.current++; };
  }, [test]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await services.cameras.save(camera, Session.property);
      nav.pop((await nav.push(CameraSavedScreen, { name: saved.name })) ?? 'done');
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  };

  return (
    <Screen title="Stream Test">
      {failure ? (
        <>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Icon name="wifi-off" size={48} color={theme.colors.error} />
            <Text variant="titleLarge">Camera connection failed</Text>
            <Text style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant }}>{failure}</Text>
          </View>
          <PrimaryButton title="Retry" onPress={test} />
          <SecondaryButton title="Edit Settings" onPress={() => nav.pop()} />
        </>
      ) : !result ? (
        <>
          <SectionHeader>Connecting</SectionHeader>
          <ListCard><Row title={camera.name} subtitle={cameraAddress(camera)} /></ListCard>
          <ActivityIndicator />
          <Footnote center>This usually takes a few seconds.</Footnote>
        </>
      ) : (
        <>
          <SectionHeader>Connection successful</SectionHeader>
          <ListCard>
            <Row title="Camera" value={camera.name} />
            <Row title="Address" value={cameraAddress(camera)} />
            <Row title="Resolution" value={result.resolution} />
            <Row title="Latency" value={`${result.latencyMs} ms`} />
            <Row title="Source" value={CameraSources[camera.source]} />
            {camera.appName && camera.source === 'mobileApp' ? <Row title="App" value={camera.appName} /> : null}
          </ListCard>
          {/* A camera that is not saved yet has no address on the media server, so only a direct picture can be shown. */}
          {camera.source === 'mobileApp' && !usesRtspPath(camera) ? (
            <View style={{ aspectRatio: 4 / 3, borderRadius: 16, overflow: 'hidden' }}><LiveVideo camera={camera} /></View>
          ) : null}
          <ErrorText message={error} />
          <PrimaryButton title="Save Camera" loading={saving} onPress={save} />
        </>
      )}
    </Screen>
  );
}

// The last step.
function CameraSavedScreen({ name }) {
  const nav = useNav();
  return (
    <Screen title="Camera Saved" back={false}>
      <ResultMessage title="Camera saved" message={`${name} is live and ready for you to create a wall.`} />
      <PrimaryButton title="Create Wall" onPress={() => nav.pop('wall')} />
      <SecondaryButton title="Done" onPress={() => nav.pop('done')} />
    </Screen>
  );
}
