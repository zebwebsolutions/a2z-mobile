import { Redirect } from 'expo-router';
import { useAuthStore } from '@/src/store/auth.store';

export default function Index() {
  const token = useAuthStore((s) => s.token);
  const hydrated = useAuthStore((s) => s.hydrated);

  // Don't redirect until auth state is known — avoids double-redirect race
  // with _layout.tsx's own redirect effect.
  if (!hydrated) return null;

  if (token) {
    return <Redirect href="/(tabs)/sales" />;
  }

  return <Redirect href="/auth/login" />;
}