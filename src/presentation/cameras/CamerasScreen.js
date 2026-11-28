import { View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { cameraAddress, cameraSubtitle } from '../../domain/camera';
import { confirm, EmptyCard, ErrorText, Icon, ListCard, Row, Screen } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { CreateWallScreen } from '../perimeter/WallScreens';
import { services, Session } from '../session';
import { AddCameraScreen } from './AddCameraScreen';
import { CameraLiveScreen } from './CameraViews';

// The cameras of the property. Pull down to refresh. Admins add cameras here.
export function CamerasScreen({ cameras, loaded, error, onReload }) {
  const nav = useNav();
  const theme = useTheme();
  const admin = isAdmin(Session.user);
  const add = async () => {
    const saved = await nav.push(AddCameraScreen);
    if (!saved) return;
    await onReload();
    if (await confirm({ title: 'Camera saved', message: `Create a wall on ${saved.name} now?`, action: 'Create Wall' })) {
      const [all, existing] = await Promise.all([services.cameras.cameras(Session.property), services.perimeter.walls(Session.property)]);
      await nav.push(CreateWallScreen, { cameras: all, existing, cameraId: saved.id });
      await onReload();
    }
  };
  const view = async (camera) => {
    if (await nav.push(CameraLiveScreen, { camera })) await onReload();
  };
  return (
    <Screen title="Cameras" back={false} onRefresh={onReload} fab={admin ? { label: 'Add Camera', onPress: add } : undefined}>
      <ErrorText message={error} />
      {loaded && cameras.length === 0 && !error ? (
        <EmptyCard icon="cctv" title="No cameras yet" message={admin ? 'Add a phone camera, a CCTV camera or an NVR channel.' : 'Your administrator has not added a camera yet.'} />
      ) : null}
      {cameras.length > 0 ? (
        <ListCard>
          {cameras.map((camera) => (
            <Row
              key={camera.id}
              left={
                <View style={{ width: 56, height: 42, borderRadius: 8, backgroundColor: theme.status.video, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="video" color="#FFFFFF66" />
                </View>
              }
              title={camera.name}
              subtitle={`${cameraSubtitle(camera)}\n${cameraAddress(camera)}`}
              onPress={() => view(camera)}
            />
          ))}
        </ListCard>
      ) : null}
    </Screen>
  );
}
