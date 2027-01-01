import type { RouteDraft, Stop } from '../../../domain/models';
export function reconcileDraft(draft:RouteDraft,fullDirectory:Stop[]):Record<string,string>{
 const errors:Record<string,string>=Object.create(null);const byId=new Map(fullDirectory.map(s=>[s.id,s]));
 for(const item of draft.stops){const current=byId.get(item.stop.id);if(!current)errors[item.stop.id]='This stop is no longer available';else if(current.packagesMax!==null&&item.packages>current.packagesMax)errors[item.stop.id]=`Maximum is ${current.packagesMax} packages`;}
 return errors;
}
