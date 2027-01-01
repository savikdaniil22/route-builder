import { normalizeStop } from './normalizeStop';
const data={id:'id',name:'Name',address:'Address',phone:'123'};
test.each([[4,4],['4',4],[null,null],['bad',null],[0,null]])('normalizes limit %p', (value,expected)=>{expect(normalizeStop({...data,packages_max:value}).packagesMax).toBe(expected);});
test('rejects invalid identifier',()=>{expect(()=>normalizeStop({...data,id:''})).toThrow();});
