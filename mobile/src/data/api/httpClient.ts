import { ApiError } from './apiError';
type Options = { signal?: AbortSignal; timeoutMs?: number; maxRetries?: number };
type Config = { baseUrl: string; fetchImpl?: typeof fetch; wait?: (ms:number, signal?:AbortSignal)=>Promise<void>; now?:()=>number };
const defaultWait = (ms:number, signal?:AbortSignal) => new Promise<void>((resolve,reject)=>{ if(signal?.aborted){reject(new Error('Aborted'));return;} const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},ms); function cancel(){clearTimeout(timer);reject(new Error('Aborted'));} signal?.addEventListener('abort',cancel,{once:true}); });
const cooldowns = new Map<string, number>();
export function createHttpClient({baseUrl,fetchImpl=fetch,wait=defaultWait,now=Date.now}:Config) {
  async function request(method:'GET'|'POST',path:string,body:unknown,options:Options={}) {
    const retries=method==='GET' ? Math.min(2,options.maxRetries ?? 2) : 0;
    for(let i=0;;i++) {
      if(options.signal?.aborted) throw new ApiError('Aborted');
      while(true){const remaining=(cooldowns.get(baseUrl)??0)-now();if(remaining<=0)break;await wait(remaining,options.signal);if(options.signal?.aborted)throw new ApiError('Aborted');}
      const controller=new AbortController(); let timedOut=false;
      let rejectAbort!: (error: Error) => void;
      const interrupted = new Promise<never>((_, reject) => { rejectAbort = reject; });
      const abort=()=>{controller.abort(); rejectAbort(new ApiError('Aborted'));}; options.signal?.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(()=>{timedOut=true;controller.abort();rejectAbort(new ApiError('Request timed out'));},options.timeoutMs ?? (method==='GET'?10000:15000));
      try {
        const response=await Promise.race([fetchImpl(baseUrl.replace(/\/$/,'')+path,{method,signal:controller.signal,...(method==='POST'?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})}),interrupted]);
        if(!response.ok){const header=response.headers.get('Retry-After'); const secs=header===null?NaN:Number(header); const date=header===null?NaN:Date.parse(header); const delay=Number.isFinite(secs)?Math.max(0,secs*1000):Number.isFinite(date)?Math.max(0,date-now()):null; if((response.status===429 || (method==='GET' && response.status===503)) && delay) cooldowns.set(baseUrl,Math.max(cooldowns.get(baseUrl)??0,now()+delay)); throw new ApiError(`HTTP ${response.status}`,{status:response.status,retryAfterMs:delay,outcome:[400,422,429].includes(response.status)?'rejected':'unknown'});}
        try{return await Promise.race([response.json(),interrupted]) as unknown;}catch(e){if(e instanceof ApiError)throw e;throw new ApiError('Invalid response');}
      } catch(e) {
        const err=e instanceof ApiError?e:new ApiError(timedOut?'Request timed out':'Network error');
        if(options.signal?.aborted || i>=retries || !(err.status===null || [429,500,502,503,504].includes(err.status))) throw err;
        clearTimeout(timer); options.signal?.removeEventListener('abort',abort);
        await wait(Math.max(500*2**i,err.retryAfterMs??0),options.signal);
      } finally {clearTimeout(timer);options.signal?.removeEventListener('abort',abort);}
    }
  }
  return {get:(path:string,options?:Options)=>request('GET',path,undefined,options),post:(path:string,body:unknown,options?:Options)=>request('POST',path,body,options)};
}
export type HttpClient=ReturnType<typeof createHttpClient>;
