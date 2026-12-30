import { Readable } from 'node:stream';
import { createReadStream, rmSync } from 'node:fs';
import { freshCopy } from '$lib/server/backup.js';
import { today } from '$lib/dates.js';

/** Descarrega uma cópia consistente da base de dados (pode substituir data/marmita.db). */
export function GET() {
	const file = freshCopy();
	try {
		const stream = createReadStream(file);
		stream.once('close', () => rmSync(file, { force: true }));
		return new Response(/** @type {ReadableStream} */ (Readable.toWeb(stream)), {
			headers: {
				'content-type': 'application/vnd.sqlite3',
				'content-disposition': `attachment; filename="marmita-${today()}.db"`,
				'cache-control': 'no-store'
			}
		});
	} catch (error) {
		rmSync(file, { force: true });
		throw error;
	}
}
