import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import type { StopPhoto } from '../../../domain/models';
import type { PhotoCache } from '../state/photoCache';
const thumbnailHeight = 70;
const titles = new Map([
  ['entrance', 'Entrance'],
  ['parking', 'Parking'],
  ['back_door', 'Back door'],
]);
function PhotoPlaceholder({ label, height = thumbnailHeight }: { label: string; height?: number }) {
  return <View accessibilityLabel={label} style={{ flex: 1, height, overflow: 'hidden', backgroundColor: '#E9EEF1', borderRadius: 8 }}>
    <View pointerEvents="none" style={{ position: 'absolute', top: -80, bottom: -80, left: -60, right: -60, flexDirection: 'row', transform: [{ rotate: '45deg' }] }}>
      {Array.from({ length: 40 }, (_, index) => <View key={index} style={{ width: 6, height: '100%', backgroundColor: index % 2 ? '#E9EEF1' : '#DCE4E8' }} />)}
    </View>
    {height !== 50 && <Text style={{ position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(22,35,46,0.62)', color: '#FFFFFF', fontSize: 10, lineHeight: 14, textAlign: 'center', paddingVertical: 2 }}>{label}</Text>}
  </View>;
}
function Thumbnail({ photo, timedOut, onSettled }: { photo: StopPhoto; timedOut: boolean; onSettled: (id: string) => void }) {
  const [failed, setFailed] = useState(false);
  const title = titles.get(photo.tag) ?? 'Photo';
  return (
    <View
      style={{
        flex: 1,
        height: thumbnailHeight,
        backgroundColor: '#DFE5E9',
        borderRadius: 8,
        overflow: 'hidden',
      }}
    >
      {photo.url && !failed && !timedOut ? (
        <Image
          accessibilityLabel={title}
          source={{ uri: photo.url }}
          onError={() => { setFailed(true); onSettled(photo.id); }}
          onLoad={() => onSettled(photo.id)}
          style={{ width: '100%', height: 50 }}
        />
      ) : (
        <PhotoPlaceholder label="Photo unavailable" height={50} />
      )}
      <Text style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 20, backgroundColor: 'rgba(22,35,46,0.62)', color: '#FFFFFF', fontSize: 10, textAlign: 'center', lineHeight: 20 }}>{title}</Text>
    </View>
  );
}
export function DeliveryPhotos({ id, cache }: { id: string; cache: PhotoCache }) {
  const [, refresh] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => cache.subscribe(() => refresh((n) => n + 1)), [cache]);
  const state = cache.peek(id);
  const [settled, setSettled] = useState<string[]>([]);
  const [timedOut, setTimedOut] = useState<string[]>([]);
  const settledRef = useRef<string[]>([]);
  useEffect(() => { settledRef.current = []; setSettled([]); setTimedOut([]); }, [id, state]);
  const markSettled = (photoId: string) => {
    if (!settledRef.current.includes(photoId)) settledRef.current = [...settledRef.current, photoId];
    setSettled(settledRef.current);
  };
  const pending = state?.status === 'ready' && state.items.some((photo) => photo.url && !settled.includes(photo.id));
  useEffect(() => {
    if (state?.status !== 'ready' || !state.items.some((photo) => photo.url)) return;
    const timeout = setTimeout(() => {
      const missing = state.items.filter((photo) => photo.url && !settledRef.current.includes(photo.id)).map((photo) => photo.id);
      setTimedOut(missing);
      settledRef.current = state.items.map((photo) => photo.id);
      setSettled(settledRef.current);
    }, 10000);
    return () => clearTimeout(timeout);
  }, [id, state]);
  useEffect(() => {
    if (state?.status !== 'error') return;
    setNow(Date.now());
    if (state.retryAt <= Date.now()) return;
    const timer = setTimeout(() => setNow(Date.now()), state.retryAt - Date.now());
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <View>
      <Text style={{ fontSize: 11, lineHeight: 15, color: '#6B7C8A', marginBottom: 6 }}>Photos from the last delivery</Text>
      {!state || state.status === 'loading' ? (
        <View testID="photo-loading" style={{ height: thumbnailHeight, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator /><Text>Loading photos…</Text></View>
      ) : state.status === 'error' ? (
        <Pressable
          style={{ minHeight: thumbnailHeight, justifyContent: 'center' }}
          disabled={state.retryAt > now}
          onPress={() => void cache.retry(id).catch(() => undefined)}
        >
          <Text>Photos unavailable. Retry</Text>
        </Pressable>
      ) : state.items.length === 0 ? (
        <View style={{ flexDirection: 'row', height: thumbnailHeight }}><PhotoPlaceholder label="No photos from the last delivery" /></View>
      ) : (
        <View style={{ height: thumbnailHeight }}>
          <View style={{ flexDirection: 'row', gap: 6, opacity: pending ? 0 : 1 }}>
            {state.items.map((photo) => <Thumbnail key={photo.id} photo={photo} timedOut={timedOut.includes(photo.id)} onSettled={markSettled} />)}
          </View>
          {pending && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DFE5E9', borderRadius: 8 }}><ActivityIndicator /><Text>Loading photos…</Text></View>}
        </View>
      )}
    </View>
  );
}
