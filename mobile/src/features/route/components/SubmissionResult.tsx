import { Pressable, Text, View } from 'react-native';
import type { Submission } from '../../../domain/models';
export function SubmissionResult({
  submission,
  waiting,
  onRetry,
  onEdit,
  onNew,
}: {
  submission: Submission;
  waiting: boolean;
  onRetry: () => void;
  onEdit: () => void;
  onNew: () => void;
}) {
  if (submission.status === 'created')
    return (
      <View>
        <Text accessibilityRole="header">Route created</Text>
        <Text>{submission.routeId}</Text>
        <Pressable onPress={onNew}>
          <Text>Start new route</Text>
        </Pressable>
      </View>
    );
  if (submission.status === 'unknown')
    return (
      <View>
        <Text>The route may have been created. Retrying may create a duplicate.</Text>
        {waiting && <Text>Please wait before retrying</Text>}
        <Pressable disabled={waiting} style={{ opacity: waiting ? 0.5 : 1 }} onPress={onRetry}>
          <Text>Retry anyway</Text>
        </Pressable>
        <Pressable onPress={onEdit}>
          <Text>Edit draft</Text>
        </Pressable>
      </View>
    );
  if (submission.status === 'submitting') return <Text>Sending route…</Text>;
  if (submission.status === 'error')
    return (
      <Text accessibilityRole="alert">
        Unable to create route: {submission.message}
        {waiting ? ' Please wait before trying again.' : ''}
      </Text>
    );
  return null;
}
