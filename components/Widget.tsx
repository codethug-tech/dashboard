import React from 'react';

type Props = {
  title?: string;
  data?: Record<string, unknown>;
};

export default function Widget({ title = 'Widget', data }: Props) {
  return (
    <div className="h-full w-full rounded bg-zinc-900/80 p-3 text-sm text-white shadow">
      <div className="font-medium">{title}</div>
      <div className="mt-2 text-xs opacity-80">
        <pre className="whitespace-pre-wrap">{JSON.stringify(data ?? {}, null, 2)}</pre>
      </div>
    </div>
  );
}
