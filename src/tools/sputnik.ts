// Flue tools wrapping the raw Sputnikmusic client (src/lib/sputnik.ts).
import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import { albumStorePromise } from '../lib/album-store.ts';
import { fetchAlbumReview, fetchBestNewMusic } from '../lib/sputnik.ts';

const BestNewMusicEntry = v.object({
	artist: v.string(),
	album: v.string(),
	url: v.string(),
});

export const sputnikListBestNewMusic = defineTool({
	name: 'sputnik_list_best_new_music',
	description:
		'Listaa Sputnikmusicin "Best New Music" -sivun tämänhetkiset albumit: artisti, albumin nimi ' +
		'ja arvostelun URL. URL kelpaa suoraan sputnik_get_album_review-kutsuun, jos haluat kappale- ' +
		'ja arvosanatiedot yksittäiseltä levyltä. Albumit jotka on jo aiemmalla ajolla poimittu ' +
		'soittolistalle (sputnik_record_pick-kutsun jälkeen) EIVÄT ole tässä listassa — dedup on ' +
		'automaattinen, sinun ei tarvitse itse tarkistaa onko albumi jo käsitelty.',
	input: v.object({}),
	output: v.object({ albums: v.array(BestNewMusicEntry) }),
	async run() {
		const [entries, albumStore] = await Promise.all([fetchBestNewMusic(), albumStorePromise]);
		const unpicked = entries.filter((entry) => !albumStore.isSputnikPicked(entry.url));
		return { output: { albums: unpicked } };
	},
});

export const sputnikRecordPick = defineTool({
	name: 'sputnik_record_pick',
	description:
		'Merkitse yksi albumi käsitellyksi dedup-kantaan, niin sputnik_list_best_new_music ei enää ' +
		'näytä sitä tulevilla ajoilla. Kutsu tätä AINA albumin käsittelyn lopuksi, riippumatta siitä ' +
		'löytyikö kappaleita Apple Musicista vai ei — anna tracks-kenttään tyhjä lista [] jos yhtään ' +
		'kappaletta ei lisätty soittolistalle.',
	input: v.object({
		reviewUrl: v.pipe(v.string(), v.minLength(1)),
		artist: v.string(),
		album: v.string(),
		tracks: v.array(v.string()),
	}),
	output: v.object({ recorded: v.boolean() }),
	async run({ data }) {
		const albumStore = await albumStorePromise;
		albumStore.recordSputnikPick(data);
		return { output: { recorded: true } };
	},
});

const MentionedTrack = v.object({ artist: v.string(), track: v.string() });

export const sputnikGetAlbumReview = defineTool({
	name: 'sputnik_get_album_review',
	description:
		'Hae yhden albumin täysi Sputnikmusic-arvostelu URL:sta (saatu sputnik_list_best_new_musicilta). ' +
		'Palauttaa arvosanan (0-100), koko arvostelutekstin, arvostelussa mainitut kappaleet ' +
		'(artist+track-pareina — HUOM: näissä voi olla myös mainintoja muilta levyiltä, ei pelkkiä tämän ' +
		'albumin bangereita, päättele itse arvostelutekstistä mitkä ovat parhaita) ja kuuntelijoiden ' +
		'kommentteja.',
	input: v.object({ url: v.pipe(v.string(), v.minLength(1)) }),
	output: v.object({
		artist: v.string(),
		album: v.string(),
		rating: v.number(),
		reviewText: v.string(),
		mentionedTracks: v.array(MentionedTrack),
		listenerNotes: v.array(v.string()),
	}),
	async run({ data }) {
		const review = await fetchAlbumReview(data.url);
		return { output: review };
	},
});
