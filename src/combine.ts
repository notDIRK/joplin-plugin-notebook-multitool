/**
 * Combining notes (0.3): a note dropped on another one. The new note holds both
 * texts, each below its title as a heading; the target comes first.
 * Attachments are links (:/id) and stay valid in the copy.
 */
export interface CombineSource {
	title: string;
	body: string;
}

export function combineBody(parts: CombineSource[], untitled: string): string {
	return parts
		.map(p => {
			const title = p.title.replace(/\s+/g, ' ').trim() || untitled;
			const body = p.body.replace(/^\s*\n/, '').replace(/\s+$/, '');
			return body ? `# ${title}\n\n${body}\n` : `# ${title}\n`;
		})
		.join('\n');
}
