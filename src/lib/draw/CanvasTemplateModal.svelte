<script lang="ts">
	import {
		CANVAS_PRESET_CATEGORIES,
		CANVAS_SIZE_PRESETS,
		type CanvasPresetCategory
	} from './types';

	let {
		open,
		currentWidth,
		currentHeight,
		onSelectSize,
		onClose
	}: {
		open: boolean;
		currentWidth: number;
		currentHeight: number;
		onSelectSize: (width: number, height: number, label?: string) => void;
		onClose: () => void;
	} = $props();

	let activeCategory = $state<'all' | CanvasPresetCategory>('all');
	let customW = $state(960);
	let customH = $state(720);

	$effect(() => {
		if (open) {
			customW = currentWidth;
			customH = currentHeight;
		}
	});

	let filteredPresets = $derived(
		activeCategory === 'all'
			? CANVAS_SIZE_PRESETS
			: CANVAS_SIZE_PRESETS.filter((p) => p.category === activeCategory)
	);

	function getThumbBox(width: number, height: number): { w: number; h: number } {
		const maxW = 46;
		const maxH = 34;
		const scale = Math.min(maxW / width, maxH / height);
		return {
			w: Math.max(12, Math.round(width * scale)),
			h: Math.max(12, Math.round(height * scale))
		};
	}

	function applyCustomSize() {
		const w = Math.min(4096, Math.max(200, Math.round(Number(customW) || 960)));
		const h = Math.min(4096, Math.max(200, Math.round(Number(customH) || 720)));
		onSelectSize(w, h, `사용자 지정 (${w}×${h})`);
		onClose();
	}

	function swapCustomOrientation() {
		const prevW = customW;
		customW = customH;
		customH = prevW;
	}
</script>

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="tpl-backdrop" onclick={onClose}>
		<div
			class="tpl-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="tpl-modal-title"
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
		>
			<div class="tpl-header">
				<div>
					<h2 id="tpl-modal-title">캔버스 사이즈 템플릿</h2>
					<p class="tpl-sub">용도에 맞는 해상도를 선택하거나 직접 크기를 입력하세요</p>
				</div>
				<button type="button" class="tpl-close" onclick={onClose} aria-label="닫기">✕</button>
			</div>

			<!-- Category Tabs -->
			<div class="tpl-tabs" role="tablist" aria-label="템플릿 카테고리">
				<button
					type="button"
					role="tab"
					class="tpl-tab"
					class:active={activeCategory === 'all'}
					aria-selected={activeCategory === 'all'}
					onclick={() => (activeCategory = 'all')}
				>
					전체 ({CANVAS_SIZE_PRESETS.length})
				</button>
				{#each CANVAS_PRESET_CATEGORIES as cat (cat.id)}
					<button
						type="button"
						role="tab"
						class="tpl-tab"
						class:active={activeCategory === cat.id}
						aria-selected={activeCategory === cat.id}
						onclick={() => (activeCategory = cat.id)}
					>
						{cat.label}
					</button>
				{/each}
			</div>

			<!-- Template Grid -->
			<div class="tpl-grid">
				{#each filteredPresets as preset (preset.id)}
					{@const thumb = getThumbBox(preset.width, preset.height)}
					{@const isSelected = currentWidth === preset.width && currentHeight === preset.height}
					<button
						type="button"
						class="tpl-card"
						class:selected={isSelected}
						onclick={() => {
							onSelectSize(preset.width, preset.height, preset.name);
							onClose();
						}}
					>
						<div class="tpl-thumb-stage">
							<div
								class="tpl-thumb-box"
								style="width: {thumb.w}px; height: {thumb.h}px;"
							></div>
						</div>
						<div class="tpl-info">
							<span class="tpl-name">{preset.name}</span>
							<span class="tpl-dims">{preset.width} × {preset.height} · {preset.ratio}</span>
						</div>
					</button>
				{/each}
			</div>

			<!-- Custom Dimensions Bar -->
			<div class="tpl-custom">
				<div class="tpl-custom-title">사용자 지정 크기</div>
				<div class="tpl-custom-inputs">
					<label class="tpl-field">
						<span>너비</span>
						<input type="number" min="200" max="4096" step="10" bind:value={customW} />
					</label>
					<button
						type="button"
						class="tpl-swap-btn"
						onclick={swapCustomOrientation}
						title="가로/세로 전환"
						aria-label="가로 세로 전환"
					>
						⇄
					</button>
					<label class="tpl-field">
						<span>높이</span>
						<input type="number" min="200" max="4096" step="10" bind:value={customH} />
					</label>
					<button type="button" class="tpl-apply-btn" onclick={applyCustomSize}>적용</button>
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	.tpl-backdrop {
		position: fixed;
		inset: 0;
		z-index: 130;
		background: rgba(15, 23, 42, 0.45);
		backdrop-filter: blur(5px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px;
	}

	.tpl-modal {
		width: 100%;
		max-width: 720px;
		max-height: min(86vh, 680px);
		background: #ffffff;
		border: 1px solid #e2e8f0;
		border-radius: 22px;
		box-shadow: 0 28px 60px -12px rgba(15, 23, 42, 0.3);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.tpl-header {
		padding: 20px 24px 14px;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		border-bottom: 1px solid #f1f5f9;
	}

	.tpl-header h2 {
		margin: 0;
		font-size: 19px;
		font-weight: 800;
		color: #0f172a;
	}

	.tpl-sub {
		margin: 4px 0 0;
		font-size: 13px;
		color: #64748b;
	}

	.tpl-close {
		width: 32px;
		height: 32px;
		border: none;
		border-radius: 50%;
		background: #f1f5f9;
		color: #475569;
		font-weight: 700;
		cursor: pointer;
		flex-shrink: 0;
	}

	.tpl-close:hover {
		background: #e2e8f0;
		color: #0f172a;
	}

	.tpl-tabs {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 12px 24px;
		border-bottom: 1px solid #f1f5f9;
		overflow-x: auto;
	}

	.tpl-tab {
		border: 1px solid transparent;
		background: #f8fafc;
		color: #475569;
		font-size: 12.5px;
		font-weight: 700;
		padding: 6px 12px;
		border-radius: 9999px;
		cursor: pointer;
		white-space: nowrap;
		transition: all 0.15s ease;
	}

	.tpl-tab:hover {
		background: #f1f5f9;
		color: #0f172a;
	}

	.tpl-tab.active {
		background: #0f172a;
		color: #ffffff;
	}

	.tpl-grid {
		padding: 16px 24px;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
		overflow-y: auto;
		flex: 1;
	}

	.tpl-card {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 11px 12px;
		border-radius: 14px;
		border: 1.5px solid #e2e8f0;
		background: #ffffff;
		text-align: left;
		cursor: pointer;
		transition: all 0.16s ease;
	}

	.tpl-card:hover {
		border-color: #93c5fd;
		background: #f8fafc;
		transform: translateY(-1px);
	}

	.tpl-card.selected {
		border-color: #2563eb;
		background: #eff6ff;
		box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
	}

	.tpl-thumb-stage {
		width: 52px;
		height: 40px;
		border-radius: 9px;
		background: #f1f5f9;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.tpl-thumb-box {
		background: #ffffff;
		border: 1.5px solid #64748b;
		border-radius: 3px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 8.5px;
		font-weight: 800;
		color: #475569;
		box-shadow: 0 2px 4px rgba(15, 23, 42, 0.08);
	}

	.tpl-card.selected .tpl-thumb-box {
		border-color: #2563eb;
		color: #2563eb;
	}

	.tpl-info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.tpl-name {
		font-size: 13px;
		font-weight: 700;
		color: #0f172a;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.tpl-dims {
		font-size: 11.5px;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		color: #64748b;
	}

	.tpl-custom {
		padding: 14px 24px 18px;
		border-top: 1px solid #e2e8f0;
		background: #f8fafc;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 14px;
		flex-wrap: wrap;
	}

	.tpl-custom-title {
		font-size: 13px;
		font-weight: 800;
		color: #0f172a;
	}

	.tpl-custom-inputs {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.tpl-field {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: #ffffff;
		border: 1px solid #cbd5e1;
		border-radius: 10px;
		padding: 5px 10px;
		font-size: 12px;
		font-weight: 700;
		color: #64748b;
	}

	.tpl-field input {
		width: 68px;
		border: none;
		outline: none;
		font-size: 13px;
		font-weight: 700;
		color: #0f172a;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}

	.tpl-swap-btn {
		width: 32px;
		height: 32px;
		border-radius: 9px;
		border: 1px solid #cbd5e1;
		background: #ffffff;
		color: #334155;
		font-size: 14px;
		font-weight: 700;
		cursor: pointer;
	}

	.tpl-swap-btn:hover {
		background: #f1f5f9;
		color: #0f172a;
	}

	.tpl-apply-btn {
		padding: 8px 16px;
		border: none;
		border-radius: 10px;
		background: #2563eb;
		color: #ffffff;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
	}

	.tpl-apply-btn:hover {
		background: #1d4ed8;
	}

	@media (max-width: 720px) {
		.tpl-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 480px) {
		.tpl-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
