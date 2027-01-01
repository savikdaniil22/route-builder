import { createPhotoCache } from './photoCache';
import { ApiError } from '../../../data/api/apiError';
import type { PhotosRepository } from '../../../domain/repositories';

test('caches empty results and shares pending requests', async () => {
 const list = jest.fn().mockResolvedValue([]); const cache=createPhotoCache({list} as PhotosRepository,{maxConcurrent:2});
 await Promise.all([cache.load('a'),cache.load('a')]); await cache.load('a'); expect(list).toHaveBeenCalledTimes(1); expect(cache.peek('a')?.status).toBe('ready');
});
test('limits simultaneous requests to two', async () => {
 const resolves: (()=>void)[]=[]; const list=jest.fn(()=>new Promise<never[]>(resolve=>resolves.push(()=>resolve([]))));
 const cache=createPhotoCache({list} as PhotosRepository,{maxConcurrent:2}); const a=cache.load('a'),b=cache.load('b'),c=cache.load('c');
 expect(list).toHaveBeenCalledTimes(2); resolves[0](); await a; await Promise.resolve(); expect(list).toHaveBeenCalledTimes(3); resolves[1](); resolves[2](); await Promise.all([b,c]);
});
test('failure waits for explicit retry', async () => {
 const list=jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]); const cache=createPhotoCache({list} as PhotosRepository,{maxConcurrent:2});
 await expect(cache.load('a')).rejects.toThrow(); await expect(cache.load('a')).rejects.toThrow(); expect(list).toHaveBeenCalledTimes(1); await cache.retry('a'); expect(list).toHaveBeenCalledTimes(2);
});
test('honors Retry-After before manual retry',async()=>{const now=jest.spyOn(Date,'now').mockReturnValue(1000); const list=jest.fn().mockRejectedValueOnce(new ApiError('busy',{status:429,retryAfterMs:2000})).mockResolvedValue([]);const cache=createPhotoCache({list},{maxConcurrent:2});await expect(cache.load('a')).rejects.toThrow();await expect(cache.retry('a')).rejects.toThrow();expect(list).toHaveBeenCalledTimes(1);now.mockReturnValue(3000);await cache.retry('a');expect(list).toHaveBeenCalledTimes(2);now.mockRestore();});
test('removing queued request never calls repository',async()=>{const calls:(()=>void)[]=[];const list=jest.fn(()=>new Promise<never[]>(resolve=>calls.push(()=>resolve([]))));const cache=createPhotoCache({list},{maxConcurrent:2});const a=cache.load('a'),b=cache.load('b'),c=cache.load('c').catch(()=>[]);cache.retain(['a','b']);calls[0]();await a;await c;expect(list).toHaveBeenCalledTimes(2);calls[1]();await b;});
test('removing in-flight photo aborts request and ignores late result',async()=>{let resolve!:(items:never[])=>void;let signal:AbortSignal|undefined;const list=jest.fn((_id:string,s?:AbortSignal)=>{signal=s;return new Promise<never[]>(r=>{resolve=r;});});const cache=createPhotoCache({list},{maxConcurrent:2});const pending=cache.load('a').catch(()=>[]);cache.retain([]);expect(signal?.aborted).toBe(true);resolve([]);await pending;expect(cache.peek('a')).toBeUndefined();});
