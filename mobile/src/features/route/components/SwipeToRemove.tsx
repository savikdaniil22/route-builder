import { useMemo, useState, type PropsWithChildren } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';

/** Reveal the removal action with a right swipe, matching the supplied mockup. */
export function SwipeToRemove({ children, onRemove, disabled = false, label }: PropsWithChildren<{onRemove: () => void; disabled?: boolean; label: string}>) {
  const [revealed, setRevealed] = useState(false);
  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => !disabled && Math.abs(gesture.dx) > 15 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5 && (gesture.dx > 0 || revealed),
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dx > 50) setRevealed(true);
      else if (gesture.dx < -30) setRevealed(false);
    },
    onPanResponderTerminationRequest: () => true,
  }), [disabled, revealed]);
  return <View style={{ marginBottom: 12, position: 'relative' }}>
    {revealed && !disabled && <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label} from route`} onPress={onRemove} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 150, borderRadius: 16, backgroundColor: '#33454F', justifyContent: 'center', paddingHorizontal: 14 }}><Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>Remove from route</Text></Pressable>}
    <View {...responder.panHandlers} testID={`swipe-${label}`} style={{ position: 'relative', left: revealed && !disabled ? 150 : 0 }}>
      {children}
    </View>
  </View>;
}
