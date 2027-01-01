/* eslint-disable @typescript-eslint/no-require-imports, react/display-name */
import { render } from '@testing-library/react-native';
import RootLayout from '../app/_layout';

jest.mock('expo-router', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Stack = ({ children }: { children: React.ReactNode }) => <View>{children}</View>;
  Stack.Screen = ({ name, options }: { name: string; options: { gestureEnabled?: boolean } }) => <View testID={name} accessibilityValue={{ text: String(options.gestureEnabled) }} />;
  return { Stack };
});
jest.mock('@/bootstrap/providers', () => ({ AppProviders: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

test('disables the system back gesture on the instructions screen', () => {
  const screen = render(<RootLayout />);
  expect(screen.getByTestId('instructions').props.accessibilityValue.text).toBe('false');
});
