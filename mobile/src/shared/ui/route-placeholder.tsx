import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fontFamilies, radii, spacing, typography } from '@/shared/theme/tokens';

type Props = PropsWithChildren<{ message: string }>;

export function RoutePlaceholder({ message, children }: Props) {
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.message}>{message}</Text>
      </View>
      <View style={styles.actions}>{children}</View>
    </SafeAreaView>
  );
}

export const placeholderStyles = StyleSheet.create({
  button: {
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.control,
    borderRadius: radii.button,
    backgroundColor: colors.accent,
  },
  buttonText: {
    ...typography.body,
    color: colors.surface,
    fontFamily: fontFamilies.strong,
  },
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    padding: spacing.screen,
    gap: spacing.section,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.screen,
  },
  message: {
    ...typography.body,
    color: colors.text,
    fontFamily: fontFamilies.body,
  },
  actions: {
    paddingTop: spacing.section,
  },
});
