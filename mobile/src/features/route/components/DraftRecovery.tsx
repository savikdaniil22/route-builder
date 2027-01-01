import { Alert, Pressable, Text, View } from 'react-native';
import { useDraftState, useDraftStore } from '../state/RouteDraftProvider';

export function DraftRecovery() {
  const store = useDraftStore();
  const state = useDraftState();
  const confirm = (message: string, action: () => void) =>
    Alert.alert('Reset damaged draft?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: action },
    ]);
  return (
    <View style={{ padding: 20 }}>
      <Text>{state.hydration === 'loading' ? 'Restoring draft…' : 'Unable to restore draft'}</Text>
      {state.hydration === 'error' && (
        <>
          <Text>{state.persistenceError}</Text>
          <Pressable onPress={() => void store.hydrate()}>
            <Text>Retry</Text>
          </Pressable>
          {state.corrupt && (
            <Pressable
              onPress={() =>
                confirm(
                  'The saved draft will be erased.',
                  () => void store.recoverCorrupt(true).catch(() => undefined),
                )
              }
            >
              <Text>Reset damaged draft</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}
