import { AppError, toInt } from './errors';

// DOMAIN - cameras.
// A camera is { id, name, source, host, port, streamUrl, username, password, appName, playbackUrl }.
export const CameraSources = {
  mobileApp: 'Mobile camera', // a phone streaming over Wi-Fi (IP Webcam app)
  onvif: 'CCTV / NVR', // CCTV / NVR found through ONVIF
  rtsp: 'CCTV / NVR', // CCTV / NVR with a direct RTSP address
};

// The phone apps that can stream video over Wi-Fi. Picking one pre-fills the port and path it normally uses.
export const MobileCameraApps = [
  { title: 'IP Webcam', port: 8080, path: '/video', hint: 'Open IP Webcam, tap Start server, and copy the IPv4 address and port shown on the screen.' },
  { title: 'DroidCam', port: 4747, path: '/video', hint: 'Open DroidCam on the phone and copy the Wi-Fi IP and DroidCam Port shown on its screen.' },
  { title: 'IP Camera Lite', port: 8081, path: '/video', hint: 'Open IP Camera Lite, start streaming, and copy the address shown on the screen.' },
  { title: 'Other app', port: 8080, path: '/video', hint: 'Enter the address and stream path of any app that streams video over Wi-Fi.' },
];

export const cameraAddress = (c) => `${c.host}:${c.port}`;
export const cameraSubtitle = (c) => `${CameraSources[c.source]} · ${c.host}`;
// A phone camera saved with an RTSP path such as "/h264.sdp" (not the HTTP picture stream "/video").
export const usesRtspPath = (c) => c.source === 'mobileApp' && c.streamUrl.toLowerCase().endsWith('.sdp');

function checkIp(text) {
  const value = text.trim();
  const parts = value.split('.');
  const valid = parts.length === 4 && parts.every((p) => {
    const n = toInt(p);
    return n !== null && n >= 0 && n <= 255;
  });
  if (!valid) throw new AppError('Enter a valid IP address, for example 192.168.1.50.');
  return value;
}

function checkPort(text) {
  const port = toInt(text);
  if (port === null || port < 1 || port > 65535) throw new AppError('Port must be a number from 1 to 65535.');
  return port;
}

// The form is what the user typed (all text):
// { source, appName, name, ipAddress, port, streamPath, rtspUrl, username, password }
function makeCamera(form, name) {
  const username = form.username.trim();
  const password = form.password;
  const base = { id: '', name, source: form.source, username, password, appName: null, playbackUrl: '' };

  if (form.source === 'mobileApp') {
    const host = checkIp(form.ipAddress);
    const port = checkPort(form.port);
    let path = form.streamPath.trim();
    if (!path.startsWith('/')) path = `/${path}`;
    // An RTSP path (/h264.sdp) is read through the media server over RTSP, not HTTP.
    const scheme = path.toLowerCase().endsWith('.sdp') ? 'rtsp' : 'http';
    return { ...base, host, port, streamUrl: `${scheme}://${host}:${port}${path}`, appName: form.appName };
  }
  if (form.source === 'onvif') {
    const host = checkIp(form.ipAddress);
    const port = checkPort(form.port);
    if (!username || !password) throw new AppError('ONVIF cameras need a username and password.');
    return { ...base, host, port, streamUrl: `onvif://${host}:${port}` };
  }
  const text = form.rtspUrl.trim();
  const match = /^rtsp:\/\/(?:[^@/]*@)?([^:/?#\s]+)(?::(\d+))?/i.exec(text);
  if (!match) throw new AppError('Enter a full RTSP address, for example rtsp://192.168.1.20:554/stream1.');
  return { ...base, host: match[1], port: match[2] ? Number(match[2]) : 554, streamUrl: text };
}

// The edit form, filled in with what the camera has now. The password is never filled in.
export function formFor(camera) {
  const path = camera.streamUrl.replace(/^[a-z]+:\/\/[^/?#]+/i, '');
  return {
    source: camera.source,
    appName: camera.appName ?? MobileCameraApps[0].title,
    name: camera.name,
    ipAddress: camera.source === 'rtsp' ? '' : camera.host,
    port: String(camera.port),
    streamPath: camera.source === 'mobileApp' ? path : '/video',
    rtspUrl: camera.source === 'rtsp' ? camera.streamUrl : '',
    username: camera.username,
    password: '',
  };
}

export class CameraService {
  constructor(repository) {
    this.repository = repository;
  }

  cameras(property) { return this.repository.cameras(property); }
  testStream(camera) { return this.repository.testStream(camera); }
  save(camera, property) { return this.repository.save(camera, property); }
  remove(camera, property) { return this.repository.remove(camera, property); }
  // A still picture to draw the wall annotation on: { uri, width, height }. width and height are its real size.
  snapshot(camera, property) { return this.repository.snapshot(camera, property); }

  // Saves the changes to an existing camera. The kind of camera (phone, ONVIF, RTSP) stays the same. A saved password
  // is never sent to the app, so ONVIF (which needs one) must have it typed again; the repository checks the others.
  async update(original, form, property) {
    const name = form.name.trim();
    if (!name) throw new AppError('Enter a camera name.');
    const camera = { ...makeCamera({ ...form, source: original.source }, name), id: original.id };
    const existing = await this.repository.cameras(property);
    if (existing.some((c) => c.id !== original.id && c.name.toLowerCase() === name.toLowerCase())) {
      throw new AppError('A camera with this name already exists. Choose a different name.');
    }
    return this.repository.update(camera, property);
  }

  // Checks the form, rejects a duplicate name, and returns a camera ready to be tested.
  async prepare(form, property) {
    const name = form.name.trim();
    if (!name) throw new AppError('Enter a camera name.');
    const camera = makeCamera(form, name);
    const existing = await this.repository.cameras(property);
    if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      throw new AppError('A camera with this name already exists. Choose a different name.');
    }
    return camera;
  }
}
