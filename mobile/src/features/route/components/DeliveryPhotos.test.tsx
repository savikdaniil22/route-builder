import { act, render, fireEvent, waitFor } from '@testing-library/react-native';
import { DeliveryPhotos } from './DeliveryPhotos';
import { createPhotoCache } from '../state/photoCache';

test('null image shows placeholder with tag', async () => {
  const cache = createPhotoCache(
    { list: async () => [{ id: '1', url: null, tag: 'entrance' }] },
    { maxConcurrent: 2 },
  );
  await cache.load('s');
  const screen = render(<DeliveryPhotos id="s" cache={cache} />);
  expect(screen.getByLabelText('Photo unavailable')).toBeTruthy();
  expect(screen.getByText('Entrance')).toBeTruthy();
});
test('empty response is explicit', async () => {
  const cache = createPhotoCache({ list: async () => [] }, { maxConcurrent: 2 });
  await cache.load('s');
  const screen = render(<DeliveryPhotos id="s" cache={cache} />);
  expect(screen.getByText('No photos from the last delivery')).toBeTruthy();
});
test('failed image shows placeholder without reloading api', async () => {
  const list = jest
    .fn()
    .mockResolvedValue([{ id: '1', url: 'https://example.com/a', tag: 'parking' }]);
  const cache = createPhotoCache({ list }, { maxConcurrent: 2 });
  await cache.load('s');
  const screen = render(<DeliveryPhotos id="s" cache={cache} />);
  fireEvent(screen.getByLabelText('Parking'), 'error');
  await waitFor(() => expect(screen.getByLabelText('Photo unavailable')).toBeTruthy());
  expect(list).toHaveBeenCalledTimes(1);
});

test('prototype names are ordinary unknown tags', async () => {
  const cache = createPhotoCache(
    { list: async () => [{ id: '1', url: null, tag: '__proto__' }] },
    { maxConcurrent: 2 },
  );
  await cache.load('s');
  const screen = render(<DeliveryPhotos id="s" cache={cache} />);
  expect(screen.getByText('Photo')).toBeTruthy();
});
test('loading reserves thumbnail height', () => {
  const cache = createPhotoCache({ list: async () => [] }, { maxConcurrent: 2 });
  const screen = render(<DeliveryPhotos id="s" cache={cache} />);
  expect(screen.getByTestId('photo-loading').props.style?.height).toBeGreaterThanOrEqual(70);
});

test('images stay hidden until all thumbnails settle', async () => {
 const cache = createPhotoCache({list: async () => [{id:'a',url:'https://example.com/a',tag:'entrance'},{id:'b',url:'https://example.com/b',tag:'parking'}]}, {maxConcurrent:2});
 await cache.load('s');
 const screen=render(<DeliveryPhotos id="s" cache={cache} />);
 expect(screen.getByText('Loading photos…')).toBeTruthy();
 fireEvent(screen.getByLabelText('Entrance'), 'load');
 expect(screen.getByText('Loading photos…')).toBeTruthy();
 fireEvent(screen.getByLabelText('Parking'), 'load');
 expect(screen.queryByText('Loading photos…')).toBeNull();
});

test('timed out image becomes unavailable while successful image remains', async () => {
  jest.useFakeTimers();
  try {
    const cache = createPhotoCache({ list: async () => [
      { id: 'a', url: 'https://example.com/a', tag: 'entrance' },
      { id: 'b', url: 'https://example.com/b', tag: 'parking' },
    ] }, { maxConcurrent: 2 });
    await cache.load('s');
    const screen = render(<DeliveryPhotos id="s" cache={cache} />);
    fireEvent(screen.getByLabelText('Entrance'), 'load');
    act(() => jest.advanceTimersByTime(10000));
    expect(screen.queryByText('Loading photos…')).toBeNull();
    expect(screen.getByLabelText('Photo unavailable')).toBeTruthy();
    expect(screen.getByLabelText('Entrance')).toBeTruthy();
    expect(screen.queryByLabelText('Parking')).toBeNull();
  } finally { jest.useRealTimers(); }
});

test('error settles one image while loader waits for the other', async () => {
 const cache = createPhotoCache({list: async () => [{id:'a',url:'https://example.com/a',tag:'entrance'},{id:'b',url:'https://example.com/b',tag:'parking'}]}, {maxConcurrent:2});
 await cache.load('s');
 const screen=render(<DeliveryPhotos id="s" cache={cache} />);
 fireEvent(screen.getByLabelText('Entrance'), 'error');
 expect(screen.getByText('Loading photos…')).toBeTruthy();
 fireEvent(screen.getByLabelText('Parking'), 'load');
 expect(screen.queryByText('Loading photos…')).toBeNull();
 expect(screen.getByLabelText('Photo unavailable')).toBeTruthy();
});

test('all images share one ten second deadline from ready, even if one loads late', async () => {
  jest.useFakeTimers();
  try {
    const cache = createPhotoCache({ list: async () => [
      { id: 'a', url: 'https://example.com/a', tag: 'entrance' },
      { id: 'b', url: 'https://example.com/b', tag: 'parking' },
    ] }, { maxConcurrent: 2 });
    await cache.load('s');
    const screen = render(<DeliveryPhotos id="s" cache={cache} />);
    act(() => jest.advanceTimersByTime(9000));
    fireEvent(screen.getByLabelText('Entrance'), 'load');
    expect(screen.getByText('Loading photos…')).toBeTruthy();
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.queryByText('Loading photos…')).toBeNull();
    expect(screen.getByLabelText('Photo unavailable')).toBeTruthy();
    expect(screen.getByLabelText('Entrance')).toBeTruthy();
  } finally { jest.useRealTimers(); }
});

test('unavailable thumbnail fits its status and tag within the reserved area', async () => {
  const cache = createPhotoCache({ list: async () => [{ id: '1', url: null, tag: 'entrance' }] }, { maxConcurrent: 2 });
  await cache.load('s');
  const screen = render(<DeliveryPhotos id="s" cache={cache} />);
  expect(screen.getByLabelText('Photo unavailable').props.style.height).toBe(50);
  expect(screen.getByText('Entrance').props.style).toMatchObject({ position: 'absolute', bottom: 0, height: 20 });
});
