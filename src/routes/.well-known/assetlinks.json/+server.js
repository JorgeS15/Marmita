import { env } from '$env/dynamic/private';
import { assetLinks } from '$lib/server/android.js';

/** Digital Asset Links para a app Android (ver README, "App Android"). */
export function GET() {
	return new Response(JSON.stringify(assetLinks(env), null, 2), {
		headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' }
	});
}
