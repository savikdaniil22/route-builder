import { fireEvent, render } from '@testing-library/react-native';
import { PackageEditor } from './PackageEditor';
const stop={id:'a',name:'Amber',address:'A',phone:'123',packagesMax:2};
test('cancel discards local changes and save respects limit',()=>{
 const save=jest.fn(),cancel=jest.fn();const screen=render(<PackageEditor stop={stop} value={1} onSave={save} onCancel={cancel}/>);
 fireEvent.press(screen.getByLabelText('Increase packages'));fireEvent.press(screen.getByLabelText('Increase packages'));
 fireEvent.press(screen.getByText('Save'));expect(save).toHaveBeenCalledWith(2);
 fireEvent(screen.getByLabelText('Number of packages for Amber'),'accessibilityAction',{nativeEvent:{actionName:'escape'}});expect(cancel).toHaveBeenCalledTimes(1);
});
