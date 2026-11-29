import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Card, Text, useTheme } from 'react-native-paper';

import { errorText } from '../../domain/errors';
import { toInt, toNumber } from '../../domain/errors';
import { cellIsLinked, gridSizeText, meters, rangeText, sameSquare, squareKey, wallCellsAreLinked, wallIsMapped, wallLength, wallStatusText } from '../../domain/perimeter';
import { Chips, confirm, EmptyCard, ErrorText, Field, Footnote, Icon, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { SquareGrid } from './SquareGrid';
import { WallPicture } from './WallPicture';

// Add or edit a laser grid: columns, rows and the size of one square. `editing` is the grid being changed, and
// `usedBy` the names of the walls that use it.
export function AddGridScreen({ suggestedName, assignToWallId, editing, usedBy = [] }) {
  const nav = useNav();
  const theme = useTheme();
  const [name, setName] = useState(editing?.name ?? suggestedName);
  const [columns, setColumns] = useState(String(editing?.columns ?? 10));
  const [rows, setRows] = useState(String(editing?.rows ?? 10));
  const [size, setSize] = useState(editing ? meters(editing.squareSize) : '3');
  const [forWall, setForWall] = useState(null); // the wall the new grid is for
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!assignToWallId) return;
    services.perimeter.walls(Session.property).then((all) => setForWall(all.find((w) => w.id === assignToWallId) ?? null)).catch(() => {});
  }, [assignToWallId]);

  const cols = toInt(columns) ?? 0;
  const rowCount = toInt(rows) ?? 0;
  const metres = toNumber(size.replace(',', '.')) ?? 0;
  const length = cols * metres;
  const coverage = !forWall ? `Row 0 spans ${meters(length)} m.`
    : `Row 0 spans ${meters(length)} m${length >= wallLength(forWall) ? ' and covers' : ', which is shorter than'} the ${meters(wallLength(forWall))} m wall.`;
  const shownColumns = Math.min(10, Math.max(0, cols));

  const ask = async () => {
    const ok = await confirm({
      title: `Add ${name}?`,
      message: `A ${cols} × ${rowCount} grid with ${meters(metres)} m squares will be added.${forWall ? ` It will be assigned to ${forWall.name}.` : ''}`,
      action: 'Add Grid',
    });
    if (ok) await save();
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${editing.name}?`, message: 'The laser grid is removed from this property.', action: 'Delete', destructive: true }))) return;
    setBusy(true);
    setError(null);
    try {
      await services.perimeter.deleteGrid(editing, Session.property);
      nav.pop();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const property = Session.property;
      const grid = editing
        ? await services.perimeter.updateGrid(editing, name, columns, rows, size, property)
        : await services.perimeter.createGrid(name, columns, rows, size, property);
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
    <Screen title={editing ? 'Edit Laser Grid' : 'Add Laser Grid'}>
      <SectionHeader>Grid</SectionHeader>
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="Columns" value={columns} onChangeText={setColumns} keyboard="numeric" />
      <Field label="Rows" value={rows} onChangeText={setRows} keyboard="numeric" />
      <Field label="Square size (m)" value={size} onChangeText={setSize} keyboard="numeric" />
      <Footnote>Enter the grid as installed: how many laser squares there are and the real size of one square. The drone navigates square by square.</Footnote>
      <SectionHeader>Physical size</SectionHeader>
      <ListCard>
        <Row title="Grid area" value={`${meters(cols * metres)} m × ${meters(rowCount * metres)} m`} />
        <Row title="Total squares" value={String(cols * rowCount)} />
        {forWall ? <Row title="Used by" value={forWall.name} /> : null}
      </ListCard>
      <Footnote>{coverage}</Footnote>
      <SectionHeader>Preview</SectionHeader>
      <Card mode="elevated">
        <Card.Content style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: shownColumns }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 28, borderRadius: 4, backgroundColor: theme.colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="labelSmall">{i}</Text>
              </View>
            ))}
          </View>
          <Text variant="bodySmall">{`Row 0, columns 0-${cols > 0 ? cols - 1 : 0} · ${meters(metres)} m squares`}</Text>
        </Card.Content>
      </Card>
      <ErrorText message={error} />
      {editing ? (
        <>
          <PrimaryButton title="Save Changes" loading={busy} onPress={save} />
          {usedBy.length === 0 ? (
            <SecondaryButton title="Delete Grid" icon="delete-outline" destructive disabled={busy} onPress={remove} />
          ) : (
            <Footnote>{`Used by ${usedBy.join(', ')}. A grid in use cannot be deleted, or made so small that a linked square or the camera falls outside it.`}</Footnote>
          )}
        </>
      ) : (
        <PrimaryButton title="Save Grid" loading={busy} onPress={ask} />
      )}
    </Screen>
  );
}

// Choose the laser grid of a wall and link each cell to the squares the drone visits.
export function MappingScreen({ wallId: first }) {
  const nav = useNav();
  const theme = useTheme();
  const [wallId, setWallId] = useState(first); // the wall chosen at the top
  const [data, setData] = useState(null); // { walls, grids, cameras }
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const walls = await services.perimeter.walls(Session.property);
      const grids = await services.perimeter.grids(Session.property);
      const cameras = await services.cameras.cameras(Session.property);
      setData({ walls, grids, cameras });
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
    return <Screen title="Wall-to-Laser Mapping">{error ? <ErrorText message={error} /> : <Loading />}</Screen>;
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

  const placeCamera = async (square) => {
    try {
      await services.perimeter.setCameraSquare(square, wall, Session.property);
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
    <Screen title="Wall-to-Laser Mapping" onRefresh={load}>
      <SectionHeader>Wall to map</SectionHeader>
      <Chips options={data.walls.map((w) => ({ value: w.id, label: `${w.name} · ${wallStatusText(w)}` }))} value={wall.id} onChange={setWallId} />
      <WallPicture wall={wall} camera={data.cameras.find((c) => c.id === wall.cameraId)} chip={`${wall.name} cells`} />
      <SectionHeader>Laser grid for this wall</SectionHeader>
      {data.grids.length === 0 ? (
        <EmptyCard icon="grid" title="No laser grids yet" message="Add a laser grid first." />
      ) : (
        <ListCard>
          {data.grids.map((g) => (
            <Row
              key={g.id} testID={`pick-grid-${g.name}`} title={g.name} subtitle={gridSizeText(g)}
              right={<Icon name={wall.laserGridId === g.id ? 'radiobox-marked' : 'radiobox-blank'} color={theme.colors.primary} />}
              onPress={() => assign(g)}
            />
          ))}
        </ListCard>
      )}
      <SecondaryButton title="Add Laser Grid" icon="plus" onPress={() => open(AddGridScreen, { suggestedName: `Laser Grid ${data.grids.length + 1}`, assignToWallId: wall.id })} />
      {grid ? (
        <>
          <SectionHeader>Camera position</SectionHeader>
          <SquareGrid
            grid={grid} prefix="cam" onTap={placeCamera}
            look={(square) => {
              const camera = sameSquare(wall.cameraSquare, square);
              return { selected: camera, taken: false, text: camera ? 'Cam' : '' };
            }}
          />
          <Footnote>
            {wall.cameraSquare
              ? `The camera stands at (${squareKey(wall.cameraSquare)}). Tap another square to move it. Row 0 is nearest the wall.`
              : "Tap the square where this wall's camera stands. Row 0 is nearest the wall."}
          </Footnote>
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
          {wallIsMapped(wall) ? (
            <PrimaryButton title="Validate Links" onPress={() => nav.push(ValidationScreen, { wall, grid })} />
          ) : (
            <Text style={{ color: theme.status.warning }}>
              {wallCellsAreLinked(wall) ? "Set the camera's position on the grid before turning detection on." : 'Link every cell before turning detection on.'}
            </Text>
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
      <ListCard>
        <Row title="Cell" value={`${wall.name} / ${cell.label} · ${rangeText(wall, cell)}`} />
        <Row title="Laser grid" value={`${grid.name} · ≈ ${Math.ceil(cell.lengthMeters / grid.squareSize)} squares needed`} />
        <Row title="Route" value={route.length ? route.map((s) => `(${squareKey(s)})`).join(' → ') : 'None'} />
      </ListCard>
      <SquareGrid
        grid={grid}
        onTap={toggle}
        look={(square) => {
          const order = route.findIndex((s) => sameSquare(s, square));
          const taken = used.get(squareKey(square));
          return { selected: order >= 0, taken: !!taken, text: order >= 0 ? String(order + 1) : taken ?? '' };
        }}
      />
      <Footnote>Tap squares in visiting order; numbers show the order. Dimmed squares are linked to another cell (letter) or wall (dot). Row 0 is nearest the wall.</Footnote>
      <ErrorText message={error} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <SecondaryButton style={{ flex: 1 }} title="Clear" disabled={busy} onPress={() => setRoute([])} />
        <View style={{ flex: 1 }}>
          <PrimaryButton
            title="Save Link" loading={busy} disabled={route.length === 0}
            onPress={() => run(() => services.perimeter.saveRoute(route, cellId, wall, allWalls, Session.property))}
          />
        </View>
      </View>
      {cellIsLinked(cell) ? (
        <SecondaryButton title="Remove Link" destructive disabled={busy} onPress={() => run(() => services.perimeter.clearRoute(cellId, wall, Session.property))} />
      ) : null}
    </Screen>
  );
}

// Checks that every cell has a route and that no square is shared.
function ValidationScreen({ wall, grid }) {
  const nav = useNav();
  const theme = useTheme();
  const [cellId, setCellId] = useState(wall.cells[0]?.id ?? null);
  const seen = new Set();
  const twice = new Set();
  wall.cells.forEach((c) => c.route.forEach((s) => (seen.has(squareKey(s)) ? twice.add(squareKey(s)) : seen.add(squareKey(s)))));
  const valid = wallIsMapped(wall) && twice.size === 0;
  const cell = wall.cells.find((c) => c.id === cellId) ?? wall.cells[0];
  const routeText = (r) => (r.length === 0 ? 'None' : r.length === 1 ? `(${squareKey(r[0])})` : `(${squareKey(r[0])}) → (${squareKey(r[r.length - 1])})`);
  return (
    <Screen title="Validation">
      {wall.cells.length > 1 ? <Chips options={wall.cells.map((c) => ({ value: c.id, label: c.label }))} value={cell?.id} onChange={setCellId} /> : null}
      <WallPicture wall={wall} highlightedCellId={cell?.id} chip={`${wall.name} / ${cell?.label ?? ''} highlighted`} />
      <SectionHeader>{`${wall.name} links`}</SectionHeader>
      <ListCard>
        {wall.cells.map((c) => (
          <Row
            key={c.id} title={`${c.label} · ${rangeText(wall, c)}`}
            subtitle={`${c.route.length} squares · ≈ ${meters(c.route.length * grid.squareSize)} m of laser coverage`}
            value={routeText(c.route)}
          />
        ))}
        <Row title="Conflicts" value={twice.size ? String(twice.size) : 'None'} valueColor={twice.size ? theme.colors.error : theme.status.success} />
        <Row title="Status" value={valid ? 'Valid' : 'Needs attention'} valueColor={valid ? theme.status.success : theme.status.warning} dot />
      </ListCard>
      <Footnote>{valid ? 'Every cell has a laser route and no square is shared. Ready to activate.' : 'Every cell needs a laser route, and no square can be shared between cells.'}</Footnote>
      {cell ? (
        <>
          <SectionHeader>{`${cell.label} laser squares`}</SectionHeader>
          <SquareGrid grid={grid} prefix="valid" onTap={() => {}} look={(square) => ({ selected: cell.route.some((s) => sameSquare(s, square)), taken: false, text: '' })} />
        </>
      ) : null}
      <PrimaryButton title="Done" onPress={() => nav.pop()} />
    </Screen>
  );
}
