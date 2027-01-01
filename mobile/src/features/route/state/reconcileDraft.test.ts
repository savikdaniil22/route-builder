import { reconcileDraft } from './reconcileDraft';
import { emptyDraft } from '../../../domain/routeRules';
const stop={id:'a',name:'A',address:'B',phone:'1',packagesMax:10};
test('marks missing or reduced limits without changing instructions',()=>{const draft={...emptyDraft(),stops:[{stop,packages:8,instructions:'keep'}]};expect(reconcileDraft(draft,[]).a).toMatch(/no longer/);expect(reconcileDraft(draft,[{...stop,packagesMax:4}]).a).toMatch(/4/);expect(reconcileDraft(draft,[{...stop,packagesMax:12}]).a).toBeUndefined();expect(draft.stops[0].instructions).toBe('keep');expect(draft.stops[0].packages).toBe(8);});
