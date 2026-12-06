<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/stores';

	let { children } = $props();
</script>

<header class="navbar">
	<div class="nav-content">
		<a href="{base}/" class="logo">
			<span class="logo-mark" aria-hidden="true">
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M12 19l7-7 3 3-7 7-3-3z" />
					<path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
					<path d="M2 2l7.586 7.586" />
					<circle cx="11" cy="11" r="2" />
				</svg>
			</span>
			<span>Yumi Draw</span>
		</a>

		<nav class="menu" aria-label="주 메뉴">
			<a href="{base}/" class="nav-link" class:active={$page.route.id === '/'}>홈</a>
			<a href="{base}/draw/" class="nav-link" class:active={$page.route.id === '/draw'}>
				그리기 보드
			</a>
		</nav>
	</div>
</header>

<main class="page-content">
	{@render children()}
</main>

<style>
	:global(*),
	:global(*::before),
	:global(*::after) {
		box-sizing: border-box;
	}

	:global(html),
	:global(body) {
		margin: 0;
		padding: 0;
		background-color: #f8fafc;
		color: #0f172a;
		-webkit-font-smoothing: antialiased;
	}

	:global(body),
	:global(button),
	:global(input),
	:global(select) {
		font-family: 'Asta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
		font-optical-sizing: auto;
		font-style: normal;
	}

	.navbar {
		position: sticky;
		top: 0;
		z-index: 100;
		height: 56px;
		background-color: rgba(255, 255, 255, 0.88);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border-bottom: 1px solid #e2e8f0;
		width: 100%;
	}

	.nav-content {
		max-width: 1280px;
		margin: 0 auto;
		padding: 0 20px;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.logo {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 19px;
		font-weight: 800;
		color: #0f172a;
		text-decoration: none;
		letter-spacing: -0.4px;
	}

	.logo-mark {
		width: 34px;
		height: 34px;
		border-radius: 10px;
		background: linear-gradient(135deg, #2563eb, #7c3aed);
		color: white;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 4px 10px -2px rgba(37, 99, 235, 0.35);
	}

	.menu {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.nav-link {
		font-size: 14px;
		font-weight: 600;
		color: #64748b;
		text-decoration: none;
		padding: 7px 14px;
		border-radius: 9999px;
		transition: all 0.18s ease;
	}

	.nav-link:hover {
		color: #0f172a;
		background-color: #f1f5f9;
	}

	.nav-link.active {
		color: #2563eb;
		background-color: #eff6ff;
	}

	.page-content {
		display: flex;
		flex-direction: column;
		min-height: calc(100vh - 56px);
	}
</style>