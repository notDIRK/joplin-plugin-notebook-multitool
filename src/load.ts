import type Joplin from 'api/Joplin';
import { ModelType } from 'api/types';
import { META_KEY, ReadMeta, metaFromUserData, readMeta } from './meta';
import { FolderEntry, liveFolders } from './view';
import { HIERARCHY_KEY, hierarchyFromUserData, readHierarchy, ReadHierarchy } from './hierarchy';

export const PLUGIN_ID = 'io.github.notdirk.notebook-multitool';
const PAGE_SIZE = 100;
const FIELDS = ['id', 'parent_id', 'title', 'updated_time', 'deleted_time', 'share_id', 'user_data'];

export interface Loaded {
	folders: FolderEntry[];
	metas: Map<string, ReadMeta>;
	/** Subpages (0.4) per notebook. */
	hierarchies: Map<string, ReadHierarchy>;
}

/** All notebooks that are not in the trash, with their plugin data. */
export async function loadFolders(joplin: Pick<Joplin, 'data'>): Promise<Loaded> {
	const all: FolderEntry[] = [];
	for (let page = 1; ; page++) {
		const result = await joplin.data.get(['folders'], { fields: FIELDS, page, limit: PAGE_SIZE });
		all.push(...(result?.items ?? []));
		if (!result?.has_more) break;
	}
	const folders = liveFolders(all);
	const metas = new Map<string, ReadMeta>();
	const hierarchies = new Map<string, ReadHierarchy>();
	for (const f of folders) {
		if (typeof f.user_data === 'string') {
			metas.set(f.id, metaFromUserData(f.user_data, PLUGIN_ID));
			hierarchies.set(f.id, hierarchyFromUserData(f.user_data, PLUGIN_ID));
		} else {
			metas.set(f.id, readMeta(await joplin.data.userDataGet(ModelType.Folder, f.id, META_KEY)));
			hierarchies.set(f.id, readHierarchy(await joplin.data.userDataGet(ModelType.Folder, f.id, HIERARCHY_KEY)));
		}
	}
	return { folders, metas, hierarchies };
}
