/**
 * Virtual notebooks, synced (0.3).
 *
 * Plugin settings do not sync, so each virtual notebook is stored as its own
 * Joplin tag: a tag without notes, with the search as the plugin's user data.
 * Joplin lists only tags that have notes (sidebar and tag suggestions), so these
 * tags stay out of sight, but they sync like every tag.
 *
 * One tag per virtual notebook, not one list on one item: Joplin's sync keeps
 * the newer copy of an item as a whole, so two devices adding a virtual notebook
 * at the same time would otherwise lose one of them.
 */
import type Joplin from 'api/Joplin';
import { ModelType } from 'api/types';
import { MAX_SEARCHES, newSearch, SavedSearch } from './extra';

/** Title prefix of our tags. Tag titles must be unique; the rest is random. */
export const STORE_TAG_PREFIX = 'notebook-multitool.virtual.';
/** User data key on the tag. */
export const SEARCH_KEY = 'search';
/** Format of the stored value; a newer one is shown by nobody and left alone. */
export const STORE_VERSION = 1;

type DataApi = Pick<Joplin, 'data'>;

export const isStoreTag = (title: unknown) => typeof title === 'string' && title.startsWith(STORE_TAG_PREFIX);

interface Cached { updated: number; search: SavedSearch | null }

/** Reads the virtual notebooks; the user data of a tag is read again only when the tag changed. */
export class SearchStore {
	private cache = new Map<string, Cached>();

	constructor(private joplin: DataApi) {}

	/** All tags of the profile, split into normal tags and our hidden ones. */
	async loadAll(): Promise<{ tags: { id: string; title: string }[]; searches: SavedSearch[]; storeIds: string[] }> {
		const all: any[] = [];
		for (let page = 1; page <= 50; page++) {
			const res = await this.joplin.data.get(['tags'], { fields: ['id', 'title', 'updated_time'], page, limit: 100 });
			all.push(...(res?.items ?? []));
			if (!res?.has_more) break;
		}
		const tags: { id: string; title: string }[] = [];
		const searches: SavedSearch[] = [];
		const seen = new Set<string>();
		for (const tag of all) {
			if (typeof tag?.id !== 'string' || typeof tag?.title !== 'string') continue;
			if (!isStoreTag(tag.title)) {
				tags.push({ id: tag.id, title: tag.title });
				continue;
			}
			seen.add(tag.id);
			const updated = Number(tag.updated_time) || 0;
			let entry = this.cache.get(tag.id);
			if (!entry || entry.updated !== updated) {
				entry = { updated, search: await this.read(tag.id) };
				this.cache.set(tag.id, entry);
			}
			if (entry.search && searches.length < MAX_SEARCHES) searches.push(entry.search);
		}
		for (const id of [...this.cache.keys()]) if (!seen.has(id)) this.cache.delete(id);
		return { tags, searches, storeIds: [...seen] };
	}

	private async read(id: string): Promise<SavedSearch | null> {
		try {
			const value: any = await this.joplin.data.userDataGet(ModelType.Tag, id, SEARCH_KEY);
			if (!value || typeof value !== 'object' || value.v !== STORE_VERSION) return null;
			return newSearch(value.name, value.query, id);
		} catch {
			return null;
		}
	}

	/** Creates a virtual notebook; if its data cannot be stored, the tag is removed again. */
	async create(name: string, query: string): Promise<string> {
		const random = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
		const tag = await this.joplin.data.post(['tags'], null, { title: `${STORE_TAG_PREFIX}${random}` });
		try {
			await this.write(tag.id, name, query);
		} catch (error) {
			try {
				await this.joplin.data.delete(['tags', tag.id]);
			} catch {
				// Best effort: an empty hidden tag shows nowhere.
			}
			throw error;
		}
		return tag.id;
	}

	async write(id: string, name: string, query: string): Promise<void> {
		await this.joplin.data.userDataSet(ModelType.Tag, id, SEARCH_KEY, { v: STORE_VERSION, name, query });
		this.cache.delete(id);
	}

	async remove(id: string): Promise<void> {
		await this.joplin.data.delete(['tags', id]);
		this.cache.delete(id);
	}
}
