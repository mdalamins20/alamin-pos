import type { Metadata } from "next";
import "./globals.css";
import StoreProvider from "../components/StoreProvider";
import AppShell from "../components/AppShell";
import { Toaster } from "react-hot-toast";

export const metadata: Metadata = {
  title: "Al-amin POS System",
  description: "Private Multi-Showroom Cloud POS & Business Management System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
