import { describe, expect, test } from 'bun:test';
import { createAlbumStore } from '../src/lib/album-store.ts';

describe('album-store', () => {
	test('isSputnikPicked is false for an unseen url', async () => {
		const store = await createAlbumStore(':memory:');
		expect(store.isSputnikPicked('https://www.sputnikmusic.com/review/1/x/')).toBe(false);
	});

	test('recordSputnikPick makes isSputnikPicked true for that url', async () => {
		const store = await createAlbumStore(':memory:');
		store.recordSputnikPick({ reviewUrl: 'https://www.sputnikmusic.com/review/1/x/', artist: 'A', album: 'B', tracks: ['T1'] });
		expect(store.isSputnikPicked('https://www.sputnikmusic.com/review/1/x/')).toBe(true);
		expect(store.isSputnikPicked('https://www.sputnikmusic.com/review/2/other/')).toBe(false);
	});

	test('recording the same url twice does not throw and keeps it picked (upsert)', async () => {
		const store = await createAlbumStore(':memory:');
		const url = 'https://www.sputnikmusic.com/review/1/x/';
		store.recordSputnikPick({ reviewUrl: url, artist: 'A', album: 'B', tracks: [] });
		store.recordSputnikPick({ reviewUrl: url, artist: 'A', album: 'B', tracks: ['T1', 'T2'] });
		expect(store.isSputnikPicked(url)).toBe(true);
	});

	test('each store instance is isolated (separate in-memory db)', async () => {
		const storeA = await createAlbumStore(':memory:');
		const storeB = await createAlbumStore(':memory:');
		storeA.recordSputnikPick({ reviewUrl: 'https://www.sputnikmusic.com/review/1/x/', artist: 'A', album: 'B', tracks: [] });
		expect(storeB.isSputnikPicked('https://www.sputnikmusic.com/review/1/x/')).toBe(false);
	});
});
