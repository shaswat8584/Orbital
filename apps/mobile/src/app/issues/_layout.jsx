import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../lib/theme.js';

export default function IssuesLayout() {
  const { session, user, bootstrapping, signingOut, signOutError } = useAuth();
  const { colors } = useTheme();

  if (bootstrapping || signingOut || signOutError) {
    return null;
  }

  if (!session || !user) {
    return <Redirect href="/login" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
