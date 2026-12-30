// Tessera · tests for the park's sheet of drawings: every pet, pose and toy must be on it, and the pets keep their sizes.
import { expect, it } from 'vitest';
import info from '../assets/park.json';

const [wide, tall] = info.size, [w, h] = info.cell, below = info.pets.length * h;
it('has a frame for every pet in every pose', () => { for (const [from, n] of Object.values(info.poses)) expect((from + n) * w).toBeLessThanOrEqual(wide); expect(below).toBeLessThan(tall); });
it('keeps its toys on the sheet, below the pets', () => { for (const [x, y, tw, th] of Object.values(info.toys)) { expect(x + tw).toBeLessThanOrEqual(wide); expect(y + th).toBeLessThanOrEqual(tall); expect(y).toBeGreaterThanOrEqual(below); } });
it('has the panda biggest, and the shiba the smallest dog', () => {
  const size = Object.fromEntries(Object.entries(info.pet).map(([k, [a, b]]) => [k, a * b])), dogs = ['shiba', 'husky', 'lab', 'wolf'];
  for (const k of dogs) expect(size.panda).toBeGreaterThan(size[k]);
  for (const k of dogs.slice(1)) expect(size[k]).toBeGreaterThan(size.shiba);
});
