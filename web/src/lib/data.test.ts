// Tessera · tests for the category colours: 15 vivid ones, and a deleted category gives its colour back.
import { describe, expect, it } from 'vitest';
import { CAT_PALETTE, DEFAULT_CATS, freePalette } from './data';

const names = (cats: typeof DEFAULT_CATS) => freePalette(cats).map(p => p.name);

describe('category colours', () => {
  it('are 15 different ones, with no black or grey', () => {
    expect(new Set(CAT_PALETTE.map(p => p.solid)).size).toBe(15);
    CAT_PALETTE.forEach(p => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(p.solid.slice(i, i + 2), 16));
      expect(Math.max(r, g, b) - Math.min(r, g, b), p.name).toBeGreaterThan(60);
    });
  });
  it('offer only the ones not in use', () => {
    expect(names(DEFAULT_CATS)).toEqual(['Magenta', 'Lime', 'Emerald', 'Teal', 'Coral', 'Indigo', 'Brown']);
  });
  it.each(DEFAULT_CATS.map(c => [c.name, c] as const))('come back when %s is deleted', (_, cat) => {
    const left = DEFAULT_CATS.filter(c => c !== cat);
    expect(freePalette(left).map(p => p.solid)).toContain(cat.solid);
    expect(freePalette(left)).toHaveLength(8);
  });
});
