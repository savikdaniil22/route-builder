import type { StopPhoto } from '../../../domain/models';
import type { PhotosRepository } from '../../../domain/repositories';
import { ApiError } from '../../../data/api/apiError';
export type PhotoState = {status:'loading'} | {status:'ready';items:StopPhoto[]} | {status:'error';error:unknown;retryAt:number};
type Job={id:string;controller:AbortController;run:()=>void;cancel:()=>void;running:boolean};
export function createPhotoCache(repository:PhotosRepository,{maxConcurrent}:{maxConcurrent:number}) {
 const states=new Map<string,PhotoState>();const pending=new Map<string,Promise<StopPhoto[]>>();const jobs=new Map<string,Job>();const listeners=new Set<()=>void>();const waiting:Job[]=[];let count=0;
 const emit=()=>listeners.forEach(listener=>listener());
 const pump=()=>{while(count<maxConcurrent&&waiting.length){const job=waiting.shift()!;if(jobs.get(job.id)===job)job.run();}};
 const start=(id:string)=>{const prior=pending.get(id);if(prior)return prior;const controller=new AbortController();let job:Job;
 states.set(id,{status:'loading'});emit();const promise=new Promise<StopPhoto[]>((resolve,reject)=>{
 job={id,controller,running:false,cancel:()=>reject(new Error('Photo request cancelled')),run:()=>{job.running=true;count++;repository.list(id,controller.signal).then(items=>{if(jobs.get(id)===job){states.set(id,{status:'ready',items});jobs.delete(id);pending.delete(id);emit();resolve(items);}else reject(new Error('Photo request cancelled'));},error=>{if(jobs.get(id)===job){states.set(id,{status:'error',error,retryAt:Date.now()+(error instanceof ApiError?error.retryAfterMs??0:0)});jobs.delete(id);pending.delete(id);emit();}reject(error);}).finally(()=>{count--;pump();});}};
 jobs.set(id,job);waiting.push(job);
 });pending.set(id,promise);pump();return promise;};
 const retain=(ids:string[])=>{const keep=new Set(ids);for(const [id,job] of jobs){if(keep.has(id))continue;jobs.delete(id);pending.delete(id);states.delete(id);job.controller.abort();if(!job.running)job.cancel();}emit();};
 return {retain,peek:(id:string)=>states.get(id),subscribe:(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};},load:(id:string)=>{const state=states.get(id);if(state?.status==='ready')return Promise.resolve(state.items);if(state?.status==='error')return Promise.reject(state.error);return start(id);},retry:(id:string)=>{const state=states.get(id);if(state?.status==='error'&&state.retryAt>Date.now())return Promise.reject(state.error);return start(id);}};
}
export type PhotoCache=ReturnType<typeof createPhotoCache>;
