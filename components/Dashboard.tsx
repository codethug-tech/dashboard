'use client';

import React, { useEffect, useMemo, useState } from 'react';
import * as RGL from 'react-grid-layout';
import type { Layout } from 'react-grid-layout';

import { getSupabaseClient } from '../lib/supabaseClient';
import Widget from './Widget';

type WidgetRow = {
  id: string;
  title?: string;
  data?: Record<string, unknown>;
  layout?: { x: number; y: number; w: number; h: number };
};

const GridLayout = (RGL as any).default ?? RGL;
const WidthProvider = (RGL as any).WidthProvider;
const Grid = WidthProvider ? WidthProvider(GridLayout) : GridLayout;

const DEFAULT_LAYOUT = { x: 0, y: 0, w: 3, h: 3 };

function normalizeLayout(layout: Partial<WidgetRow['layout']> | null | undefined) {
  return {
    x: layout?.x ?? DEFAULT_LAYOUT.x,
    y: layout?.y ?? DEFAULT_LAYOUT.y,
    w: layout?.w ?? DEFAULT_LAYOUT.w,
    h: layout?.h ?? DEFAULT_LAYOUT.h,
  };
}

export default function Dashboard() {
  const [widgets, setWidgets] = useState<WidgetRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>('new');
  const [title, setTitle] = useState<string>('');
  const [dataText, setDataText] = useState<string>('{\n  "label": "New widget"\n}');
  const [formError, setFormError] = useState<string | null>(null);
  const supabase = useMemo(() => getSupabaseClient(), []);

  // load widgets from Supabase
  async function load() {
    if (!supabase) return;
    const { data, error } = await supabase.from('widgets').select('*').order('created_at', { ascending: true });
    if (error) {
      console.error('Error fetching widgets', error);
      return;
    }
    const rows = (data || []).map((r: any) => ({
      id: String(r.id),
      title: r.title ?? 'Widget',
      data: (r.data ?? {}) as Record<string, unknown>,
      layout: normalizeLayout(r.layout),
    }));
    setWidgets(rows);
  }

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    load();

    // Try to subscribe using Supabase Realtime (v2 API). If not available, fall back to polling.
    const anySupabase: any = supabase;
    let unsub: (() => void) | null = null;

    if (anySupabase?.channel) {
      try {
        const channel = anySupabase
          .channel('public:widgets')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'widgets' }, () => {
            if (mounted) load();
          })
          .subscribe();

        unsub = () => {
          try {
            anySupabase.removeChannel(channel);
          } catch (e) {
            console.error(e);
          }
        };
      } catch (e) {
        // fallback
      }
    }

    if (!unsub) {
      const iv = setInterval(() => mounted && load(), 3000);
      unsub = () => clearInterval(iv);
    }

    return () => {
      mounted = false;
      if (unsub) unsub();
    };
  }, [supabase]);

  const layout: Layout[] = useMemo(
    () =>
      widgets.map((w) => ({
        i: w.id,
        ...normalizeLayout(w.layout),
      })),
    [widgets]
  );

  function onLayoutChange(newLayout: Layout[]) {
    if (!supabase) return;
    const updates: { id: string; layout: WidgetRow['layout'] }[] = [];
    setWidgets((prev) =>
      prev.map((w) => {
        const l = newLayout.find((i) => i.i === w.id);
        if (!l) return w;
        const nl = { x: l.x, y: l.y, w: l.w, h: l.h };
        updates.push({ id: w.id, layout: nl });
        return { ...w, layout: nl };
      })
    );
    updates.forEach((u) => {
      supabase
        .from('widgets')
        .update({ layout: u.layout })
        .eq('id', u.id)
        .then((res) => {
          if (res.error) console.error('Failed to save layout', res.error);
        });
    });
  }

  function onSelectChange(value: string) {
    setSelectedId(value);
    setFormError(null);
    if (value === 'new') {
      setTitle('');
      setDataText('{\n  "label": "New widget"\n}');
      return;
    }
    const widget = widgets.find((w) => w.id === value);
    if (widget) {
      setTitle(widget.title ?? '');
      setDataText(JSON.stringify(widget.data ?? {}, null, 2));
    }
  }

  async function onSave() {
    if (!supabase) {
      setFormError('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to save widgets.');
      return;
    }
    setFormError(null);
    if (!title.trim()) {
      setFormError('Title is required.');
      return;
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(dataText);
    } catch (e) {
      console.error(e);
      setFormError('Data must be valid JSON.');
      return;
    }

    if (selectedId === 'new') {
      const { error } = await supabase.from('widgets').insert({
        title: title.trim(),
        data: parsed,
        layout: DEFAULT_LAYOUT,
      });
      if (error) {
        console.error('Error creating widget', error);
        setFormError('Failed to create widget.');
        return;
      }
      setSelectedId('new');
      setTitle('');
      setDataText('{\n  "label": "New widget"\n}');
      return;
    }

    const { error } = await supabase
      .from('widgets')
      .update({ title: title.trim(), data: parsed })
      .eq('id', selectedId);
    if (error) {
      console.error('Error updating widget', error);
      setFormError('Failed to update widget.');
      return;
    }
  }

  if (!supabase) {
    return (
      <div className="w-full">
        <div className="rounded bg-white p-4 text-sm shadow-sm dark:bg-zinc-900">
          Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in <code>.env.local</code> to load widgets.
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-6 flex flex-col gap-4 rounded bg-white p-4 shadow-sm dark:bg-zinc-900">
        <h2 className="text-xl font-semibold">Realtime Dashboard</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm">
            Widget
            <select
              className="rounded border border-zinc-200 bg-white p-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              value={selectedId}
              onChange={(e) => onSelectChange(e.target.value)}
            >
              <option value="new">New widget</option>
              {widgets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title ?? w.id}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Title
            <input
              className="rounded border border-zinc-200 bg-white p-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Widget title"
            />
          </label>
          <div className="flex items-end">
            <button
              className="w-full rounded bg-black px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
              onClick={onSave}
            >
              {selectedId === 'new' ? 'Add widget' : 'Save changes'}
            </button>
          </div>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Data (JSON)
          <textarea
            className="min-h-[120px] rounded border border-zinc-200 bg-white p-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
            value={dataText}
            onChange={(e) => setDataText(e.target.value)}
          />
        </label>
        {formError ? <div className="text-sm text-red-500">{formError}</div> : null}
      </div>
      <Grid
        className="layout"
        layout={layout}
        cols={12}
        rowHeight={60}
        onLayoutChange={onLayoutChange}
        draggableHandle=".widget-drag"
      >
        {widgets.map((w) => (
          <div key={w.id} className="rounded bg-transparent shadow">
            <div className="widget-drag p-1 text-xs text-zinc-400">{w.title}</div>
            <div className="h-full">
              <Widget title={w.title} data={w.data} />
            </div>
          </div>
        ))}
      </Grid>
    </div>
  );
}
