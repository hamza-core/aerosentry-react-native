import { useState } from 'react';
import { useTheme } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { batteryOk, checkPassed, droneStateTitle, droneSubtitle } from '../../domain/drone';
import { errorText } from '../../domain/errors';
import { gridSizeText, sameSquare, squareKey } from '../../domain/perimeter';
import { confirm, DemoNotice, EmptyCard, ErrorText, Field, Footnote, Icon, ListCard, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { SquareGrid } from '../perimeter/SquareGrid';
import { services, Session } from '../session';

// The Drones tab. DEMO data: the server has no drone feature yet, so drones are kept on this phone.
export function DronesScreen({ drones, grids, loaded, onReload }) {
  const nav = useNav();
  const theme = useTheme();
  const admin = isAdmin(Session.user);
  const open = async (screen, props) => {
    await nav.push(screen, props);
    await onReload();
  };
  const add = () => open(AddDroneScreen, { grids, suggestedName: `Drone ${drones.length + 1}` });

  return (
    <Screen title="Drones" back={false} onRefresh={onReload} fab={admin ? { label: 'Add Drone', onPress: add } : undefined}>
      <DemoNotice>Demo data: the server has no drone feature yet, so drones are kept on this phone and the preflight check is simulated.</DemoNotice>
      <SectionHeader>Fleet</SectionHeader>
      {loaded && drones.length === 0 ? <EmptyCard icon="quadcopter" title="No drone yet" message="Register a drone to enable automatic response." /> : null}
      {drones.length > 0 ? (
        <ListCard>
          {drones.map((drone) => (
            <Row
              key={drone.id}
              icon="quadcopter"
              title={drone.name}
              subtitle={droneSubtitle(drone)}
              value={droneStateTitle(drone)}
              valueColor={drone.state === 'offline' ? theme.colors.error : theme.status.success}
              dot
              onPress={() => open(DroneDetailScreen, { drone, grids })}
            />
          ))}
        </ListCard>
      ) : null}
    </Screen>
  );
}

function DroneDetailScreen({ drone, grids }) {
  const nav = useNav();
  const theme = useTheme();
  const grid = grids.find((g) => g.id === drone.laserGridId);
  const good = theme.status.success;

  const edit = async () => {
    await nav.push(AddDroneScreen, { grids, suggestedName: drone.name, editing: drone });
    nav.pop(); // back to the list, which reloads
  };

  const remove = async () => {
    if (!(await confirm({ title: `Remove ${drone.name}?`, message: 'The drone is removed from this property.', action: 'Remove', destructive: true }))) return;
    await services.drones.delete(drone, Session.property);
    nav.pop();
  };

  return (
    <Screen title={drone.name}>
      <DemoNotice>Demo data: these values are not read from a real drone.</DemoNotice>
      <ListCard>
        <Row title="Status" value={droneStateTitle(drone)} valueColor={drone.state === 'offline' ? theme.colors.error : good} dot />
        <Row title="Battery" value={`${drone.batteryPercent}%`} valueColor={drone.batteryPercent > 30 ? good : theme.colors.error} />
        <Row title="Model" value={drone.model} />
        <Row title="Telemetry" value={drone.telemetryAddress} />
      </ListCard>
      <SectionHeader>Navigation</SectionHeader>
      <ListCard>
        <Row title="Laser grid" value={grid?.name ?? 'Unknown'} />
        <Row title="Home cell" value={`(${squareKey(drone.homeCell)})`} />
        <Row title="Grid position" value={`Docked (${squareKey(drone.homeCell)})`} />
      </ListCard>
      {isAdmin(Session.user) ? (
        <>
          <SecondaryButton title="Edit Drone" icon="pencil-outline" onPress={edit} />
          <SecondaryButton title="Remove Drone" icon="delete-outline" destructive onPress={remove} />
        </>
      ) : null}
    </Screen>
  );
}

// Add or edit a drone: name, model, telemetry address, the laser grid it navigates with, the square it docks on,
// then "Connect & Test" (a simulated preflight check) and Save.
function AddDroneScreen({ grids, suggestedName, editing }) {
  const nav = useNav();
  const theme = useTheme();
  const [form, setForm] = useState({
    editingId: editing?.id ?? null,
    name: suggestedName,
    model: editing?.model ?? '',
    telemetry: editing?.telemetryAddress ?? '',
    laserGridId: editing?.laserGridId ?? (grids.length === 1 ? grids[0].id : null),
    homeCell: editing?.homeCell ?? null,
  });
  const [passed, setPassed] = useState(null); // { drone, check }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const change = (values) => {
    setForm((old) => ({ ...old, ...values }));
    setPassed(null);
  };

  const test = async () => {
    setBusy(true);
    setError(null);
    setPassed(null);
    try {
      const drone = await services.drones.prepare(form, grids, Session.property);
      setPassed({ drone, check: await services.drones.check(drone) });
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await services.drones.save(passed.drone, passed.check, Session.property);
      nav.pop();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const grid = grids.find((g) => g.id === form.laserGridId);
  const check = passed?.check;
  const color = (ok) => (ok ? theme.status.success : theme.colors.error);

  return (
    <Screen title={editing ? 'Edit drone' : 'Add drone'}>
      <DemoNotice>Demo: the drone is stored on this phone and "Connect &amp; Test" is simulated. A telemetry host ending in .99 shows the "could not reach" error.</DemoNotice>
      <Field label="Name" value={form.name} onChangeText={(name) => change({ name })} />
      <Field label="Model" value={form.model} onChangeText={(model) => change({ model })} placeholder="Quad X" />
      <Field label="Telemetry" value={form.telemetry} onChangeText={(telemetry) => change({ telemetry })} keyboard="url" placeholder="192.168.1.80:14550" />
      <SectionHeader>Laser grid</SectionHeader>
      {grids.length === 0 ? (
        <EmptyCard icon="grid" title="No laser grids yet" message="Add a laser grid in the Perimeter tab first." />
      ) : (
        <ListCard>
          {grids.map((g) => (
            <Row
              key={g.id} title={g.name} subtitle={gridSizeText(g)}
              right={<Icon name={form.laserGridId === g.id ? 'radiobox-marked' : 'radiobox-blank'} color={theme.colors.primary} />}
              onPress={() => change({ laserGridId: g.id, homeCell: null })}
            />
          ))}
        </ListCard>
      )}
      {grid ? (
        <>
          <SectionHeader>Dock square (row 0 is nearest the wall)</SectionHeader>
          <SquareGrid
            grid={grid}
            onTap={(homeCell) => change({ homeCell })}
            look={(square) => {
              const home = sameSquare(form.homeCell, square);
              return { selected: home, taken: false, text: home ? 'H' : '' };
            }}
          />
          <Footnote>{form.homeCell ? `Docked on square (${squareKey(form.homeCell)}).` : 'Tap the square where the drone is docked.'}</Footnote>
        </>
      ) : null}
      {check ? (
        <>
          <SectionHeader>Preflight (simulated)</SectionHeader>
          <ListCard>
            <Row title="Battery" value={`${check.batteryPercent}%`} valueColor={color(batteryOk(check))} dot />
            <Row title="Camera" value={check.cameraWorks ? 'Works' : 'Failed'} valueColor={color(check.cameraWorks)} dot />
            <Row title="Laser grid" value={check.gridOnline ? 'Online' : 'Offline'} valueColor={color(check.gridOnline)} dot />
          </ListCard>
        </>
      ) : null}
      <ErrorText message={error} />
      {check && checkPassed(check) ? (
        <PrimaryButton title="Save Drone" icon="content-save-outline" loading={busy} onPress={save} />
      ) : (
        <PrimaryButton title="Connect & Test" icon="lan-connect" loading={busy} onPress={test} />
      )}
    </Screen>
  );
}
