import type { StopsRepository } from '../../domain/repositories';
import type { Stop } from '../../domain/models';
import type { HttpClient } from './httpClient';
import { normalizeStop } from './normalizeStop';
export function createStopsRepository(client:HttpClient):StopsRepository { return {
 async listAll(query,signal){const found=new Map<string,Stop>();for(let page=1;page<=100;page++){const params=new URLSearchParams({page:String(page),page_size:'50'});if(query.trim())params.set('q',query.trim());const raw=await client.get(`/v1/stops?${params}`,{signal}) as {items?:unknown};if(!raw || !(raw.items===null || Array.isArray(raw.items)))throw new Error('Invalid stop list');const items=raw.items??[];for(const item of items as unknown[]){const stop=normalizeStop(item);found.set(stop.id,stop);}if((items as unknown[]).length<50)return [...found.values()];}throw new Error('Incomplete stop list');},
 async get(id,signal){return normalizeStop(await client.get(`/v1/stops/${encodeURIComponent(id)}`,{signal}));}
};}
