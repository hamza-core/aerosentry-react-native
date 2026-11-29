import { View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { isAdmin } from '../../domain/auth';
import { cameraAddress, cameraSubtitle } from '../../domain/camera';
import { BarButton, EmptyCard, ErrorText, Icon, ListCard, PrimaryButton, Row, Screen, SectionHeader } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { Session } from '../session';
import { CameraLiveScreen } from './CameraViews';
import { openAddCamera } from './openAddCamera';

// The cameras of the property. Pull down to refresh. Admins add cameras here.
export function CamerasScreen({ cameras, loaded, error, onReload }) {
  const nav = useNav();
  const theme = useTheme();
  const admin = isAdmin(Session.user);
  const add = () => openAddCamera(nav, onReload);
  const view = async (camera) => {
    await nav.push(CameraLiveScreen, { camera });
    await onReload(); // it may have been edited or deleted
  };
  return (
    <Screen title="Cameras" back={false} onRefresh={onReload} actions={admin ? <BarButton title="Add" onPress={add} /> : null}>
      <ErrorText message={error} />
      {loaded && cameras.length === 0 && !error ? (
        <EmptyCard icon="cctv" title="No cameras configured" message={admin ? 'Add a mobile camera or CCTV source to begin monitoring.' : 'Ask a security administrator to set up the cameras.'} />
      ) : null}
      {cameras.length > 0 ? (
        <>
          <SectionHeader>Sources</SectionHeader>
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
        </>
      ) : null}
      {admin && loaded && cameras.length === 0 ? <PrimaryButton title="Add Camera" onPress={add} /> : null}
    </Screen>
  );
}
