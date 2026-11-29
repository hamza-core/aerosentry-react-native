import { AppError } from '../domain/errors';
import { guard } from './apiErrors';
import { network } from './networkLayer';
import { testStream } from './streamProbe';

// DATA - the real server for camera storage. The stream test is still done by the phone itself (streamProbe).
//
// The server stores host, port and path separately; the app's camera also has the full address (streamUrl), which we
// rebuild. The server never returns the camera's password (only that one is stored), so cameras loaded from the
// server have password "" in the app.
const sourceTypes = { mobileApp: 'MobileApp', onvif: 'Onvif', rtsp: 'Rtsp' };

// "http://192.168.0.107:8080/video" -> "/video".  "rtsp://host:554/stream1?x=1" -> "/stream1?x=1".  ONVIF has none.
const streamPath = (c) => (c.source === 'onvif' ? '' : c.streamUrl.replace(/^[a-z]+:\/\/[^/?#]+/i, ''));

const toInput = (c) => ({
  name: c.name,
  sourceType: sourceTypes[c.source],
  host: c.host,
  port: c.port,
  streamPath: streamPath(c),
  username: c.username || null,
  password: c.password || null,
  isActive: true,
});

function toCamera(j) {
  const path = j.streamPath ?? '';
  let source = 'onvif';
  let streamUrl = `onvif://${j.host}:${j.port}`;
  if (j.sourceType === 'MobileApp') {
    source = 'mobileApp';
    streamUrl = `${path.toLowerCase().endsWith('.sdp') ? 'rtsp' : 'http'}://${j.host}:${j.port}${path}`;
  } else if (j.sourceType === 'Rtsp') {
    source = 'rtsp';
    streamUrl = `rtsp://${j.host}:${j.port}${path}`;
  }
  return {
    id: j.id, name: j.name, source, host: j.host, port: j.port, streamUrl,
    username: j.username ?? '', password: '', appName: null, playbackUrl: j.playbackUrl ?? '',
  };
}

export class ApiCameraRepository {
  async cameras(property) {
    return (await guard(() => network.get('/cameras/list', { propertyId: property.id }))).map(toCamera);
  }

  testStream(camera) {
    return testStream(camera);
  }

  async snapshot(camera, property) {
    const picture = await guard(() => network.getImage('/cameras/get-snapshot', { propertyId: property.id, cameraId: camera.id }));
    if (picture.width <= 0 || picture.height <= 0) throw new AppError('The server did not say how big the camera picture is.');
    return picture;
  }

  async remove(camera, property) {
    await guard(
      () => network.delete('/cameras/delete', { propertyId: property.id, cameraId: camera.id }),
      { conflict: 'A wall uses this camera. Delete that wall first, then delete the camera.' },
    );
  }

  async update(camera, property) {
    const current = (await guard(() => network.get('/cameras/list', { propertyId: property.id }))).find((c) => c.id === camera.id);
    if (!current) throw new AppError('This camera no longer exists.');
    if (current.hasPassword && !camera.password && camera.username) {
      throw new AppError('This camera has a saved password. Type it again to keep it (the server never sends it back). To remove it, clear the username too.');
    }
    const json = await guard(
      () => network.send('/cameras/update', 'PUT', { query: { propertyId: property.id, cameraId: camera.id }, body: { ...toInput(camera), isActive: current.isActive } }),
      { conflict: 'A camera with this name already exists. Choose a different name.' },
    );
    return toCamera(json);
  }

  async save(camera, property) {
    const json = await guard(
      () => network.send('/cameras/create', 'POST', { query: { propertyId: property.id }, body: toInput(camera) }),
      { conflict: 'A camera with this name already exists. Choose a different name.' },
    );
    return { ...toCamera(json), password: camera.password, appName: camera.appName };
  }
}
