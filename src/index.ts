import joplin from 'api';
import { setupPlugin } from './plugin';

joplin.plugins.register({
	onStart: async () => {
		let platform: 'desktop' | 'mobile' = 'desktop';
		try {
			platform = (await joplin.versionInfo()).platform === 'mobile' ? 'mobile' : 'desktop';
		} catch (error) {
			console.info('notebook-multitool: platform unknown, assuming desktop', error);
		}
		await setupPlugin(joplin, { platform });
	},
});
