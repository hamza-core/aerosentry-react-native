import { useCallback, useEffect, useState } from 'react';
import { useTheme } from 'react-native-paper';

import { errorText } from '../../domain/errors';
import { annotationIsComplete } from '../../domain/perimeter';
import { ErrorText, Footnote, ListCard, Loading, PrimaryButton, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { PictureCanvas } from './PictureCanvas';

// Annotating a wall: the administrator draws where the wall is on a real picture from its camera.
// Tap 4 points in this order: the TOP edge left end, the TOP edge right end, then the BOTTOM edge left end and the
// BOTTOM edge right end. Drag a point to refine it. The intrusion model works from exactly these lines.
//
// No `wall` = a new wall named `name`, created when this is saved. With `wall` = draw an existing wall again.
const steps = [
  'TOP edge of the wall, LEFT end',
  'TOP edge of the wall, RIGHT end',
  'BOTTOM edge of the wall, LEFT end',
  'BOTTOM edge of the wall, RIGHT end',
];
const labels = ['TL', 'TR', 'BL', 'BR'];

export function AnnotateWallScreen({ camera, name = '', wall }) {
  const nav = useNav();
  const theme = useTheme();
  const [points, setPoints] = useState(() =>
    annotationIsComplete(wall?.annotation) ? [...wall.annotation.top, ...wall.annotation.bottom] : []);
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
    // Each edge is stored left to right, whichever order the two points were tapped in.
    const leftToRight = (pair) => [...pair].sort((a, b) => a.x - b.x);
    const annotation = {
      top: leftToRight(points.slice(0, 2)), bottom: leftToRight(points.slice(2, 4)),
      frameWidth: shot.width, frameHeight: shot.height,
    };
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
  const paths = [];
  if (points.length >= 2) paths.push({ points: points.slice(0, 2), color, width: 4 });
  if (points.length === 4) {
    paths.push({ points: points.slice(2, 4), color, width: 4 });
    paths.push({ points: [points[0], points[1], points[3], points[2]], closed: true, fill: true, color, width: 1 });
  }

  return (
    <Screen title="Annotate wall" scrollEnabled={!dragging}>
      {shot ? (
        <PictureCanvas
          uri={shot.uri}
          ratio={shot.width / shot.height}
          paths={paths}
          handles={points.map((point, index) => ({ id: String(index), point, label: labels[index] }))}
          hint={points.length < 4 ? `Tap the ${steps[points.length]}` : 'Drag a point to adjust it'}
          onTap={(p) => setPoints((old) => (old.length < 4 ? [...old, p] : old))}
          onDrag={(id, p) => setPoints((old) => old.map((q, index) => (String(index) === id ? p : q)))}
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
        {steps.map((step, index) => (
          <Row
            key={step} title={`${index + 1} · ${step}`}
            value={index < points.length ? 'Marked' : 'Not set'}
            valueColor={index < points.length ? theme.status.success : theme.status.warning}
          />
        ))}
      </ListCard>
      <ErrorText message={error} />
      <SecondaryButton title="Reset Points" icon="restore" onPress={() => setPoints([])} />
      <PrimaryButton title={wall ? 'Save Annotation' : 'Save Wall & Mark Cells'} loading={saving} disabled={points.length !== 4 || !shot} onPress={save} />
    </Screen>
  );
}
