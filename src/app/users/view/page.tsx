import { Suspense } from 'react';
import UserPerformanceClient from './UserPerformanceClient';

export default function Page() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading...</div>}>
      <UserPerformanceClient />
    </Suspense>
  );
}
