'use client';

/**
 * Pass-through wrapper: the persistent Sidebar, Auth Guard, and Offline Banner
 * are now mounted ONCE in root `AppShell` (`src/app/layout.tsx`) so switching
 * pages never unmounts the Sidebar, never resets scroll, and never triggers
 * redundant Firestore reads.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
