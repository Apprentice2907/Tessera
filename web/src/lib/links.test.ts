// Tessera · tests for what's typed on a notes folder's page: the name and the link are told apart. All made up.
import { describe, expect, it } from 'vitest';
import { readLink, siteOf } from './links';

describe('a link typed for a folder’s page', () => {
  it.each([
    ['https://github.com/you/project', 'you/project', 'https://github.com/you/project'],
    ['github.com/you/project/issues/12', 'you/project #12', 'https://github.com/you/project/issues/12'],
    ['github.com/you/project/blob/main/docs/GUIDE.md', 'you/project GUIDE.md', 'https://github.com/you/project/blob/main/docs/GUIDE.md'],
    ['Parser fix github.com/you/project', 'Parser fix', 'https://github.com/you/project'],
    ['Parser fix: https://github.com/you/project', 'Parser fix', 'https://github.com/you/project'],
    ['https://docs.example.org/start - the guide', 'the guide', 'https://docs.example.org/start'],
  ])('%s', (raw, name, url) => { expect(readLink(raw)).toEqual({ name, url }); expect(readLink(raw, true)).toEqual({ name, url }); });

  it('keeps a name with a dot in it as a name', () => {
    expect(readLink('Fix Node.js types')).toEqual({ name: 'Fix Node.js types' });
    expect(readLink('Sort src/app.ts first')).toEqual({ name: 'Sort src/app.ts first' });
  });
  it('takes a bare address in the Links list, the last one if a name looks like one too', () => {
    expect(readLink('example.org', true)).toEqual({ name: 'example.org', url: 'https://example.org/' });
    expect(readLink('Node.js docs nodejs.org', true)).toEqual({ name: 'Node.js docs', url: 'https://nodejs.org/' });
  });
  it('gives no link when there’s none, or when it isn’t a web page', () => {
    expect(readLink('just some words', true).url).toBeUndefined();
    expect(readLink('javascript:alert(1)', true).url).toBeUndefined();
    expect(readLink('file:///C:/notes.txt', true).url).toBeUndefined();
  });
  it('says which site a link is on', () => { expect(siteOf('https://www.example.org/a')).toBe('example.org'); expect(siteOf('nonsense')).toBe(''); });
});
