import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Speech from 'expo-speech';
import { ActivityIndicator, Button, ProgressBar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { Icon } from '../../ui/components';
import { useNav } from '../../ui/navigation';

// The liveness video. The person presses Start, a 3-2-1 countdown runs, then the front camera records for about
// 16 seconds while the screen shows (and the phone SAYS) what to do: look straight, turn left, turn right, tilt up,
// tilt down. There is no checking on the phone: the whole video goes to the server, which looks at the frames, picks
// the sharpest picture of each head angle and computes the face embeddings. If the video turns out to be unusable
// the server says what to fix and the person records it again.
//
// This screen closes with { uri } of the video, or with nothing when cancelled.

// What is said and shown, in order. Total 16 seconds.
const script = [
  { text: 'Look straight at the camera', seconds: 3, icon: 'face-man' },
  { text: 'Slowly turn your head to the left', seconds: 3.5, icon: 'arrow-left-bold' },
  { text: 'Now slowly turn to the right', seconds: 3.5, icon: 'arrow-right-bold' },
  { text: 'Now tilt your head up', seconds: 3, icon: 'arrow-up-bold' },
  { text: 'Now tilt your head down', seconds: 3, icon: 'arrow-down-bold' },
];
const total = script.reduce((sum, step) => sum + step.seconds, 0);

function stepAt(time) {
  let left = time;
  for (let i = 0; i < script.length; i++) {
    if (left < script[i].seconds) return i;
    left -= script[i].seconds;
  }
  return script.length - 1;
}

// The phone's own speech engine (works offline). If it is missing, the written prompt is still there.
const say = (text) => {
  Speech.stop();
  Speech.speak(text, { language: 'en-US', rate: 0.95 });
};

// Dark screen with an oval hole where the face goes.
function OvalMask({ color }) {
  const { width, height } = useWindowDimensions();
  const cx = width / 2;
  const cy = height * 0.38;
  const rx = Math.min(width * 0.36, 150);
  const ry = rx * 1.32;
  const hole = `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height}>
        <Path d={`M 0 0 H ${width} V ${height} H 0 Z ${hole}`} fill="#000000" fillOpacity={0.55} fillRule="evenodd" />
        <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} stroke={color} strokeWidth={3} fill="none" />
      </Svg>
    </View>
  );
}

export function LivenessScreen() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(0); // 3, 2, 1 before the recording starts
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [failure, setFailure] = useState(null);
  const camera = useRef(null);
  const ticker = useRef(null);
  const spoken = useRef(-1);
  const closed = useRef(false); // the screen was cancelled or left

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);

  // leaving the screen (also with the Android back button) stops everything
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      clearInterval(ticker.current);
      Speech.stop();
    };
  }, []);

  // while recording: speak the prompt when it changes, and stop at the end
  useEffect(() => {
    if (!recording) return;
    const index = stepAt(elapsed);
    if (index !== spoken.current) {
      spoken.current = index;
      say(script[index].text);
    }
    if (elapsed >= total) {
      clearInterval(ticker.current);
      camera.current?.stopRecording();
    }
  }, [recording, elapsed]);

  const start = async () => {
    setFailure(null);
    say('Get ready');
    for (let n = 3; n >= 1; n--) {
      setCountdown(n);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      if (closed.current) return;
    }
    setCountdown(0);
    setElapsed(0);
    spoken.current = -1;
    try {
      // recordAsync answers only when the recording stops, so start the clock first
      const finished = camera.current.recordAsync({ maxDuration: 20 });
      const startedAt = Date.now();
      setRecording(true);
      ticker.current = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 100);
      const video = await finished;
      if (closed.current) return;
      clearInterval(ticker.current);
      if (!video?.uri || (Date.now() - startedAt) / 1000 < 10) throw new Error('The recording stopped too early.');
      say('Thank you');
      nav.pop({ uri: video.uri });
    } catch (e) {
      if (closed.current) return;
      clearInterval(ticker.current);
      setRecording(false);
      setFailure(`The video could not be recorded. ${e?.message ?? ''} Try again.`);
    }
  };

  const cancel = () => {
    closed.current = true;
    clearInterval(ticker.current);
    if (recording) camera.current?.stopRecording();
    nav.pop();
  };

  const step = script[stepAt(elapsed)];
  const denied = permission && !permission.granted && !permission.canAskAgain;

  return (
    <View style={{ flex: 1, backgroundColor: '#000000' }}>
      {permission?.granted ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="front"
          mode="video"
          mute
          videoQuality="720p"
          onCameraReady={() => setReady(true)}
          onMountError={(e) => setFailure(`The camera could not start. ${e.message}`)}
        />
      ) : null}
      <OvalMask color={recording ? '#FF6B61' : '#FFFFFFB3'} />
      {countdown > 0 ? (
        <View style={styles.countdown} pointerEvents="none">
          <Text style={{ color: '#FFFFFF', fontSize: 120, lineHeight: 140, fontWeight: 'bold' }}>{countdown}</Text>
        </View>
      ) : null}
      <View style={{ position: 'absolute', top: insets.top + 4, left: 8 }}>
        <Button textColor="#FFFFFF" icon="close" onPress={cancel}>Cancel</Button>
      </View>
      <View style={[styles.panel, { bottom: insets.bottom + 16 }]}>
        {denied ? (
          <Text style={styles.white}>Camera access is turned off. Allow it in the phone Settings to record the liveness video.</Text>
        ) : !permission?.granted || (!ready && !failure) ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : recording ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <Icon name={step.icon} size={30} color="#FFFFFF" />
              <Text variant="titleLarge" style={[styles.white, { flexShrink: 1 }]}>{step.text}</Text>
            </View>
            <ProgressBar progress={Math.min(1, elapsed / total)} color="#FF6B61" style={{ height: 6, borderRadius: 3 }} />
            <Text style={styles.dim}>Recording · {Math.max(0, Math.ceil(total - elapsed))} s left · keep only one face in view</Text>
          </>
        ) : (
          <>
            {failure ? <Text style={[styles.white, { color: '#FFB871' }]}>{failure}</Text> : null}
            <Text style={styles.white}>Hold the phone at arm's length and put your face inside the oval.</Text>
            <Text style={styles.dim}>The recording takes {total} seconds. The phone will tell you when to turn left, turn right, look up and look down.</Text>
            <Button mode="contained" icon="record-circle-outline" onPress={start} disabled={countdown > 0} contentStyle={{ height: 48 }}>
              {countdown > 0 ? 'Get ready...' : 'Start'}
            </Button>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  countdown: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', left: 16, right: 16, gap: 12, padding: 16, borderRadius: 24, backgroundColor: '#000000A6' },
  white: { color: '#FFFFFF', textAlign: 'center' },
  dim: { color: '#FFFFFFB3', textAlign: 'center', fontSize: 13 },
});
