import { createStopsRepository } from './stopsRepository';
import type { HttpClient } from './httpClient';
const stop=(i:number)=>({id:`id${i}`,name:`Name ${i}`,address:'Address',phone:'123',packages_max:'4'});
test('empty search handles null items',async()=>{const client={get:jest.fn().mockResolvedValue({items:null,has_more:true})} as unknown as HttpClient;expect(await createStopsRepository(client).listAll('missing')).toEqual([]);});
test('short page ignores broken metadata',async()=>{const get=jest.fn().mockResolvedValue({items:[stop(1)],has_more:true,total_pages:0});expect(await createStopsRepository({get} as unknown as HttpClient).listAll('')).toHaveLength(1);expect(get).toHaveBeenCalledTimes(1);expect(get.mock.calls[0][0]).toContain('page_size=50');});
test('deduplicates across pages',async()=>{const get=jest.fn().mockResolvedValueOnce({items:Array.from({length:50},(_,i)=>stop(i))}).mockResolvedValueOnce({items:[stop(49),stop(50)]});expect(await createStopsRepository({get} as unknown as HttpClient).listAll('')).toHaveLength(51);});
test('caps endless pages',async()=>{const get=jest.fn().mockResolvedValue({items:Array.from({length:50},(_,i)=>stop(i))});await expect(createStopsRepository({get} as unknown as HttpClient).listAll('')).rejects.toThrow('Incomplete');expect(get).toHaveBeenCalledTimes(100);});
