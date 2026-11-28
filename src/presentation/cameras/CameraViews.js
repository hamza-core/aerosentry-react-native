import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { cameraAddress, CameraSources } from '../../domain/camera';
import { errorText } from '../../domain/errors';
import { confirm, ErrorText, Footnote, ListCard, Row, Screen, SecondaryButton } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { services, Session } from '../session';
import { liveKind, LiveVideo } from './LiveVideo';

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

// One camera: its live picture and its details.
export function CameraLiveScreen({ camera }) {
  const nav = useNav();
  const theme = useTheme();
  const [error, setError] = useState(null);

  // closes with true when the camera was deleted
  const remove = async () => {
    const ok = await confirm({ title: `Delete ${camera.name}?`, message: 'The camera is removed. A wall that uses it must be deleted first.', action: 'Delete', destructive: true });
    if (!ok) return;
    try {
      await services.cameras.remove(camera, Session.property);
      nav.pop(true);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Screen title={camera.name}>
      <LivePicture camera={camera} aspect={4 / 3} />
      <ListCard>
        <Row title="Type" value={CameraSources[camera.source]} />
        <Row title="Address" value={cameraAddress(camera)} />
        <Row title="Stream" value={liveKind(camera) === 'hls' ? 'Media server (HLS)' : 'Direct picture stream'} valueColor={theme.colors.onSurfaceVariant} />
      </ListCard>
      <Footnote>A phone camera app can serve only one kind of stream at a time. A camera saved with /h264.sdp is shown through the media server (the detection worker uses it too). A camera saved with /video is shown directly, and stops while the media server holds the phone.</Footnote>
      <ErrorText message={error} />
      {isAdmin(Session.user) ? <SecondaryButton title="Delete Camera" icon="delete-outline" destructive onPress={remove} /> : null}
    </Screen>
  );
}
