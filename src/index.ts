import joplin from 'api';
import { setupPlugin } from './plugin';

joplin.plugins.register({
	onStart: async () => {
		await setupPlugin(joplin);
	},
});
