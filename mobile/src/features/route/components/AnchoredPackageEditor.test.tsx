import { fireEvent, render } from '@testing-library/react-native';
import { createRef } from 'react';
import { View } from 'react-native';
import { AnchoredPackageEditor, overflowBelow } from './AnchoredPackageEditor';
const stop={id:'a',name:'Amber',address:'A',phone:'123',packagesMax:3};
test('measures how far a panel extends beyond the list viewport',()=>{
 expect(overflowBelow(450,200,100,500)).toBe(58);
 expect(overflowBelow(200,150,100,500)).toBe(0);
});
test('keeps unsaved count local and exposes accessible dismissal',()=>{
 const save=jest.fn(),cancel=jest.fn();const screen=render(<AnchoredPackageEditor stop={stop} value={1} viewport={createRef<View>()} onOverflow={()=>{}} onSave={save} onCancel={cancel}/>);
 fireEvent.press(screen.getByLabelText('Increase packages'));
 fireEvent(screen.getByLabelText('Number of packages for Amber'),'accessibilityAction',{nativeEvent:{actionName:'escape'}});
 expect(cancel).toHaveBeenCalledTimes(1);expect(save).not.toHaveBeenCalled();
});
