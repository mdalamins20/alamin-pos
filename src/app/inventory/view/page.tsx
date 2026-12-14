import { Suspense } from 'react';
import EditProductClient from './EditProductClient';

export default function Page() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading...</div>}>
      <EditProductClient />
    </Suspense>
  );
}
