import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ActivityIndicator, Button, ProgressBar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { discardPictures } from '../../data/pictureFiles';
import { errorText } from '../../domain/errors';
import { faceInstruction } from '../../domain/faceCapture';
import { useNav } from '../../ui/navigation';
import { services } from '../session';
import { runFaceCapture } from './faceCaptureRun';

// Full-screen face capture: the front camera, a box round the face and the instruction to follow. It finishes by itself
// and closes with the chosen pictures ([{ uri }]), or with nothing when cancelled.
//
// `takeTestPicture` replaces the camera in development tests (a simulator has no camera).
export function FaceCaptureScreen({ property, takeTestPicture }) {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [look, setLook] = useState(null);
  const [progress, setProgress] = useState(0);
  const [pictureSize, setPictureSize] = useState(undefined);
  const [failure, setFailure] = useState(null);
  const camera = useRef(null);
  const run = useRef(0); // a new number stops the capture that is running
  const usingTest = !!takeTestPicture;

  useEffect(() => {
    if (!usingTest && permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission, usingTest]);

  // leaving the screen (also with the Android back button) stops everything
  useEffect(() => () => { run.current++; }, []);

  // A face does not need a 12 megapixel picture: use a size near 1280, so 30 pictures upload quickly.
  const onCameraReady = async () => {
    setReady(true);
    try {
      const sizes = await camera.current.getAvailablePictureSizesAsync();
      const long = (s) => Math.max(...s.split('x').map(Number));
      const near = sizes.filter((s) => /^\d+x\d+$/.test(s) && long(s) >= 960).sort((a, b) => long(a) - long(b))[0];
      if (near) setPictureSize(near);
    } catch {
      // keep the camera's own size
    }
  };

  const takePicture = takeTestPicture
    ?? (() => camera.current?.takePictureAsync({ quality: 0.7, shutterSound: false }) ?? null);

  const start = async () => {
    const mine = ++run.current;
    setCapturing(true);
    setLook(null);
    setProgress(0);
    setFailure(null);
    try {
      const faces = await runFaceCapture({
        takePicture,
        check: (picture) => services.people.checkFace(picture, property),
        discard: (picture) => discardPictures([picture]),
        onLook: (next, done) => { setLook(next); setProgress(done); },
        stopped: () => run.current !== mine,
      });
      if (faces && run.current === mine) nav.pop(faces);
    } catch (e) {
      if (run.current !== mine) return;
      setCapturing(false);
      setFailure(`Capture stopped: ${errorText(e)}`);
    }
  };

  const cancel = () => {
    run.current++;
    nav.pop();
  };

  const denied = !usingTest && permission && !permission.granted && !permission.canAskAgain;
  const cameraReady = usingTest || ready;
  // Only what needs fixing is said; a good picture shows nothing.
  const hint = !capturing
    ? "Stand where your face fills a good part of the picture, in good light. Then follow the instructions and move your head slowly."
    : !look ? 'Looking for your face...' : look.ok ? '' : look.message;
  const box = capturing && look?.box?.length === 4 ? look.box : null;

  return (
    <View style={{ flex: 1, backgroundColor: '#000000', paddingTop: insets.top, paddingBottom: insets.bottom + 8, paddingHorizontal: 16 }}>
      <Button textColor="#FFFFFF" icon="close" onPress={cancel} style={{ alignSelf: 'flex-start' }}>Cancel</Button>
      <View style={{ height: 64, justifyContent: 'center' }}>
        <Text variant="titleLarge" style={styles.white} testID="face-instruction">{capturing ? faceInstruction(progress) : 'Face the camera'}</Text>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ aspectRatio: 3 / 4, maxWidth: '100%', maxHeight: '100%', width: '100%', borderRadius: 14, overflow: 'hidden', backgroundColor: '#111111' }}>
          {usingTest ? (
            <View style={styles.center}><Text style={styles.dim}>Test pictures (no camera)</Text></View>
          ) : permission?.granted ? (
            <CameraView
              ref={camera} style={StyleSheet.absoluteFill} facing="front" mode="picture" animateShutter={false} pictureSize={pictureSize}
              onCameraReady={onCameraReady} onMountError={(e) => setFailure(`The camera could not start. ${e.message}`)}
            />
          ) : (
            <View style={styles.center}>{denied ? null : <ActivityIndicator color="#FFFFFF" />}</View>
          )}
          {box ? (
            // The front camera's preview is a mirror, but the pictures sent are not: the box is flipped to match.
            <View
              pointerEvents="none"
              style={{
                position: 'absolute', left: `${(1 - box[2]) * 100}%`, top: `${box[1] * 100}%`,
                width: `${(box[2] - box[0]) * 100}%`, height: `${(box[3] - box[1]) * 100}%`,
                borderWidth: 3, borderRadius: 6, borderColor: look.ok ? '#34C759' : '#FF453A',
              }}
            />
          ) : null}
        </View>
      </View>
      <View style={{ height: 6, marginTop: 12 }}>{capturing ? <ProgressBar progress={Math.min(1, progress)} color="#34C759" style={{ height: 6, borderRadius: 3 }} /> : null}</View>
      <View style={{ minHeight: 56, justifyContent: 'center' }}><Text style={{ color: '#FFB871', textAlign: 'center', fontSize: 13 }}>{hint}</Text></View>
      {denied ? <Text style={styles.white}>Camera access is turned off. Allow it in the phone Settings to enroll a face.</Text> : null}
      {failure ? <Text style={{ color: '#FF8A80', textAlign: 'center', marginBottom: 10 }}>{failure}</Text> : null}
      {!capturing && cameraReady && !denied ? (
        <Button mode="contained" onPress={start} contentStyle={{ height: 48 }}>{failure ? 'Try Again' : 'Start'}</Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  white: { color: '#FFFFFF', textAlign: 'center' },
  dim: { color: '#FFFFFF99', textAlign: 'center' },
});
