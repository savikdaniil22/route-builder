import { createPhotosRepository } from '../data/api/photosRepository';
import { createPhotoCache } from '../features/route/state/photoCache';
import { createHttpClient } from '../data/api/httpClient';
import { createRoutesRepository } from '../data/api/routesRepository';
import { createStopsRepository } from '../data/api/stopsRepository';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createDraftRepository } from '../data/storage/draftRepository';
import { createDraftStore } from '../features/route/state/draftStore';

const configuredBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();

const apiBaseUrl = configuredBaseUrl || (__DEV__ ? 'http://localhost:4000' : undefined);
export const dependencies = {
  photoCache: createPhotoCache(createPhotosRepository(createHttpClient({ baseUrl: apiBaseUrl ?? '' })), {maxConcurrent:2}),
  routesRepository: createRoutesRepository(createHttpClient({ baseUrl: apiBaseUrl ?? '' })),
  stopsRepository: createStopsRepository(createHttpClient({ baseUrl: apiBaseUrl ?? '' })),
  draftStore: createDraftStore(createDraftRepository(AsyncStorage)),
  apiBaseUrl: configuredBaseUrl || (__DEV__ ? 'http://localhost:4000' : undefined),
};
