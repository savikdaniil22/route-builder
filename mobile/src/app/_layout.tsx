import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AppProviders } from '@/bootstrap/providers';
import { colors, fontFamilies } from '@/shared/theme/tokens';

export default function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.accent,
          headerTitleStyle: { color: colors.text, fontFamily: fontFamilies.strong },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Stops', headerShown: false }} />
        <Stack.Screen name="instructions" options={{ title: 'Instructions', headerShown: false, gestureEnabled: false }} />
      </Stack>
    </AppProviders>
  );
}
