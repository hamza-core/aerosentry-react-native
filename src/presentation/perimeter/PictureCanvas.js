import { useRef, useState } from 'react';
import { Image, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polygon, Polyline } from 'react-native-svg';
import { Text, useTheme } from 'react-native-paper';

import { Icon } from '../../ui/components';

// A camera picture with lines and draggable points drawn on top (used to annotate a wall and to mark its cells).
// Everything is in 0..1 fractions of the picture, so it works at any size.
//   paths   [{ points, closed, color, fill, width, dashed }]
//   handles [{ id, point, label, color }]     points the user can drag
//   labels  [{ text, point, highlighted }]
// `onDragging(true/false)` lets the screen stop scrolling while a point is being dragged.

const clamp = (v) => Math.min(1, Math.max(0, v));

// A black or coloured label placed at a point of the picture.
const Badge = ({ text, color = '#000000A6', style }) => (
  <View pointerEvents="none" style={[{ position: 'absolute', backgroundColor: color, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }, style]}>
    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' }}>{text}</Text>
  </View>
);

function Handle({ handle, size, color, onDrag, onDragging }) {
  // the PanResponder is created once, so it reads the newest values through this ref
  const latest = useRef({});
  latest.current = { handle, size, onDrag, onDragging };
  const start = useRef({ x: 0, y: 0 });

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        start.current = latest.current.handle.point;
        latest.current.onDragging?.(true);
      },
      onPanResponderMove: (_, gesture) => {
        const { handle: h, size: s, onDrag: drag } = latest.current;
        drag?.(h.id, { x: clamp(start.current.x + gesture.dx / s.width), y: clamp(start.current.y + gesture.dy / s.height) });
      },
      onPanResponderRelease: () => latest.current.onDragging?.(false),
      onPanResponderTerminate: () => latest.current.onDragging?.(false),
    }),
  ).current;

  return (
    <View
      {...responder.panHandlers}
      style={[styles.handle, { left: handle.point.x * size.width - 18, top: handle.point.y * size.height - 18, backgroundColor: handle.color ?? color }]}
    >
      <Text pointerEvents="none" style={{ color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' }}>{handle.label}</Text>
    </View>
  );
}

// `background` (for example live video) is drawn instead of the still picture at `uri`.
export function PictureCanvas({ uri, background, ratio = 16 / 9, paths = [], handles = [], labels = [], onTap, onDrag, onDragging, hint }) {
  const theme = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const px = (p) => `${p.x * size.width},${p.y * size.height}`;

  return (
    <View
      style={{ width: '100%', aspectRatio: ratio, borderRadius: 12, overflow: 'hidden', backgroundColor: theme.status.video }}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {background ?? (uri ? (
          <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="stretch" fadeDuration={0} />
        ) : (
          <View style={styles.center}><Icon name="video-off-outline" size={44} color="#FFFFFF44" /></View>
        ))}
      </View>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={size.width} height={size.height}>
          {paths.filter((p) => p.points.length > 1).map((p, index) => {
            const Shape = p.closed ? Polygon : Polyline;
            return (
              <Shape
                key={index}
                points={p.points.map(px).join(' ')}
                stroke={p.color ?? '#FFFFFF'}
                strokeWidth={p.width ?? 3}
                strokeDasharray={p.dashed ? '8,5' : undefined}
                fill={p.fill ? p.color ?? '#FFFFFF' : 'none'}
                fillOpacity={0.2}
              />
            );
          })}
        </Svg>
      </View>
      {/* the touch layer: where was the picture tapped? */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={(e) => {
          if (onTap && size.width) {
            onTap({ x: clamp(e.nativeEvent.locationX / size.width), y: clamp(e.nativeEvent.locationY / size.height) });
          }
        }}
      />
      {labels.map((l) => (
        <Badge
          key={l.key ?? l.text}
          text={l.text}
          color={l.highlighted ? theme.colors.primary : undefined}
          style={{ left: l.point.x * size.width - 14, top: l.point.y * size.height - 10 }}
        />
      ))}
      {size.width > 0
        ? handles.map((h) => (
          <Handle key={h.id} handle={h} size={size} color={theme.dark ? '#0842A0' : theme.colors.primary} onDrag={onDrag} onDragging={onDragging} />
        ))
        : null}
      {hint ? <Badge text={hint} style={{ left: 8, top: 8, maxWidth: size.width - 16 }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  handle: {
    position: 'absolute', width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center',
  },
});
