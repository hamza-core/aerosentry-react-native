import { Pressable, View } from 'react-native';
import { Card, Text, useTheme } from 'react-native-paper';

// The laser grid as tappable squares. Row 0 (nearest the wall) is at the top.
// `look(square)` says how to draw a square: { selected, taken, text }
export function SquareGrid({ grid, look, onTap, prefix = 'sq' }) {
  const theme = useTheme();
  const rows = Array.from({ length: grid.rows }, (_, row) => row);
  const columns = Array.from({ length: grid.columns }, (_, column) => column);
  return (
    <Card mode="elevated">
      <Card.Content style={{ gap: 4, paddingHorizontal: 10 }}>
        <Text variant="labelSmall" style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant }}>— wall side —</Text>
        {rows.map((row) => (
          <View key={row} style={{ flexDirection: 'row', gap: 4 }}>
            {columns.map((column) => {
              const { selected, taken, text } = look({ row, column });
              return (
                <Pressable
                  key={column}
                  testID={`${prefix}-${row}-${column}`}
                  onPress={() => onTap({ row, column })}
                  accessibilityLabel={`square ${row},${column}`}
                  style={{
                    flex: 1, aspectRatio: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
                    borderWidth: 1, borderColor: theme.colors.outlineVariant,
                    backgroundColor: selected ? theme.colors.primary : taken ? theme.colors.surfaceVariant : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: 'bold', color: selected ? theme.colors.onPrimary : theme.colors.onSurfaceVariant }}>
                    {text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card.Content>
    </Card>
  );
}
