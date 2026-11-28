import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Switch, useTheme } from 'react-native-paper';

import { LocalSettings } from '../../data/localSettings';
import { isAdmin } from '../../domain/auth';
import { errorText } from '../../domain/errors';
import { defaultThreshold, responseThresholds, setupStatus } from '../../domain/setup';
import { Chips, ErrorText, Footnote, ListCard, Loading, Row, Screen, SectionHeader } from '../../ui/components';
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
    return <Screen title="Automatic response">{error ? <ErrorText message={error} /> : <Loading />}</Screen>;
  }
  const admin = isAdmin(Session.user);
  const on = data.status.done.automaticResponse;
  const watching = data.walls.filter((w) => w.detectionEnabled).length;

  return (
    <Screen title="Automatic response" onRefresh={load}>
      <ListCard>
        <Row
          icon="shield-search"
          title="Automatic response"
          subtitle={on ? 'Activated: the walls are being watched' : 'Not activated'}
          right={<View><Switch value={on} disabled={busy || !admin} onValueChange={(value) => apply(value, threshold)} /></View>}
        />
        <Row title="Walls being watched" value={`${watching} of ${data.walls.length}`} />
        <Row
          title="Intrusion model"
          value={model === null ? 'Checking...' : model.available ? `Running · ${model.device}` : 'Not running'}
          valueColor={model === null ? undefined : model.available ? theme.status.success : theme.colors.error}
          dot={model !== null}
        />
      </ListCard>
      {model && !model.available && model.message ? <ErrorText message={model.message} /> : null}
      {!on && data.status.missingForResponse.length > 0 ? (
        <Footnote>Still missing: {data.status.missingForResponse.join(', ')}.</Footnote>
      ) : null}
      <SectionHeader>Detection confidence</SectionHeader>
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
      {busy ? <Loading /> : null}
      <ErrorText message={error} />
      <Footnote>Activating starts watching every wall of this property. It needs the camera, wall calibration, laser grid and mapping to be finished. The drone is not connected yet, so a detection raises an alert for the guards and does not send a drone. The intrusion model service and the ingest worker must be running.</Footnote>
    </Screen>
  );
}
