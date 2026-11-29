import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { errorText, toNumber } from '../../domain/errors';
import { CellCorners, meters, newCell, rangeText, wallLength } from '../../domain/perimeter';
import { BarButton, EmptyCard, ErrorText, Field, Footnote, Icon, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { AddGridScreen } from './GridScreens';
import { PictureCanvas } from './PictureCanvas';
import { WallPicture } from './WallPicture';

// Marking the wall cells: add a cell, tap its four corners on the picture, set its length.
// Corners are tapped in this order: top left, bottom left, top right, bottom right. Drag a corner to refine it.
export function CellsScreen({ wallId }) {
  const nav = useNav();
  const theme = useTheme();
  const [wall, setWall] = useState(null);
  const [cells, setCells] = useState([]); // each has lengthText while it is being edited
  const [selectedId, setSelectedId] = useState(null);
  const [shot, setShot] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [pictureNote, setPictureNote] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const property = Session.property;
        const loaded = (await services.perimeter.walls(property)).find((w) => w.id === wallId);
        setWall(loaded);
        setCells(loaded.cells.map((c) => ({ ...c, lengthText: meters(c.lengthMeters) })));
        setSelectedId(loaded.cells[0]?.id ?? null);
        const camera = (await services.cameras.cameras(property)).find((c) => c.id === loaded.cameraId);
        if (camera) {
          try {
            setShot(await services.cameras.snapshot(camera, property));
          } catch (e) {
            setPictureNote(`No picture from the camera right now: ${errorText(e)}`);
          }
        }
      } catch (e) {
        setError(errorText(e));
      }
    })();
  }, [wallId]);

  if (!wall) {
    return <Screen title="Wall cells">{error ? <ErrorText message={error} /> : <Loading />}</Screen>;
  }

  const selected = cells.find((c) => c.id === selectedId);
  const changeSelected = (change) => setCells((old) => old.map((c) => (c.id === selectedId ? { ...c, ...change(c) } : c)));

  const addCell = () => {
    let n = cells.length + 1;
    while (cells.some((c) => c.label === `A${n}`)) n++;
    const cell = { ...newCell(`new-${Date.now()}`, `A${n}`), lengthText: '10' };
    setCells([...cells, cell]);
    setSelectedId(cell.id);
  };

  const deleteCell = () => {
    const rest = cells.filter((c) => c.id !== selectedId);
    setCells(rest);
    setSelectedId(rest[0]?.id ?? null);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const ready = cells.map(({ lengthText, ...cell }) => ({ ...cell, lengthMeters: toNumber(lengthText.replace(',', '.')) ?? 0 }));
      const saved = await services.perimeter.saveCells(ready, wall, Session.property);
      setSaving(false);
      // the summary closes with true to edit the cells again
      const again = await nav.push(CellsSummaryScreen, { wall: saved });
      if (again) {
        setWall(saved);
        setCells(saved.cells.map((c) => ({ ...c, lengthText: meters(c.lengthMeters) })));
        setSelectedId(saved.cells[0]?.id ?? null);
      } else {
        nav.pop();
      }
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  };

  const hint = !selected
    ? 'Add a cell to start'
    : selected.corners.length < 4
      ? `${selected.label}: tap ${CellCorners[selected.corners.length].title.toLowerCase()}`
      : `${selected.label}: drag a corner to adjust`;

  const marked = cells.filter((c) => c.corners.length === 4);
  // corners are kept as TL, BL, TR, BR; the outline goes TL -> TR -> BR -> BL
  const paths = marked.map((c) => ({
    points: [c.corners[0], c.corners[2], c.corners[3], c.corners[1]],
    closed: true,
    fill: c.id === selectedId,
    dashed: c.id === selectedId,
    color: c.id === selectedId ? '#4C8DF6' : '#FFFFFF',
  }));
  const labels = marked.map((c) => ({
    key: c.id,
    text: c.label,
    highlighted: c.id === selectedId,
    point: { x: c.corners.reduce((s, p) => s + p.x, 0) / 4, y: c.corners.reduce((s, p) => s + p.y, 0) / 4 },
  }));

  return (
    <Screen title="Wall cells" scrollEnabled={!dragging}>
      <PictureCanvas
        uri={shot?.uri}
        ratio={shot ? shot.width / shot.height : 16 / 9}
        paths={paths}
        labels={labels}
        handles={(selected?.corners ?? []).map((point, index) => ({ id: String(index), point, label: CellCorners[index].short }))}
        hint={hint}
        onTap={(p) => selected && changeSelected((c) => (c.corners.length < 4 ? { corners: [...c.corners, p] } : {}))}
        onDrag={(id, p) => changeSelected((c) => ({ corners: c.corners.map((q, index) => (String(index) === id ? p : q)) }))}
        onDragging={setDragging}
      />
      {pictureNote ? <Footnote>{pictureNote}</Footnote> : null}
      <SectionHeader>{wall.name} · {cells.length} {cells.length === 1 ? 'cell' : 'cells'}</SectionHeader>
      {cells.length === 0 ? (
        <EmptyCard icon="vector-square" title="No cells yet" message="Add a cell, then mark it on the image." />
      ) : (
        <ListCard>
          {cells.map((c) => (
            <Row
              key={c.id}
              title={c.label}
              subtitle={`${c.lengthText} m · ${c.corners.length} corners marked`}
              right={<Icon name={c.id === selectedId ? 'radiobox-marked' : 'radiobox-blank'} color={theme.colors.primary} />}
              onPress={() => setSelectedId(c.id)}
            />
          ))}
        </ListCard>
      )}
      <Footnote>Two strips of masking tape are fixed on the real wall a measured distance apart. Use them as cell boundaries so the cell between them has that exact length. Tap a cell to select it, then tap its four corners on the image in this order: top left, bottom left, top right, bottom right. Drag a corner to refine it. Keep the camera fixed.</Footnote>
      {selected ? (
        <>
          <SectionHeader>{selected.label} details</SectionHeader>
          <Field label="Cell name" value={selected.label} onChangeText={(label) => changeSelected(() => ({ label }))} />
          <Field label="Length (m)" value={selected.lengthText} onChangeText={(lengthText) => changeSelected(() => ({ lengthText }))} keyboard="numeric" />
          <ListCard>
            {CellCorners.map((corner, index) => (
              <Row
                key={corner.short} title={`${index + 1} · ${corner.title}`}
                value={index < selected.corners.length ? 'Marked' : 'Not set'}
                valueColor={index < selected.corners.length ? theme.status.success : theme.status.warning}
              />
            ))}
          </ListCard>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <SecondaryButton style={{ flex: 1 }} title={`Redo ${selected.label}`} onPress={() => changeSelected(() => ({ corners: [] }))} />
            <SecondaryButton style={{ flex: 1 }} title={`Delete ${selected.label}`} destructive onPress={deleteCell} />
          </View>
        </>
      ) : null}
      <SecondaryButton title="Add Cell" icon="plus" onPress={addCell} />
      <ErrorText message={error} />
      <PrimaryButton title="Save Cells" loading={saving} disabled={cells.length === 0} onPress={save} />
    </Screen>
  );
}

// What was just saved, and the way on to the laser grid.
function CellsSummaryScreen({ wall }) {
  const nav = useNav();
  const [camera, setCamera] = useState(null);

  useEffect(() => {
    services.cameras.cameras(Session.property).then((all) => setCamera(all.find((c) => c.id === wall.cameraId) ?? null)).catch(() => {});
  }, [wall]);

  const addGrid = async () => {
    const grids = await services.perimeter.grids(Session.property);
    await nav.push(AddGridScreen, { suggestedName: `Laser Grid ${grids.length + 1}`, assignToWallId: wall.id });
    nav.pop(false);
  };

  return (
    <Screen title="Wall Cells" back={false} actions={<BarButton title="Done" onPress={() => nav.pop(false)} />}>
      <WallPicture wall={wall} camera={camera} chip="Calibrated boundary" />
      <SectionHeader>{wall.name}</SectionHeader>
      <ListCard>
        <Row title="Camera" value={camera?.name ?? 'Not assigned'} />
        {wall.cells.map((c) => <Row key={c.id} title={c.label} value={`${rangeText(wall, c)} · ${meters(c.lengthMeters)} m`} />)}
      </ListCard>
      <Footnote>{`${wall.cells.length} marked ${wall.cells.length === 1 ? 'cell' : 'cells'} covering ${meters(wallLength(wall))} m.`}</Footnote>
      <PrimaryButton title="Next: Add Laser Grid" onPress={addGrid} />
      <SecondaryButton title="Edit Cells" onPress={() => nav.pop(true)} />
    </Screen>
  );
}
