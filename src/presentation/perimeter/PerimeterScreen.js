import { useTheme } from 'react-native-paper';

import { gridSizeText, wallIsMapped, wallStatusText } from '../../domain/perimeter';
import { EmptyCard, Footnote, ListCard, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { ResponseScreen } from '../settings/ResponseScreen';
import { AddGridScreen } from './GridScreens';
import { CreateWallScreen, WallDetailScreen } from './WallScreens';

// The Perimeter tab (admins): walls and laser grids.
export function PerimeterScreen({ walls, grids, cameras, status, loaded, onReload }) {
  const nav = useNav();
  const theme = useTheme();
  // open a screen, then reload what it may have changed
  const open = async (screen, props) => {
    await nav.push(screen, props);
    await onReload();
  };
  const cameraName = (id) => cameras.find((c) => c.id === id)?.name ?? 'No camera';

  return (
    <Screen title="Perimeter" back={false} onRefresh={onReload} fab={{ label: 'Create Wall', onPress: () => open(CreateWallScreen, { cameras, existing: walls }) }}>
      <SectionHeader>Walls</SectionHeader>
      {loaded && walls.length === 0 ? <EmptyCard icon="wall" title="No walls yet" message="Create a wall to start protecting a perimeter." /> : null}
      {walls.length > 0 ? (
        <ListCard>
          {walls.map((wall) => (
            <Row
              key={wall.id}
              icon="wall"
              title={wall.name}
              subtitle={`${cameraName(wall.cameraId)} · ${wall.cells.length} cells`}
              value={wallStatusText(wall)}
              valueColor={wallIsMapped(wall) ? theme.status.success : theme.status.warning}
              dot
              onPress={() => open(WallDetailScreen, { wallId: wall.id })}
            />
          ))}
        </ListCard>
      ) : null}
      <Footnote>Pick a wall to mark or edit its cells, or link it to a laser grid. Or create a new wall.</Footnote>

      <SectionHeader>Laser grids</SectionHeader>
      {loaded && grids.length === 0 ? <EmptyCard icon="grid" title="No laser grids yet" message="Add the grid of laser squares the drone follows." /> : null}
      {grids.length > 0 ? (
        <ListCard>
          {grids.map((grid) => (
            <Row key={grid.id} icon="grid" title={grid.name} subtitle={`${walls.filter((w) => w.laserGridId === grid.id).length} walls`} value={gridSizeText(grid)} />
          ))}
        </ListCard>
      ) : null}
      <SecondaryButton title="Add Laser Grid" icon="plus" onPress={() => open(AddGridScreen, { suggestedName: `Laser Grid ${grids.length + 1}` })} />
      <SectionHeader>Response</SectionHeader>
      <ListCard>
        <Row
          icon="shield-search" title="Automatic response"
          value={status.done.automaticResponse ? 'Activated' : 'Not activated'}
          valueColor={status.done.automaticResponse ? theme.status.success : theme.status.warning} dot
          onPress={() => open(ResponseScreen)}
        />
      </ListCard>
    </Screen>
  );
}
