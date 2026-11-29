import { View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { wallIsMapped, wallStatusText } from '../../domain/perimeter';
import { Icon, Row } from '../../ui/components';

// One wall in a list: picture, name, "Camera · 3 cells" and its status.
export function WallRow({ wall, cameraName, onPress }) {
  const theme = useTheme();
  return (
    <Row
      testID={`wall-${wall.name}`}
      left={
        <View style={{ width: 56, height: 42, borderRadius: 8, backgroundColor: theme.status.video, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="video" color="#FFFFFF66" />
        </View>
      }
      title={wall.name}
      subtitle={`${cameraName ?? 'No camera'} · ${wall.cells.length} cells`}
      value={wallStatusText(wall)}
      valueColor={wallIsMapped(wall) ? theme.status.success : theme.status.warning}
      dot
      onPress={onPress}
    />
  );
}
