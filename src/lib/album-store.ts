// Raw dedup store: has this album already been picked onto a "New Music #N"
// playlist in a past run? Not Flue's sqlite() adapter from src/db.ts, which
// is reserved for Flue's own durable conversation state.
// No tool/business logic here — that belongs in src/tools/album-store.ts.
//
// This project runs the agent under Node (flue.config.ts target: 'node') but
// runs tests under Bun (bun:test). node:sqlite and bun:sqlite are separate,
// slightly different built-ins (no shared npm package works cleanly under
// both — better-sqlite3's native binding crashes Bun's test runner here), so
// this picks whichever built-in matches the runtime actually executing.
type MinimalDb = {
	exec(sql: string): void;
	prepare(sql: string): { get(...params: unknown[]): unknown; run(...params: unknown[]): void };
	close(): void;
};

async function openDb(dbPath: string): Promise<MinimalDb> {
	if (typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined') {
		const { Database } = await import('bun:sqlite');
		return new Database(dbPath) as unknown as MinimalDb;
	}
	const { DatabaseSync } = await import('node:sqlite');
	return new DatabaseSync(dbPath) as unknown as MinimalDb;
}

export interface SputnikPick {
	reviewUrl: string;
	artist: string;
	album: string;
	tracks: string[];
	pickedAt: string;
}

export interface AlbumStore {
	isSputnikPicked(reviewUrl: string): boolean;
	recordSputnikPick(pick: Omit<SputnikPick, 'pickedAt'>): void;
	close(): void;
}

/** `dbPath` defaults to the on-disk store; pass ':memory:' in tests. */
export async function createAlbumStore(dbPath = './data/albums.db'): Promise<AlbumStore> {
	const db = await openDb(dbPath);
	db.exec(`
		CREATE TABLE IF NOT EXISTS sputnik_picks (
			review_url TEXT PRIMARY KEY,
			artist TEXT NOT NULL,
			album TEXT NOT NULL,
			tracks TEXT NOT NULL,
			picked_at TEXT NOT NULL
		)
	`);

	return {
		isSputnikPicked(reviewUrl) {
			const row = db.prepare('SELECT 1 FROM sputnik_picks WHERE review_url = ?').get(reviewUrl);
			return row != null;
		},
		recordSputnikPick(pick) {
			db.prepare(
				`INSERT INTO sputnik_picks (review_url, artist, album, tracks, picked_at)
				 VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT(review_url) DO UPDATE SET tracks = excluded.tracks, picked_at = excluded.picked_at`,
			).run(pick.reviewUrl, pick.artist, pick.album, JSON.stringify(pick.tracks), new Date().toISOString());
		},
		close() {
			db.close();
		},
	};
}

// Shared instance for the running agent process. ALBUM_STORE_PATH lets tests
// point this at ':memory:' instead of writing to the real data/albums.db.
export const albumStorePromise = createAlbumStore(process.env.ALBUM_STORE_PATH ?? './data/albums.db');
