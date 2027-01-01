import { createRoutesRepository } from './routesRepository';
import type { HttpClient } from './httpClient';
test('malformed successful response has unknown outcome',async()=>{const client={post:jest.fn().mockResolvedValue({id:'rt',status:'draft',stops:[null]})} as unknown as HttpClient;await expect(createRoutesRepository(client).create({stops:[{stop_id:'s',packages:1,instructions:'ok'}]})).rejects.toMatchObject({name:'ApiError',outcome:'unknown'});});
