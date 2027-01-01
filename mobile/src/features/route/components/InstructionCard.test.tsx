import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { createPhotoCache } from '../state/photoCache';
import { InstructionCard } from './InstructionCard';

test('long stop name can wrap while quantity remains editable', () => {
  const name = 'Roma Pizza — Central Bus Station branch, 6th floor, next to the north elevator';
  const cache = createPhotoCache({ list: async () => [] }, { maxConcurrent: 2 });
  const screen = render(<InstructionCard item={{ stop: { id: 'a', name, address: 'Road', phone: '123', packagesMax: 4 }, packages: 2, instructions: '' }} photoCache={cache} onFocus={() => {}} onBlur={() => {}} onChange={() => {}} onClear={() => {}} onRemove={() => {}} onPackages={() => {}} />);
  const title = screen.getByText(name);
  expect(title.props.numberOfLines).toBeUndefined();
  const row = StyleSheet.flatten(title.parent?.parent?.props.style);
  expect(row.minHeight).toBe(44);
  expect(row.height).toBeUndefined();
  expect(screen.getByLabelText(`Edit packages for ${name}`)).toBeTruthy();
});

test('visible card heading exposes remove accessibility action without hiding instructions', () => {
  const remove = jest.fn();
  const cache = createPhotoCache({ list: async () => [] }, { maxConcurrent: 2 });
  const screen = render(<InstructionCard item={{ stop: { id: 'a', name: 'Amber', address: 'Road', phone: '123', packagesMax: 4 }, packages: 1, instructions: '' }} photoCache={cache} onFocus={() => {}} onBlur={() => {}} onChange={() => {}} onClear={() => {}} onRemove={remove} onPackages={() => {}} />);
  expect(screen.getByLabelText('Instructions for Amber')).toBeTruthy();
  const heading = screen.getByLabelText('Actions for Amber');
  expect(heading.props.accessibilityActions).toEqual([{ name: 'remove', label: 'Remove from route' }]);
  fireEvent(heading, 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });
  expect(remove).toHaveBeenCalledTimes(1);
});
