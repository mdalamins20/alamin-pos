import { Suspense } from 'react';
import EditShopClient from './EditShopClient';

export default function Page() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading...</div>}>
      <EditShopClient />
    </Suspense>
  );
}
