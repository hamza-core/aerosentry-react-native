import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Dialog, Portal, useTheme } from 'react-native-paper';

import { CameraSources } from '../../domain/camera';
import { errorText } from '../../domain/errors';
import { cellIsLinked, meters, rangeText, wallCellsAreLinked, wallIsAnnotated, wallIsMapped, wallIsMarked, wallLength } from '../../domain/perimeter';
import { confirm, EmptyCard, ErrorText, Field, Footnote, Icon, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { LiveVideo } from '../cameras/LiveVideo';
import { services, Session } from '../session';
import { AnnotateWallScreen } from './AnnotateWallScreen';
import { WallPicture } from './WallPicture';
import { WallRow } from './WallRow';
import { CellsScreen } from './CellsScreen';
import { MappingScreen } from './GridScreens';

// Step 1 of a new wall: a name and the camera that sees it.
export function CreateWallScreen({ cameras, existing, cameraId: preselected }) {
  const nav = useNav();
  const theme = useTheme();
  const [name, setName] = useState(`Wall ${existing.length + 1}`);
  const [cameraId, setCameraId] = useState(preselected ?? cameras[0]?.id ?? null);
  const [error, setError] = useState(null);

  const chosen = cameras.find((c) => c.id === cameraId);

  const next = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Enter a wall name.');
    if (!cameraId) return setError('Choose a camera for this wall.');
    if (existing.some((w) => w.name.toLowerCase() === trimmed.toLowerCase())) {
      return setError('A wall with this name already exists. Choose a different name.');
    }
    setError(null);
    const camera = cameras.find((c) => c.id === cameraId);
    const created = await nav.push(AnnotateWallScreen, { camera, name: trimmed });
    if (!created) return;
    // The wall exists now: open the cell editor, then come back to the Perimeter tab.
    await nav.push(CellsScreen, { wallId: created.id });
    nav.pop();
  };

  return (
    <Screen title="Create Wall">
      {chosen ? (
        <View style={{ height: 220, borderRadius: 16, overflow: 'hidden' }}><LiveVideo key={chosen.id} camera={chosen} /></View>
      ) : null}
      <SectionHeader>Covering camera</SectionHeader>
      {cameras.length === 0 ? (
        <EmptyCard icon="cctv" title="No cameras configured" message="Add a camera first. The wall is marked on its picture." />
      ) : (
        <ListCard>
          {cameras.map((camera) => (
            <Row
              key={camera.id}
              title={camera.name}
              subtitle={CameraSources[camera.source]}
              right={<Icon name={cameraId === camera.id ? 'radiobox-marked' : 'radiobox-blank'} color={theme.colors.primary} />}
              onPress={() => setCameraId(camera.id)}
            />
          ))}
        </ListCard>
      )}
      <Footnote>A camera can cover several walls. Next you mark this wall on a picture from the camera (its top and bottom edge), then its cells. The wall is tied to this camera and its picture size, so the camera cannot be changed later. Pictures come from phone cameras for now.</Footnote>
      <SectionHeader>Wall</SectionHeader>
      <Field label="Name" value={name} onChangeText={setName} />
      <ErrorText message={error} />
      <PrimaryButton title="Next: Annotate Wall" icon="arrow-right" onPress={next} />
    </Screen>
  );
}

// One wall: its configuration and cells. Loads the wall again after every change, so it is always current.
export function WallDetailScreen({ wallId }) {
  const nav = useNav();
  const theme = useTheme();
  const [state, setState] = useState(null); // { wall, grids, cameras }
  const [error, setError] = useState(null);
  const [newName, setNewName] = useState(null); // the rename dialog
  const [check, setCheck] = useState(null); // the server's answer to "is this wall ready?"

  const load = useCallback(async () => {
    try {
      const property = Session.property;
      const walls = await services.perimeter.walls(property);
      const grids = await services.perimeter.grids(property);
      const cameras = await services.cameras.cameras(property);
      const wall = walls.find((w) => w.id === wallId);
      if (!wall) return nav.pop(); // it was deleted
      setState({ wall, grids, cameras });
      setError(null);
      setCheck(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [nav, wallId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) {
    return <Screen title="Wall">{error ? <ErrorText message={error} /> : <Loading />}</Screen>;
  }
  const { wall, grids, cameras } = state;
  const camera = cameras.find((c) => c.id === wall.cameraId);
  const grid = grids.find((g) => g.id === wall.laserGridId);
  const good = theme.status.success;
  const warn = theme.status.warning;
  const open = async (screen, props) => {
    await nav.push(screen, props);
    await load();
  };

  const checkWall = async () => {
    setCheck(null);
    setError(null);
    try {
      setCheck(await services.perimeter.validate(wall, Session.property));
    } catch (e) {
      setError(errorText(e));
    }
  };

  const rename = async () => {
    const name = newName;
    setNewName(null);
    try {
      await services.perimeter.rename(wall, name, Session.property);
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${wall.name}?`, message: 'The wall, its cells and its laser links will be removed.', action: 'Delete', destructive: true }))) return;
    try {
      await services.perimeter.deleteWall(wall, Session.property);
      nav.pop();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Screen title={wall.name} onRefresh={load}>
      <WallPicture wall={wall} camera={camera} chip={camera?.name} />
      <SectionHeader>Configuration</SectionHeader>
      <ListCard>
        <Row title="Wall cells" value={`${wall.cells.length} cells · ${meters(wallLength(wall))} m`} onPress={() => open(CellsScreen, { wallId })} />
        <Row title="Camera" value={camera?.name ?? 'Not assigned'} />
        <Row
          title="Wall annotation" value={wallIsAnnotated(wall) ? 'Marked' : 'Not marked'} valueColor={wallIsAnnotated(wall) ? good : warn} dot
          onPress={camera ? () => open(AnnotateWallScreen, { camera, wall }) : undefined}
        />
        <Row title="Cell marking" value={wallIsMarked(wall) ? 'Marked' : 'Not marked'} valueColor={wallIsMarked(wall) ? good : warn} dot onPress={() => open(CellsScreen, { wallId })} />
        <Row title="Laser grid" value={grid?.name ?? 'None'} valueColor={grid ? undefined : warn} onPress={() => open(MappingScreen, { wallId })} />
        <Row
          title="Cell links"
          value={!wall.laserGridId ? 'No grid' : wallIsMapped(wall) ? 'Linked' : wallCellsAreLinked(wall) ? 'No camera position' : 'Unlinked'}
          valueColor={wallIsMapped(wall) ? good : warn} dot onPress={() => open(MappingScreen, { wallId })}
        />
      </ListCard>
      <Footnote>Every item can be changed at any time. Changes that affect cells or links ask for confirmation first.</Footnote>
      {wall.cells.length > 0 ? (
        <>
          <SectionHeader>Cells</SectionHeader>
          <ListCard>
            {wall.cells.map((cell) => (
              <Row
                key={cell.id} title={`${cell.label} · ${rangeText(wall, cell)}`}
                subtitle={cellIsLinked(cell) ? `Linked · ${cell.route.length} squares` : 'Not linked'}
                value={`${meters(cell.lengthMeters)} m`}
              />
            ))}
          </ListCard>
        </>
      ) : null}
      <ErrorText message={error} />
      {check ? (
        <ListCard>
          <Row
            icon={check.ready ? 'check-circle-outline' : 'alert-circle-outline'}
            title={check.ready ? 'This wall is ready' : 'Not ready yet'}
            subtitle={check.ready ? 'Checked by the server.' : check.problems.map((p) => `• ${p}`).join('\n')}
          />
        </ListCard>
      ) : null}
      <SecondaryButton title="Check if Ready" icon="clipboard-check-outline" onPress={checkWall} />
      <SecondaryButton title="Edit Wall" icon="pencil-outline" onPress={() => setNewName(wall.name)} />
      <SecondaryButton title="Delete Wall" icon="delete-outline" destructive onPress={remove} />

      <Portal>
        <Dialog visible={newName !== null} onDismiss={() => setNewName(null)}>
          <Dialog.Title>Rename wall</Dialog.Title>
          <Dialog.Content><Field label="Name" value={newName ?? ''} onChangeText={setNewName} /></Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setNewName(null)}>Cancel</Button>
            <Button onPress={rename}>Save</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}

// The walls list, opened from the Overview checklist.
export function WallsListScreen() {
  const nav = useNav();
  const [data, setData] = useState(null); // { walls, cameras }
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const walls = await services.perimeter.walls(Session.property);
      const cameras = await services.cameras.cameras(Session.property);
      setData({ walls, cameras });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (screen, props) => {
    await nav.push(screen, props);
    await load();
  };

  return (
    <Screen title="Walls" onRefresh={load}>
      <SectionHeader>Walls</SectionHeader>
      <ErrorText message={error} />
      {!data && !error ? <Loading /> : null}
      {data && data.walls.length === 0 ? <EmptyCard icon="wall" title="No walls yet" message="Create a wall to start protecting a perimeter." /> : null}
      {data?.walls.length ? (
        <ListCard>
          {data.walls.map((w) => (
            <WallRow key={w.id} wall={w} cameraName={data.cameras.find((c) => c.id === w.cameraId)?.name} onPress={() => open(WallDetailScreen, { wallId: w.id })} />
          ))}
        </ListCard>
      ) : null}
      <Footnote>Pick a wall to mark or edit its cells or link it to a laser grid. Or create a new wall.</Footnote>
      <PrimaryButton title="Create Wall" onPress={() => data && open(CreateWallScreen, { cameras: data.cameras, existing: data.walls })} />
    </Screen>
  );
}
