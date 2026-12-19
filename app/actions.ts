'use server';

import { revalidatePath } from 'next/cache';
import { getStructure, ingestWindow, learnBaselineFor, createStructure } from '@/lib/store';
import { mulberry32, synthWindow } from '@/lib/demo';

export async function learnBaselineAction(formData: FormData) {
  const id = String(formData.get('id'));
  await learnBaselineFor(id, Number(formData.get('hours') ?? 24));
  revalidatePath(`/s/${id}`);
  revalidatePath('/');
}

export async function simulateAction(formData: FormData) {
  const id = String(formData.get('id'));
  const kind = String(formData.get('kind') ?? 'impact');
  const structure = await getStructure(id);
  if (!structure) return;
  const rng = mulberry32((Date.now() & 0xffffffff) >>> 0);
  const axes = (['x', 'y', 'z'] as const).map((axis) => ({
    axis,
    samples: kind === 'impact'
      ? synthWindow({ tones: [{ f: 4.6, a: 1 }], rms: 0.0024, rng, impactPeak: axis === 'z' ? 0.55 : 0.25 })
      : synthWindow({ tones: [{ f: 3.85, a: 1 }], rms: 0.0062, rng }),
  }));
  await ingestWindow({ structure, axes, source: 'api' });
  revalidatePath(`/s/${id}`);
  revalidatePath('/');
}

export async function createStructureAction(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim();
  if (!name) return;
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'structure';
  await createStructure({ id, name, kind: String(formData.get('kind') ?? 'Structure'), location: String(formData.get('location') ?? '') });
  revalidatePath('/');
}
