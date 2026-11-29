import { useCallback, useEffect, useState } from 'react';
import { useTheme } from 'react-native-paper';

import { errorText } from '../../domain/errors';
import { annotationIsComplete } from '../../domain/perimeter';
import { annotationOf, canFinishTop, drawingFrom, drawingHint, drawingIsReady, emptyDrawing, finishTop, movePoint, tapPoint, undoPoint, wallOutline } from '../../domain/wallDrawing';
import { ErrorText, Footnote, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { PictureCanvas } from './PictureCanvas';

// Annotating a wall: the administrator draws where the wall is on a real picture from its camera. Each edge is a line
// through as many points as it needs (2 to 100): first the TOP edge, then "Top Edge Done", then the BOTTOM edge.
// Drag a point to refine it. The intrusion model works from exactly these lines.
//
// No `wall` = a new wall named `name`, created when this is saved. With `wall` = draw an existing wall again.
export function AnnotateWallScreen({ camera, name = '', wall }) {
  const nav = useNav();
  const theme = useTheme();
  const [drawing, setDrawing] = useState(() =>
    annotationIsComplete(wall?.annotation) ? drawingFrom(wall.annotation) : emptyDrawing());
  const [shot, setShot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState(null);

  const loadPicture = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setShot(await services.cameras.snapshot(camera, Session.property));
    } catch (e) {
      setLoadError(errorText(e));
    }
    setLoading(false);
  }, [camera]);

  useEffect(() => {
    loadPicture();
  }, [loadPicture]);

  const save = async () => {
    setSaving(true);
    setError(null);
    const annotation = annotationOf(drawing, shot.width, shot.height);
    try {
      const saved = wall
        ? await services.perimeter.saveAnnotation(annotation, wall, Session.property)
        : await services.perimeter.createWall(name, camera.id, annotation, Session.property);
      nav.pop(saved); // for a new wall the caller opens the cell editor
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  };

  const color = theme.dark ? theme.colors.primary : '#4C8DF6';
  const second = '#FFB020';
  const paths = [];
  if (drawing.top.length >= 2) paths.push({ points: drawing.top, color, width: 4 });
  if (drawing.bottom.length >= 2) {
    paths.push({ points: drawing.bottom, color: second, width: 4 });
    paths.push({ points: wallOutline(drawing.top, drawing.bottom), closed: true, fill: true, color, width: 1 });
  }
  const handles = ['top', 'bottom'].flatMap((edge) => drawing[edge].map((point, index) => ({
    id: `${edge}:${index}`, point, label: `${edge === 'top' ? 'T' : 'B'}${index + 1}`, color: edge === 'top' ? undefined : '#B06A00',
  })));
  const edgeValue = (points) => (points.length === 0 ? 'Not set' : `${points.length} ${points.length === 1 ? 'point' : 'points'}`);

  return (
    <Screen title="Annotate wall" scrollEnabled={!dragging}>
      {shot ? (
        <PictureCanvas
          uri={shot.uri}
          ratio={shot.width / shot.height}
          paths={paths}
          handles={handles}
          hint={drawingHint(drawing)}
          onTap={(p) => setDrawing((old) => tapPoint(old, p))}
          onDrag={(id, p) => setDrawing((old) => { const [edge, index] = id.split(':'); return movePoint(old, edge, Number(index), p); })}
          onDragging={setDragging}
        />
      ) : loading ? (
        <Loading text="Getting a picture from the camera..." />
      ) : (
        <>
          <ErrorText message={loadError ?? 'No picture yet.'} />
          <SecondaryButton title="Try Again" icon="refresh" onPress={loadPicture} />
        </>
      )}
      <SectionHeader>{wall ? 'Mark the wall again' : `Mark ${name} on the picture`}</SectionHeader>
      <Footnote>The system watches the wall between these lines. Mark the top edge and the bottom edge of the whole wall as you see it from this camera. Keep the camera and its picture size fixed afterwards: if the camera moves, mark the wall again.</Footnote>
      <ListCard>
        {[['1 · Top edge', drawing.top], ['2 · Bottom edge', drawing.bottom]].map(([title, points]) => (
          <Row key={title} title={title} value={edgeValue(points)} valueColor={points.length >= 2 ? theme.status.success : theme.status.warning} />
        ))}
      </ListCard>
      <ErrorText message={error} />
      {drawing.current === 'top' ? (
        <SecondaryButton title="Top Edge Done" icon="check" disabled={!canFinishTop(drawing)} onPress={() => setDrawing(finishTop(drawing))} />
      ) : null}
      <SecondaryButton title="Undo" icon="undo" disabled={drawing.top.length === 0} onPress={() => setDrawing(undoPoint(drawing))} />
      <SecondaryButton title="Reset Points" icon="restore" onPress={() => setDrawing(emptyDrawing())} />
      <PrimaryButton title={wall ? 'Save Annotation' : 'Save Wall & Mark Cells'} loading={saving} disabled={!drawingIsReady(drawing) || !shot} onPress={save} />
    </Screen>
  );
}
