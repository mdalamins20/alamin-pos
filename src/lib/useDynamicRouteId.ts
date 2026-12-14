'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * Resolves the active entity ID from `?id=...` query parameter cleanly across
 * Next.js dev server and static Firebase Hosting (`output: 'export'`).
 */
export function useDynamicRouteId(): string {
  const searchParams = useSearchParams();
  const queryId = searchParams?.get('id') || '';
  const [resolvedId, setResolvedId] = useState<string>(queryId);

  useEffect(() => {
    if (queryId) {
      setResolvedId(queryId);
      return;
    }
    if (typeof window !== 'undefined') {
      const urlId = new URLSearchParams(window.location.search).get('id');
      if (urlId) {
        setResolvedId(urlId);
      }
    }
  }, [queryId]);

  return resolvedId;
}
