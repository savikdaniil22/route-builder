import type { Stop } from '../../domain/models';
export function normalizeStop(raw: unknown): Stop {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid stop');
  const x = raw as Record<string, unknown>;
  if (['id','name','address','phone'].some(k => typeof x[k] !== 'string' || !(x[k] as string).trim())) throw new Error('Invalid stop fields');
  const n = typeof x.packages_max === 'number' || (typeof x.packages_max === 'string' && x.packages_max.trim()) ? Number(x.packages_max) : NaN;
  return {id:x.id as string,name:x.name as string,address:x.address as string,phone:x.phone as string,packagesMax:Number.isSafeInteger(n) && n > 0 ? n : null};
}
