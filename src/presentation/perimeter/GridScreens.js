import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { errorText } from '../../domain/errors';
import { cellIsLinked, gridSizeText, rangeText, sameSquare, squareKey } from '../../domain/perimeter';
import { confirm, EmptyCard, ErrorText, Field, Footnote, Icon, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { SquareGrid } from './SquareGrid';

// Add a laser grid: columns, rows and the size of one square.
export function AddGridScreen({ suggestedName, assignToWallId }) {
  const nav = useNav();
  const [name, setName] = useState(suggestedName);
  const [columns, setColumns] = useState('5');
  const [rows, setRows] = useState('5');
  const [size, setSize] = useState('2');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const property = Session.property;
      const grid = await services.perimeter.createGrid(name, columns, rows, size, property);
      if (assignToWallId) {
        const wall = (await services.perimeter.walls(property)).find((w) => w.id === assignToWallId);
        await services.perimeter.assignGrid(grid.id, wall, property);
      }
      nav.pop();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen title="Add laser grid">
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="Columns (1 to 50)" value={columns} onChangeText={setColumns} keyboard="numeric" />
      <Field label="Rows (1 to 50)" value={rows} onChangeText={setRows} keyboard="numeric" />
      <Field label="Square size (m)" value={size} onChangeText={setSize} keyboard="numeric" />
      <Footnote>The laser grid is painted on the floor in front of the wall. Row 0 is the row nearest the wall. The drone flies over the squares you link to each cell.</Footnote>
      <ErrorText message={error} />
      <PrimaryButton title="Save Laser Grid" loading={busy} onPress={save} />
    </Screen>
  );
}

// Choose the laser grid of a wall and link each cell to the squares the drone visits.
export function MappingScreen({ wallId }) {
  const nav = useNav();
  const theme = useTheme();
  const [data, setData] = useState(null); // { walls, grids }
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const walls = await services.perimeter.walls(Session.property);
      const grids = await services.perimeter.grids(Session.property);
      setData({ walls, grids });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const wall = data?.walls.find((w) => w.id === wallId);
  if (!wall) {
    return <Screen title="Laser grid">{error ? <ErrorText message={error} /> : <Loading />}</Screen>;
  }
  const grid = data.grids.find((g) => g.id === wall.laserGridId);

  const assign = async (next) => {
    if (wall.laserGridId && wall.laserGridId !== next.id && wall.cells.some(cellIsLinked)) {
      const ok = await confirm({ title: 'Change laser grid?', message: `The links of every cell of ${wall.name} are removed, because they belong to the old grid.`, action: 'Change' });
      if (!ok) return;
    }
    try {
      await services.perimeter.assignGrid(next.id, wall, Session.property);
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const open = async (screen, props) => {
    await nav.push(screen, props);
    await load();
  };

  return (
    <Screen title={`${wall.name} · Laser grid`} onRefresh={load}>
      <SectionHeader>Laser grid</SectionHeader>
      {data.grids.length === 0 ? (
        <EmptyCard icon="grid" title="No laser grids yet" message="Add a laser grid first." />
      ) : (
        <ListCard>
          {data.grids.map((g) => (
            <Row
              key={g.id} title={g.name} subtitle={gridSizeText(g)}
              right={<Icon name={wall.laserGridId === g.id ? 'radiobox-marked' : 'radiobox-blank'} color={theme.colors.primary} />}
              onPress={() => assign(g)}
            />
          ))}
        </ListCard>
      )}
      <SecondaryButton title="Add Laser Grid" icon="plus" onPress={() => open(AddGridScreen, { suggestedName: `Laser Grid ${data.grids.length + 1}`, assignToWallId: wall.id })} />
      {grid ? (
        <>
          <SectionHeader>Where the camera stands</SectionHeader>
          <Footnote>Tap the square where this wall's camera stands. The server needs it to call the wall ready.</Footnote>
          <SquareGrid
            grid={grid}
            onTap={async (square) => {
              try {
                await services.perimeter.setCameraSquare(square, wall, Session.property);
                await load();
              } catch (e) {
                setError(errorText(e));
              }
            }}
            look={(square) => {
              const camera = sameSquare(wall.cameraSquare, square);
              return { selected: camera, taken: false, text: camera ? 'Cam' : '' };
            }}
          />
          <SectionHeader>Link each cell to laser squares</SectionHeader>
          {wall.cells.length === 0 ? (
            <EmptyCard icon="vector-square" title="No cells yet" message="Mark the wall cells first." />
          ) : (
            <ListCard>
              {wall.cells.map((cell) => (
                <Row
                  key={cell.id}
                  title={`${cell.label} · ${rangeText(wall, cell)}`}
                  value={cellIsLinked(cell) ? `${cell.route.length} squares` : 'Not linked'}
                  valueColor={cellIsLinked(cell) ? theme.status.success : theme.status.warning}
                  dot
                  onPress={() => open(LinkCellScreen, { wallId: wall.id, cellId: cell.id, grid, allWalls: data.walls })}
                />
              ))}
            </ListCard>
          )}
        </>
      ) : null}
      <ErrorText message={error} />
    </Screen>
  );
}

// Tap the laser squares the drone flies over to reach this cell, in the order it visits them.
export function LinkCellScreen({ wallId, cellId, grid, allWalls }) {
  const nav = useNav();
  const wall = allWalls.find((w) => w.id === wallId);
  const cell = wall.cells.find((c) => c.id === cellId);
  const [route, setRoute] = useState([...cell.route]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const used = services.perimeter.squaresInUse(grid.id, cellId, allWalls, wallId);

  const toggle = (square) => {
    if (used.has(squareKey(square))) return;
    setRoute((old) => (old.some((s) => sameSquare(s, square)) ? old.filter((s) => !sameSquare(s, square)) : [...old, square]));
  };

  const run = async (work) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      nav.pop();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen title={`Link ${cell.label}`}>
      <Footnote>Row 0 is nearest the wall. Tap the squares in the order the drone should fly over them. Squares used by another cell are taken.</Footnote>
      <SquareGrid
        grid={grid}
        onTap={toggle}
        look={(square) => {
          const order = route.findIndex((s) => sameSquare(s, square));
          const taken = used.get(squareKey(square));
          return { selected: order >= 0, taken: !!taken, text: order >= 0 ? String(order + 1) : taken ?? '' };
        }}
      />
      <Footnote>{route.length === 0 ? 'No squares chosen.' : `Route: ${route.map(squareKey).join(' → ')}`}</Footnote>
      <ErrorText message={error} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <SecondaryButton style={{ flex: 1 }} title="Undo Last" disabled={route.length === 0} onPress={() => setRoute(route.slice(0, -1))} />
        <SecondaryButton style={{ flex: 1 }} title="Clear" disabled={route.length === 0} onPress={() => setRoute([])} />
      </View>
      <PrimaryButton
        title="Save Link" loading={busy} disabled={route.length === 0}
        onPress={() => run(() => services.perimeter.saveRoute(route, cellId, wall, allWalls, Session.property))}
      />
      {cellIsLinked(cell) ? (
        <SecondaryButton title="Remove Link" destructive disabled={busy} onPress={() => run(() => services.perimeter.clearRoute(cellId, wall, Session.property))} />
      ) : null}
    </Screen>
  );
}
