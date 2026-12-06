// import adapter from '@sveltejs/adapter-auto';
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://svelte.dev/docs/kit/integrations
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// adapter-auto only supports some environments, see https://svelte.dev/docs/kit/adapter-auto for a list.
		// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
		// See https://svelte.dev/docs/kit/adapters for more information about adapters.
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: '404.html', // SPA 라우팅을 위해 필요
			precompress: false,
			strict: true
		}),
		alias: {
			"@/*": "./src/lib/*",
		},
		paths: {
			base:
				process.env.BASE_PATH ??
				(process.argv.includes('dev') || process.env.VERCEL ? '' : '/konva')
		}
	}
};

export default config;
