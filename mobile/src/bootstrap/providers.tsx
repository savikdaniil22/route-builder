import { Heebo_400Regular } from '@expo-google-fonts/heebo/400Regular';
import { Heebo_500Medium } from '@expo-google-fonts/heebo/500Medium';
import { Heebo_700Bold } from '@expo-google-fonts/heebo/700Bold';
import { Heebo_800ExtraBold } from '@expo-google-fonts/heebo/800ExtraBold';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { createContext, useEffect, type PropsWithChildren } from 'react';

import { dependencies } from './dependencies';
import { RouteDraftProvider } from '../features/route/state/RouteDraftProvider';

void SplashScreen.preventAutoHideAsync();

export const DependenciesContext = createContext<Omit<typeof dependencies, 'photoCache'> & {photoCache?: typeof dependencies.photoCache}>(dependencies);

export function AppProviders({ children }: PropsWithChildren) {
  const [fontsLoaded, fontError] = useFonts({
    Heebo_400Regular,
    Heebo_500Medium,
    Heebo_700Bold,
    Heebo_800ExtraBold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return <DependenciesContext.Provider value={dependencies}><RouteDraftProvider store={dependencies.draftStore}>{children}</RouteDraftProvider></DependenciesContext.Provider>;
}
