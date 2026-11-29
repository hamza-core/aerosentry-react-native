import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';

import { bytesToBase64 } from '../../data/base64';
import { watchPreview } from '../../data/detectionPreview';
import { useIsFocused } from '../../ui/navigation';

// "Camera now": the watched wall as the model sees it right now, with boxes round the people. When the picture stops it
// says why and tries again. It runs only while the screen can be seen.
export function DetectionPreview({ propertyId, wallId, label }) {
  const theme = useTheme();
  const focused = useIsFocused();
  const [picture, setPicture] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!focused) return undefined;
    const abort = new AbortController();
    let retry = null;
    const connect = async () => {
      let why = 'The live picture stopped. Connecting again...';
      try {
        await watchPreview({
          propertyId, wallId, signal: abort.signal,
          onFrame: (jpeg) => {
            if (abort.signal.aborted) return;
            setPicture(`data:image/jpeg;base64,${bytesToBase64(jpeg)}`);
            setMessage(null);
          },
        });
      } catch (e) {
        why = e?.message || why; // for example "No live picture: ... the ingest worker is not running"
      }
      if (abort.signal.aborted) return;
      setPicture(null); // an old picture must not look live
      setMessage(why);
      retry = setTimeout(connect, 2000);
    };
    connect();
    return () => {
      abort.abort();
      clearTimeout(retry);
      setPicture(null);
    };
  }, [focused, propertyId, wallId]);

  return (
    <View style={{ aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: theme.status.video }} testID={picture ? 'preview-live' : 'preview-waiting'}>
      {picture ? (
        <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} resizeMode="contain" fadeDuration={0} accessibilityLabel={`Live detection of ${label}`} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 }}>
          {message ? null : <ActivityIndicator color="#FFFFFF99" />}
          <Text style={{ color: '#FFFFFFB3', textAlign: 'center', fontSize: 12 }}>{message ?? 'Waiting for the first picture from the model...'}</Text>
        </View>
      )}
      {picture ? (
        <View style={{ position: 'absolute', left: 8, top: 8, backgroundColor: '#B3261E', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' }}>● LIVE</Text>
        </View>
      ) : null}
    </View>
  );
}
