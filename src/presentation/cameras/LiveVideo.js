import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

import { lowDelayAddress, reachable } from '../../data/mediaServerAddress';
import { network } from '../../data/networkLayer';
import { usesRtspPath } from '../../domain/camera';
import { useIsFocused } from '../../ui/navigation';
import { LowDelayVideo } from './LowDelayVideo';

// How a screen shows a camera's live picture without knowing which kind of stream it is.
//
// A phone camera app (IP Webcam) can serve only ONE kind of stream at a time: while the media server holds its H.264 /
// RTSP connection (/h264.sdp, which the intrusion-detection worker needs), the phone's MJPEG /video stops delivering
// pictures, and the other way round. So:
//   - a camera saved with an RTSP path (/h264.sdp) is played from the media server (HLS, `playbackUrl`). The media
//     server keeps ONE connection to the phone and serves every screen and the worker from it;
//   - a camera saved with /video is played directly (MJPEG, low delay);
//   - other cameras use the media server's address when there is one.
export function liveKind(camera) {
  if (camera.playbackUrl && (usesRtspPath(camera) || camera.source !== 'mobileApp')) return 'hls';
  if (camera.source === 'mobileApp' && /^https?:/i.test(camera.streamUrl)) return 'mjpeg';
  return 'none';
}

export function LiveVideo({ camera }) {
  const theme = useTheme();
  const focused = useIsFocused();
  const kind = liveKind(camera);
  // pointerEvents none: a tap goes to the tile around the video, not into the player
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.status.video }]} pointerEvents="none">
      {!focused ? null : kind === 'hls' ? (
        <MediaServerView playbackUrl={camera.playbackUrl} />
      ) : kind === 'mjpeg' ? (
        <MjpegView camera={camera} />
      ) : (
        <Message text="Live video for this camera is not available." />
      )}
    </View>
  );
}

const Message = ({ text, busy }) => (
  <View style={styles.message}>
    {busy ? <ActivityIndicator color="#FFFFFF99" /> : null}
    <Text style={{ color: '#FFFFFFB3', textAlign: 'center' }}>{text}</Text>
  </View>
);

// ---- a camera served by the media server: low delay (WebRTC) first; the HLS player if that cannot work here
function MediaServerView({ playbackUrl }) {
  const lowDelay = lowDelayAddress(playbackUrl, network.serverUrl);
  const [backup, setBackup] = useState(!lowDelay);
  return backup
    ? <HlsView url={reachable(playbackUrl, network.serverUrl) ?? playbackUrl} />
    : <LowDelayVideo url={lowDelay} onUnusable={() => setBackup(true)} />;
}

// ---- HLS from the media server (expo-video uses Android's own player)
function HlsView({ url }) {
  const player = useVideoPlayer(url, (p) => {
    p.muted = true;
    p.play();
  });
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let retry = null;
    const subscription = player.addListener('statusChange', (event) => {
      setStatus(event.status);
      if (event.status === 'error') {
        // try again after a few seconds (the media server starts the camera on demand)
        clearTimeout(retry);
        retry = setTimeout(() => {
          player.replaceAsync(url).then(() => player.play()).catch(() => {});
        }, 5000);
      }
    });
    return () => {
      subscription.remove();
      clearTimeout(retry);
    };
  }, [player, url]);

  return (
    <>
      <VideoView style={StyleSheet.absoluteFill} player={player} contentFit="cover" nativeControls={false} surfaceType="textureView" />
      {status === 'loading' || status === 'idle' ? <Message text="Connecting to the camera..." busy /> : null}
      {status === 'error' ? <Message text="The stream did not start. Is the media server running, and is the camera on?" /> : null}
    </>
  );
}

// ---- MJPEG straight from the phone camera. Android's web view shows such a never-ending stream of pictures by
// itself inside a plain <img>, so the web view is used only as a picture frame.
function mjpegPage(url) {
  const safeUrl = JSON.stringify(url).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;font:14px sans-serif;color:#bbb}
p{position:absolute;top:40%;left:12px;right:12px;text-align:center;margin:0}
img{position:absolute;width:100%;height:100%;object-fit:cover}</style></head><body>
<p id="note">Connecting to the camera...</p><img id="picture" alt="">
<script>
var picture = document.getElementById('picture'), note = document.getElementById('note');
function start() { picture.style.display = ''; picture.src = ${safeUrl}; }
picture.onerror = function () {
  picture.style.display = 'none';
  picture.removeAttribute('src');
  note.textContent = 'No picture. Is the camera on, and is nothing else using it?';
  setTimeout(start, 3000);
};
start();
</script></body></html>`;
}

function MjpegView({ camera }) {
  const origin = /^https?:\/\/[^/]+/i.exec(camera.streamUrl)?.[0] ?? '';
  return (
    <WebView
      source={{ html: mjpegPage(camera.streamUrl), baseUrl: `${origin}/` }}
      basicAuthCredential={camera.username ? { username: camera.username, password: camera.password } : undefined}
      originWhitelist={['*']}
      mixedContentMode="always"
      scrollEnabled={false}
      style={{ flex: 1, backgroundColor: 'transparent' }}
    />
  );
}

const styles = StyleSheet.create({
  message: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
});
