import type { RoutesRepository } from '../../domain/repositories';
import type { CreatedRoute } from '../../domain/models';
import { ApiError } from './apiError';
import type { HttpClient } from './httpClient';
export function createRoutesRepository(client:HttpClient):RoutesRepository {return {async create(payload,signal){const raw=await client.post('/v1/routes',payload,{signal,timeoutMs:15000,maxRetries:0}) as Partial<CreatedRoute>;if(!raw || typeof raw.id!=='string' || !raw.id || raw.status!=='draft' || !Array.isArray(raw.stops) || raw.stops.length!==payload.stops.length || !raw.stops.every((s,i)=>s !== null && typeof s === 'object' && s.stop_id===payload.stops[i].stop_id && s.packages===payload.stops[i].packages && s.instructions===payload.stops[i].instructions))throw new ApiError('Unexpected route response');return raw as CreatedRoute;}};}
