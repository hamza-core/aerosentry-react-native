// DATA - where the media server's video is, as seen from THIS phone.
//
// The backend says where to watch a camera (playbackUrl, for example http://localhost:8888/cam-<id>/index.m3u8).
// "localhost" there means the computer the backend runs on. On a phone it would mean the phone itself, so it is replaced
// by the address the app uses to reach the backend.
export const webRtcPort = Number(process.env.EXPO_PUBLIC_WEBRTC_PORT) || 8889;

const parts = (address) => /^([a-z]+):\/\/(\[[^\]]+\]|[^/:?#]+)(:\d+)?(\/[^?#]*)?(.*)$/i.exec(address ?? '');
const localNames = ['localhost', '127.0.0.1', '[::1]'];

export function reachable(address, serverUrl) {
  const m = parts(address);
  if (!m) return null;
  const [, scheme, host, port = '', path = '', rest] = m;
  const server = parts(serverUrl)?.[2] ?? '';
  return `${scheme}://${localNames.includes(host.toLowerCase()) && server ? server : host}${port}${path}${rest}`;
}

// The low-delay (WebRTC, "WHEP") address of the same camera: http://<host>:8889/cam-<id>/whep
export function lowDelayAddress(playbackUrl, serverUrl, port = webRtcPort) {
  const m = parts(reachable(playbackUrl, serverUrl));
  const stream = m?.[4]?.split('/')[1];
  return stream ? `http://${m[2]}:${port}/${stream}/whep` : null;
}
