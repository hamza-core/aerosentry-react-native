import { View } from 'react-native';
import { ActivityIndicator, Card, ProgressBar, useTheme } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { IncidentStages, isActive, locationText } from '../../domain/incident';
import { meters, wallIsMapped, wallLength, wallStatusText } from '../../domain/perimeter';
import { SetupSteps } from '../../domain/setup';
import { BarButton, ErrorText, Footnote, ListCard, NoticeCard, PrimaryButton, PropertyHeader, Row, Screen, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { CameraTile } from '../cameras/CameraViews';
import { openAddCamera } from '../cameras/openAddCamera';
import { AddGridScreen, MappingScreen } from '../perimeter/GridScreens';
import { LaserLiveScreen } from '../perimeter/LaserLiveScreen';
import { CreateWallScreen, WallDetailScreen, WallsListScreen } from '../perimeter/WallScreens';
import { Session } from '../session';
import { ResponseScreen } from '../settings/ResponseScreen';
import { SettingsScreen } from '../settings/SettingsScreen';

// The Overview tab, laid out like the iOS app: while the setup is unfinished it leads with the checklist and the next
// step; once everything is on it leads with the live cameras and the protected walls.
export function OverviewTab({ status, loaded, incidents, error, cameras, walls, grids, onReload, goTo }) {
  const nav = useNav();
  const theme = useTheme();
  const property = Session.property;
  const user = Session.user;
  if (!property || !user) return null;
  const admin = isAdmin(user);

  const active = incidents.find(isActive);
  const required = SetupSteps.filter((s) => s.key !== 'drone'); // the drone is optional
  const doneCount = required.filter((s) => status.done[s.key]).length;
  const complete = doneCount === required.length;
  const next = required.find((s) => !status.done[s.key]);
  const subtitle = active
    ? `${property.name} · ${IncidentStages[active.stage].title}`
    : !loaded ? property.name : `${property.name} · ${complete ? 'System armed · monitoring' : admin ? 'Setup required' : 'Not monitoring'}`;

  const open = async (screen, props) => {
    await nav.push(screen, props);
    await onReload();
  };
  const openStep = (key) => {
    if (key === 'camera') return openAddCamera(nav, onReload);
    if (key === 'wallCalibration') return walls.length ? open(WallsListScreen) : open(CreateWallScreen, { cameras, existing: walls });
    if (key === 'laserGrid') return open(AddGridScreen, { suggestedName: `Laser Grid ${grids.length + 1}` });
    if (key === 'mapping') return walls.length === 1 ? open(MappingScreen, { wallId: walls[0].id }) : open(WallsListScreen);
    if (key === 'drone') return goTo('drones');
    return open(ResponseScreen);
  };

  const checklist = (
    <>
      <SectionHeader>{complete ? 'Setup · ready' : 'Setup required'}</SectionHeader>
      <ListCard>
        {SetupSteps.map((step) => (
          <Row
            key={step.key}
            testID={`step-${step.key}`}
            title={step.title}
            value={status.valueText(step)}
            valueColor={step.key === 'drone' ? undefined : status.done[step.key] ? theme.status.success : theme.status.warning}
            onPress={() => openStep(step.key)}
          />
        ))}
      </ListCard>
      {complete ? (
        <Footnote>Tap any step to review or change it.</Footnote>
      ) : (
        <>
          <Footnote>The system cannot monitor anything until these dependencies are complete.</Footnote>
          <ProgressBar progress={doneCount / required.length} style={{ height: 4, borderRadius: 2 }} />
          <Footnote>{`${doneCount} of ${required.length} steps complete`}</Footnote>
        </>
      )}
      {next ? <PrimaryButton title={next.key === 'camera' ? 'Add Camera' : `Continue: ${next.title}`} onPress={() => openStep(next.key)} /> : null}
    </>
  );

  // The first camera is shown large; the others are smaller tiles, two per row.
  const others = cameras.slice(1, 5);
  const pairs = [];
  for (let i = 0; i < others.length; i += 2) pairs.push(others.slice(i, i + 2));
  const liveCameras = cameras.length ? (
    <>
      <SectionHeader>{`Live cameras · ${cameras.length}`}</SectionHeader>
      <Card mode="elevated">
        <View style={{ padding: 10, gap: 10 }}>
          <CameraTile camera={cameras[0]} aspect={3 / 2} onClosed={onReload} />
          {pairs.map((pair) => (
            <View key={pair[0].id} style={{ flexDirection: 'row', gap: 10 }}>
              {pair.map((camera) => (
                <View key={camera.id} style={{ flex: 1 }}><CameraTile camera={camera} compact onClosed={onReload} /></View>
              ))}
              {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
      </Card>
      {cameras.length > 5 ? <Footnote>{`${cameras.length - 5} more cameras are in the Cameras tab.`}</Footnote> : null}
    </>
  ) : null;

  // The live laser grid: which beams are cut now, where someone is and where the drone flies.
  const laserGrid = grids.length ? (
    <>
      <SectionHeader>Laser grid</SectionHeader>
      <ListCard>
        <Row testID="open-laser-live" icon="grid" title="Laser grid · live" value={grids.length === 1 ? grids[0].name : `${grids.length} grids`} onPress={() => nav.push(LaserLiveScreen, { grids })} />
      </ListCard>
    </>
  ) : null;

  const row = (title, value) => <Row title={title} value={value} valueColor={theme.status.success} dot />;
  const openCount = incidents.filter(isActive).length;

  return (
    <Screen title="Overview" back={false} onRefresh={onReload} actions={<BarButton title="Settings" onPress={() => open(SettingsScreen)} />}>
      <PropertyHeader subtitle={subtitle} />
      {active ? (
        <>
          <SectionHeader>{IncidentStages[active.stage].title}</SectionHeader>
          <ListCard>
            <Row title="Location" value={locationText(active)} onPress={() => goTo('incidents')} />
            <Row title="Confidence" value={`${active.confidence}%`} onPress={() => goTo('incidents')} />
          </ListCard>
        </>
      ) : null}
      <ErrorText message={error} />
      {!loaded ? <ActivityIndicator style={{ margin: 30 }} /> : complete ? (
        <>
          {liveCameras}
          {laserGrid}
          <SectionHeader>Protected walls</SectionHeader>
          <ListCard>
            {walls.map((w) => (
              <Row
                key={w.id}
                title={w.name}
                subtitle={`${w.cells.length} cells · ${meters(wallLength(w))} m · ${grids.find((g) => g.id === w.laserGridId)?.name ?? 'No grid'}`}
                value={wallStatusText(w)}
                valueColor={wallIsMapped(w) ? theme.status.success : theme.status.warning}
                dot
                onPress={admin ? () => open(WallDetailScreen, { wallId: w.id }) : undefined}
              />
            ))}
          </ListCard>
          {admin ? <Footnote>Tap a wall to view or edit its camera, calibration, laser grid and cell links.</Footnote> : null}
          {admin ? checklist : null}
          <SectionHeader>System configuration · System armed</SectionHeader>
          <ListCard>
            {row('Cameras', `${cameras.length} configured`)}
            {row('Wall marking', 'Done')}
            {row('Laser grid mapping', 'Done')}
            <Row title="Drone" value="Not connected" />
            {row('Automatic response', 'Enabled')}
            <Row title="Active incidents" value={String(openCount)} valueColor={openCount ? theme.colors.error : undefined} />
          </ListCard>
        </>
      ) : (
        <>
          {admin ? checklist : (
            <NoticeCard title="System not configured" message="This property is not fully set up, so Aerosentry cannot monitor it yet. A security administrator needs to finish the camera, wall, laser grid, mapping and automatic-response setup." />
          )}
          {liveCameras}
          {laserGrid}
        </>
      )}
    </Screen>
  );
}
