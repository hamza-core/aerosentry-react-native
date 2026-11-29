import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { cameraAddress, CameraSources } from '../../domain/camera';
import { errorText } from '../../domain/errors';
import { confirm, ErrorText, Footnote, ListCard, Row, Screen, SecondaryButton } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { EditCameraScreen } from './EditCameraScreen';
import { LiveVideo } from './LiveVideo';

const Tag = ({ text, color, style }) => (
  <View style={[{ position: 'absolute', backgroundColor: color, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }, style]}>
    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' }}>{text}</Text>
  </View>
);

// A camera's live picture with its name and a LIVE tag.
function LivePicture({ camera, aspect, compact }) {
  return (
    <View style={{ aspectRatio: aspect, borderRadius: 16, overflow: 'hidden' }}>
      <LiveVideo camera={camera} />
      <Tag text="● LIVE" color="#B3261E" style={{ left: 8, top: 8 }} />
      <Tag text={camera.name} color="#000000AA" style={compact ? { left: 8, bottom: 8 } : { left: 10, bottom: 10 }} />
    </View>
  );
}

// A live tile (used on the dashboard). Tap to open it full size.
export function CameraTile({ camera, aspect = 4 / 3, compact, onClosed }) {
  const nav = useNav();
  return (
    <Pressable onPress={async () => { if (await nav.push(CameraLiveScreen, { camera })) onClosed?.(); }} accessibilityLabel={`Open ${camera.name}`}>
      <LivePicture camera={camera} aspect={aspect} compact={compact} />
    </Pressable>
  );
}

// One camera: its live picture and settings. An administrator can edit or delete it.
export function CameraLiveScreen({ camera: first }) {
  const nav = useNav();
  const [camera, setCamera] = useState(first);
  const [usedBy, setUsedBy] = useState(null); // names of the walls on this camera
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    services.perimeter.walls(Session.property)
      .then((walls) => setUsedBy(walls.filter((w) => w.cameraId === first.id).map((w) => w.name)))
      .catch((e) => setError(errorText(e)));
  }, [first]);

  const edit = async () => {
    setError(null);
    const changed = await nav.push(EditCameraScreen, { camera, usedByWall: !!usedBy?.length });
    if (changed) setCamera(changed);
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${camera.name}?`, message: 'This cannot be undone.', action: 'Delete', destructive: true }))) return;
    setBusy(true);
    setError(null);
    try {
      await services.cameras.remove(camera, Session.property);
      nav.pop(true);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen title={camera.name}>
      {/* a new address starts the video again */}
      <LivePicture key={camera.streamUrl} camera={camera} aspect={4 / 3} />
      <ListCard>
        <Row title="Type" value={CameraSources[camera.source]} />
        <Row title="Address" value={cameraAddress(camera)} />
        {camera.source !== 'onvif' ? <Row title="Stream" value={camera.streamUrl} /> : null}
        <Row title="Username" value={camera.username || 'None'} />
        <Row title="Used by" value={usedBy === null ? '…' : usedBy.length ? usedBy.join(', ') : 'No wall'} />
      </ListCard>
      <ErrorText message={error} />
      {isAdmin(Session.user) ? (
        <>
          <SecondaryButton title="Edit Camera" icon="pencil-outline" disabled={busy} onPress={edit} />
          <SecondaryButton title="Delete Camera" icon="delete-outline" destructive disabled={busy || usedBy === null || usedBy.length > 0} onPress={remove} />
          {usedBy?.length ? <Footnote>A wall uses this camera. Delete that wall first, then delete the camera.</Footnote> : null}
        </>
      ) : null}
    </Screen>
  );
}
