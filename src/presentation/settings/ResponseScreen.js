import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Switch, Text, useTheme } from 'react-native-paper';

import { LocalSettings } from '../../data/localSettings';
import { isAdmin } from '../../domain/auth';
import { errorText } from '../../domain/errors';
import { defaultThreshold, responseThresholds, setupStatus } from '../../domain/setup';
import { Chips, confirm, ErrorText, Footnote, ListCard, Loading, PrimaryButton, Row, Screen, SectionHeader } from '../../ui/components';
import { services, Session } from '../session';

// Automatic response. With no drone yet, switching it ON makes the system start WATCHING every wall: the intrusion
// model looks at the camera pictures, and a person at a wall raises an alert. The worker must be running to send
// the pictures. The confidence is how sure the model must be before it raises an alarm.
export function ResponseScreen() {
  const theme = useTheme();
  const [data, setData] = useState(null); // { walls, status }
  const [model, setModel] = useState(null); // the ML service: { available, device, message }
  const [threshold, setThreshold] = useState(defaultThreshold);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const property = Session.property;
      const cameras = await services.cameras.cameras(property);
      const walls = await services.perimeter.walls(property);
      const grids = await services.perimeter.grids(property);
      setData({ walls, status: setupStatus({ cameras, walls, grids }) });
    } catch (e) {
      setError(errorText(e));
    }
    try {
      setModel(await services.response.modelStatus());
    } catch (e) {
      setModel({ available: false, message: errorText(e) });
    }
  }, []);

  useEffect(() => {
    load();
    LocalSettings.responseThreshold(Session.property.id, defaultThreshold).then(setThreshold);
  }, [load]);

  const apply = async (turnOn, percent) => {
    setBusy(true);
    setError(null);
    try {
      if (turnOn) await services.response.activate(data.status, percent, Session.property);
      else await services.response.deactivate(Session.property);
      await LocalSettings.saveResponseThreshold(Session.property.id, percent);
      setThreshold(percent);
    } catch (e) {
      setError(errorText(e));
    }
    await load();
    setBusy(false);
  };

  if (!data) {
    return <Screen title="Automatic Response">{error ? <ErrorText message={error} /> : <Loading />}</Screen>;
  }
  const admin = isAdmin(Session.user);
  const on = data.status.done.automaticResponse;
  const missing = data.status.missingForResponse;

  // Turning it on asks first; the switch moves once it is activated.
  const askToActivate = async () => {
    const ok = await confirm({
      title: 'Activate Automatic Response?',
      message: 'Every wall will be watched. A person climbing a watched wall raises an alert. No drone is connected, so none is sent.',
      action: 'Activate',
    });
    if (ok) await apply(true, threshold);
  };

  return (
    <Screen title="Automatic Response" onRefresh={load}>
      <SectionHeader>Policy</SectionHeader>
      <ListCard>
        <Row
          title="Automatic response"
          right={<View><Switch testID="response-switch" value={on} disabled={busy || !admin} onValueChange={(value) => (value ? askToActivate() : apply(false, threshold))} /></View>}
        />
        <Row title="Drone" value="Not connected" />
        <Row title="Walls to watch" value={data.walls.length === 1 ? '1 wall' : `${data.walls.length} walls`} />
        <Row
          title="Intrusion model"
          value={model === null ? 'Checking...' : model.available ? `Running · ${model.device}` : 'Not running'}
          valueColor={model === null ? undefined : model.available ? theme.status.success : theme.colors.error}
          dot={model !== null}
        />
      </ListCard>
      {model && !model.available && model.message ? <ErrorText message={model.message} /> : null}
      <SectionHeader>Detection threshold</SectionHeader>
      <Chips
        options={responseThresholds.map((t) => ({ value: t, label: `${t}%` }))}
        value={threshold}
        disabled={busy || !admin}
        onChange={(percent) => {
          if (on) return apply(true, percent); // restart the watching with the new confidence
          setThreshold(percent);
          LocalSettings.saveResponseThreshold(Session.property.id, percent);
        }}
      />
      <Footnote>Turning this on watches every wall. The camera worker must be running. No drone is sent yet.</Footnote>
      {!on && missing.length > 0 ? <Text style={{ color: theme.status.warning }}>{`Finish these first: ${missing.join(', ')}.`}</Text> : null}
      <ErrorText message={error} />
      {admin && !on ? <PrimaryButton title="Activate Automatic Response" loading={busy} disabled={missing.length > 0} onPress={askToActivate} /> : null}
    </Screen>
  );
}
