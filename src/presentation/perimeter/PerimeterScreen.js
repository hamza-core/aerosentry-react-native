import { Alert } from 'react-native';
import { useTheme } from 'react-native-paper';

import { gridSizeText } from '../../domain/perimeter';
import { BarButton, EmptyCard, Footnote, ListCard, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { ResponseScreen } from '../settings/ResponseScreen';
import { AddGridScreen } from './GridScreens';
import { LaserLiveScreen } from './LaserLiveScreen';
import { WallRow } from './WallRow';
import { CreateWallScreen, WallDetailScreen } from './WallScreens';

// The Perimeter tab (admins): walls and laser grids.
export function PerimeterScreen({ walls, grids, cameras, loaded, onReload }) {
  const nav = useNav();
  const theme = useTheme();
  // open a screen, then reload what it may have changed
  const open = async (screen, props) => {
    await nav.push(screen, props);
    await onReload();
  };
  const cameraName = (id) => cameras.find((c) => c.id === id)?.name;
  const addWall = () => open(CreateWallScreen, { cameras, existing: walls });
  const addGrid = () => open(AddGridScreen, { suggestedName: `Laser Grid ${grids.length + 1}` });
  const add = () => Alert.alert('Add', undefined, [
    { text: 'Add Wall', onPress: addWall },
    { text: 'Add Laser Grid', onPress: addGrid },
    { text: 'Cancel', style: 'cancel' },
  ], { cancelable: true });
  const watching = walls.length > 0 && walls.every((w) => w.detectionEnabled);

  return (
    <Screen title="Perimeter" back={false} onRefresh={onReload} actions={<BarButton title="Add" onPress={add} />}>
      <SectionHeader>Walls</SectionHeader>
      {loaded && walls.length === 0 ? <EmptyCard icon="wall" title="No walls configured" message="Add a wall to start protecting a perimeter." /> : null}
      {walls.length > 0 ? (
        <ListCard>
          {walls.map((wall) => (
            <WallRow key={wall.id} wall={wall} cameraName={cameraName(wall.cameraId)} onPress={() => open(WallDetailScreen, { wallId: wall.id })} />
          ))}
        </ListCard>
      ) : null}
      <Footnote>Each wall has its own camera, calibration, laser grid and cell links. Tap a wall to view or edit it.</Footnote>

      <SectionHeader>Laser grids</SectionHeader>
      {loaded && grids.length === 0 ? <EmptyCard icon="grid" title="No laser grids" message="Add the laser grid installed on your walls." /> : null}
      {grids.length > 0 ? (
        <ListCard>
          {grids.map((grid) => (
            <Row
              key={grid.id} testID={`grid-${grid.name}`} title={grid.name}
              subtitle={`${gridSizeText(grid)} · ${walls.filter((w) => w.laserGridId === grid.id).length} walls`}
              onPress={() => open(AddGridScreen, { suggestedName: grid.name, editing: grid, usedBy: walls.filter((w) => w.laserGridId === grid.id).map((w) => w.name) })}
            />
          ))}
        </ListCard>
      ) : null}
      <Footnote>A laser grid can serve one or several walls. Tap a grid to edit or delete it.</Footnote>
      {grids.length > 0 ? (
        <ListCard>
          <Row testID="perimeter-laser-live" icon="grid" title="Laser grid · live" onPress={() => nav.push(LaserLiveScreen, { grids })} />
        </ListCard>
      ) : null}
      <SectionHeader>Response</SectionHeader>
      <ListCard>
        <Row
          title="Automatic response"
          value={watching ? 'Activated' : 'Not activated'}
          valueColor={watching ? theme.status.success : theme.status.warning} dot
          onPress={() => open(ResponseScreen)}
        />
      </ListCard>
      <PrimaryButton title="Add Wall" onPress={addWall} />
      <SecondaryButton title="Add Laser Grid" onPress={addGrid} />
    </Screen>
  );
}
