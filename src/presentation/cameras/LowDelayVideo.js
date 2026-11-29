import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

import { lowDelayPage } from './lowDelayPage';

// Low-delay video from the media server. The phone's built-in web view can receive WebRTC, so a tiny page inside the app
// does what the web app does. Nothing comes from the internet: the page is in lowDelayPage.js, and it talks only to the
// media server on the local network.
//
// The page reports:  "live"      new frames are arriving
//                    "noVideo"   the media server has no video from the camera (it keeps trying)
//                    "unusable"  this way of playing cannot work here: the caller switches to the backup player
export function LowDelayVideo({ url, onUnusable }) {
  const theme = useTheme();
  const [state, setState] = useState('connecting');
  const origin = /^https?:\/\/[^/]+/i.exec(url)?.[0] ?? '';

  const onMessage = (event) => {
    const message = event.nativeEvent.data;
    if (message === 'live' || message === 'noVideo') setState(message);
    else if (message === 'unusable') onUnusable();
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.status.video }]}>
      <WebView
        // The page counts as coming from the media server itself, so it may talk to it.
        source={{ html: lowDelayPage(url), baseUrl: `${origin}/` }}
        originWhitelist={['*']}
        onMessage={onMessage}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        mixedContentMode="always"
        scrollEnabled={false}
        style={{ flex: 1, backgroundColor: '#000000' }}
      />
      {state !== 'live' ? (
        <View testID="video-waiting" style={[StyleSheet.absoluteFill, { backgroundColor: theme.status.video, alignItems: 'center', justifyContent: 'center', padding: 12 }]}>
          {state === 'noVideo' ? (
            <Text style={{ color: '#FFFFFFB3', textAlign: 'center', fontSize: 12 }}>No video from the camera. Check that its address is right and that it is on. Retrying...</Text>
          ) : (
            <ActivityIndicator color="#FFFFFF99" />
          )}
        </View>
      ) : null}
    </View>
  );
}
