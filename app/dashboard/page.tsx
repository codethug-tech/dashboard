import React from 'react';
import Dashboard from '../../components/Dashboard';

export const metadata = {
  title: 'Dashboard',
};

export default function Page() {
  return (
    <main className="min-h-screen bg-zinc-100 p-6 dark:bg-black">
      <div className="mx-auto max-w-7xl">
        <Dashboard />
      </div>
    </main>
  );
}
