import { fireEvent, render } from '@testing-library/react-native';
import { PanResponder, Text } from 'react-native';

import { SwipeToRemove } from './SwipeToRemove';

jest.spyOn(PanResponder, 'create').mockImplementation((handlers) => ({ panHandlers: { onMoveShouldSetResponder: handlers.onMoveShouldSetPanResponder, onResponderRelease: handlers.onPanResponderRelease } } as ReturnType<typeof PanResponder.create>));

const gesture = (dx: number, dy: number) => ({ dx, dy, vx: 0, vy: 0, moveX: 0, moveY: 0, x0: 0, y0: 0, numberActiveTouches: 1, stateID: 1 });
test('right swipe reveals removal and reverse swipe cancels it', () => {
  const remove = jest.fn();
  const screen = render(<SwipeToRemove label="Amber" onRemove={remove}><Text>Card</Text></SwipeToRemove>);
  expect(screen.queryByText('Remove from route')).toBeNull();
  const card = screen.getByTestId('swipe-Amber');
  expect(card.props.onMoveShouldSetResponder({}, gesture(70, 5))).toBe(true);
  expect(card.props.onMoveShouldSetResponder({}, gesture(5, 70))).toBe(false);
  fireEvent(card, 'responderRelease', {}, gesture(70, 5));
  expect(screen.getByText('Remove from route')).toBeTruthy();
  fireEvent(card, 'responderRelease', {}, gesture(-70, 5));
  expect(screen.queryByText('Remove from route')).toBeNull();
  expect(remove).not.toHaveBeenCalled();
});
test('revealed action and accessibility action invoke existing confirmation callback', () => {
  const remove = jest.fn();
  const screen = render(<SwipeToRemove label="Amber" onRemove={remove}><Text>Card</Text></SwipeToRemove>);
  fireEvent(screen.getByTestId('swipe-Amber'), 'responderRelease', {}, gesture(70, 5));
  fireEvent.press(screen.getByLabelText('Remove Amber from route'));
  expect(remove).toHaveBeenCalledTimes(1);
});
test('locked cards cannot reveal or invoke removal', () => {
  const remove = jest.fn();
  const screen = render(<SwipeToRemove label="Amber" onRemove={remove} disabled><Text>Card</Text></SwipeToRemove>);
  expect(screen.getByTestId('swipe-Amber').props.onMoveShouldSetResponder({}, gesture(70, 5))).toBe(false);
  expect(remove).not.toHaveBeenCalled();
});
