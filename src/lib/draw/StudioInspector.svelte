<script lang="ts">
	import {
		BACKGROUND_OPTIONS,
		COLOR_PALETTE_GROUPS,
		type CanvasBackground,
		type StrokeDash,
		type ToolType
	} from './types';

	let {
		effectiveTool,
		activeToolLabel,
		currentColor,
		activeWidth,
		currentOpacity,
		strokeDash,
		shapeFillEnabled,
		rectCornerRadius,
		recentColors,
		canvasWidth,
		canvasHeight,
		activeTemplateName,
		background,
		showGrid,
		gridSpacing,
		onColorChange,
		onWidthChange,
		onOpacityChange,
		onDashChange,
		onShapeFillChange,
		onCornerRadiusChange,
		onBackgroundChange,
		onGridToggle,
		onGridSpacingChange,
		onOpenTemplates,
		onSwapOrientation
	}: {
		effectiveTool: ToolType;
		activeToolLabel: string;
		currentColor: string;
		activeWidth: number;
		currentOpacity: number;
		strokeDash: StrokeDash;
		shapeFillEnabled: boolean;
		rectCornerRadius: number;
		recentColors: string[];
		canvasWidth: number;
		canvasHeight: number;
		activeTemplateName: string;
		background: CanvasBackground;
		showGrid: boolean;
		gridSpacing: number;
		onColorChange: (hex: string) => void;
		onWidthChange: (width: number) => void;
		onOpacityChange: (opacity: number) => void;
		onDashChange: (dash: StrokeDash) => void;
		onShapeFillChange: (filled: boolean) => void;
		onCornerRadiusChange: (radius: number) => void;
		onBackgroundChange: (bg: CanvasBackground) => void;
		onGridToggle: () => void;
		onGridSpacingChange: (spacing: number) => void;
		onOpenTemplates: () => void;
		onSwapOrientation: () => void;
	} = $props();

	const WIDTH_PRESETS = [2, 5, 12, 24, 40];
	const OPACITY_PRESETS = [0.25, 0.5, 1];
	const GRID_SPACINGS = [16, 32, 64];

	let activePaletteId = $state('default');
	let hexDraft = $state('#2563eb');

	$effect(() => {
		hexDraft = currentColor.toUpperCase();
	});

	let activePalette = $derived(
		COLOR_PALETTE_GROUPS.find((g) => g.id === activePaletteId) ?? COLOR_PALETTE_GROUPS[0]
	);

	let isColorDisabled = $derived(effectiveTool === 'eraser' || effectiveTool === 'hand');
	let supportsDash = $derived(
		effectiveTool === 'pen' ||
			effectiveTool === 'line' ||
			effectiveTool === 'arrow' ||
			effectiveTool === 'rect' ||
			effectiveTool === 'ellipse'
	);
	let supportsOpacity = $derived(
		effectiveTool !== 'eraser' && effectiveTool !== 'hand' && effectiveTool !== 'eyedropper'
	);

	let previewDashArray = $derived.by(() => {
		if (!supportsDash || strokeDash === 'solid') return undefined;
		if (strokeDash === 'dashed') return '10 7';
		return '2 7';
	});

	function commitHexInput() {
		const normalized = hexDraft.trim().startsWith('#') ? hexDraft.trim() : `#${hexDraft.trim()}`;
		if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
			onColorChange(normalized.toLowerCase());
		} else {
			hexDraft = currentColor.toUpperCase();
		}
	}
</script>

<aside class="inspector-panel" aria-label="도구 및 캔버스 속성">
	<!-- Section 1: Tool Properties -->
	<section class="insp-section">
		<div class="insp-head">
			<span class="insp-title">도구 속성</span>
			<span class="insp-badge">{activeToolLabel}</span>
		</div>

		<!-- Live Stroke Preview -->
		<div class="stroke-preview-box" class:dark-preview={background === 'dark'}>
			<svg viewBox="0 0 220 44" width="100%" height="44" aria-hidden="true">
				{#if effectiveTool === 'eraser'}
					<circle
						cx="110"
						cy="22"
						r={Math.min(18, Math.max(4, activeWidth / 2))}
						fill="rgba(255,255,255,0.65)"
						stroke="#475569"
						stroke-width="1.5"
						stroke-dasharray="4 3"
					/>
				{:else if effectiveTool === 'rect'}
					<rect
						x="46"
						y="9"
						width="128"
						height="26"
						rx={Math.min(12, rectCornerRadius / 2)}
						fill={shapeFillEnabled ? currentColor : 'none'}
						stroke={currentColor}
						stroke-width={Math.min(10, Math.max(1.5, activeWidth * 0.5))}
						stroke-dasharray={previewDashArray}
						opacity={currentOpacity}
					/>
				{:else if effectiveTool === 'ellipse'}
					<ellipse
						cx="110"
						cy="22"
						rx="64"
						ry="13"
						fill={shapeFillEnabled ? currentColor : 'none'}
						stroke={currentColor}
						stroke-width={Math.min(10, Math.max(1.5, activeWidth * 0.5))}
						stroke-dasharray={previewDashArray}
						opacity={currentOpacity}
					/>
				{:else if effectiveTool === 'arrow'}
					<line
						x1="28"
						y1="22"
						x2="182"
						y2="22"
						stroke={currentColor}
						stroke-width={Math.min(10, Math.max(1.5, activeWidth * 0.55))}
						stroke-linecap="round"
						stroke-dasharray={previewDashArray}
						opacity={currentOpacity}
					/>
					<polygon
						points="194,22 176,13 176,31"
						fill={currentColor}
						opacity={currentOpacity}
					/>
				{:else if effectiveTool === 'line'}
					<line
						x1="26"
						y1="22"
						x2="194"
						y2="22"
						stroke={currentColor}
						stroke-width={Math.min(12, Math.max(1.5, activeWidth * 0.55))}
						stroke-linecap="round"
						stroke-dasharray={previewDashArray}
						opacity={currentOpacity}
					/>
				{:else}
					<path
						d="M 24 26 Q 74 8, 110 22 T 196 18"
						fill="none"
						stroke={currentColor}
						stroke-width={Math.min(16, Math.max(1.5, activeWidth * 0.55))}
						stroke-linecap="round"
						stroke-dasharray={previewDashArray}
						opacity={currentOpacity}
					/>
				{/if}
			</svg>
		</div>

		<!-- Width Slider + Presets -->
		<div class="control-block">
			<div class="control-row">
				<span class="control-label">굵기</span>
				<span class="control-val">{activeWidth}px</span>
			</div>
			<input
				type="range"
				min="1"
				max="60"
				value={activeWidth}
				oninput={(e) => onWidthChange(Number((e.currentTarget as HTMLInputElement).value))}
				class="insp-slider"
				aria-label="브러시 굵기"
			/>
			<div class="chip-row">
				{#each WIDTH_PRESETS as size (size)}
					<button
						type="button"
						class="mini-chip"
						class:active={activeWidth === size}
						onclick={() => onWidthChange(size)}
					>
						{size}
					</button>
				{/each}
			</div>
		</div>

		<!-- Opacity Slider + Presets -->
		{#if supportsOpacity}
			<div class="control-block">
				<div class="control-row">
					<span class="control-label">투명도</span>
					<span class="control-val">{Math.round(currentOpacity * 100)}%</span>
				</div>
				<input
					type="range"
					min="0.1"
					max="1"
					step="0.05"
					value={currentOpacity}
					oninput={(e) => onOpacityChange(Number((e.currentTarget as HTMLInputElement).value))}
					class="insp-slider"
					aria-label="투명도"
				/>
				<div class="chip-row">
					{#each OPACITY_PRESETS as op (op)}
						<button
							type="button"
							class="mini-chip"
							class:active={Math.abs(currentOpacity - op) < 0.03}
							onclick={() => onOpacityChange(op)}
						>
							{Math.round(op * 100)}%
						</button>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Stroke Style (Solid / Dashed / Dotted) -->
		{#if supportsDash}
			<div class="control-block">
				<div class="control-row">
					<span class="control-label">선 스타일</span>
				</div>
				<div class="seg-group" role="group" aria-label="선 스타일">
					<button
						type="button"
						class="seg-btn"
						class:active={strokeDash === 'solid'}
						onclick={() => onDashChange('solid')}
					>
						실선
					</button>
					<button
						type="button"
						class="seg-btn"
						class:active={strokeDash === 'dashed'}
						onclick={() => onDashChange('dashed')}
					>
						파선
					</button>
					<button
						type="button"
						class="seg-btn"
						class:active={strokeDash === 'dotted'}
						onclick={() => onDashChange('dotted')}
					>
						점선
					</button>
				</div>
			</div>
		{/if}

		<!-- Shape Fill & Corner Radius -->
		{#if effectiveTool === 'rect' || effectiveTool === 'ellipse'}
			<div class="control-block">
				<div class="control-row">
					<span class="control-label">도형 스타일</span>
				</div>
				<div class="seg-group">
					<button
						type="button"
						class="seg-btn"
						class:active={!shapeFillEnabled}
						onclick={() => onShapeFillChange(false)}
					>
						외곽선
					</button>
					<button
						type="button"
						class="seg-btn"
						class:active={shapeFillEnabled}
						onclick={() => onShapeFillChange(true)}
					>
						채움
					</button>
				</div>
			</div>
		{/if}

		{#if effectiveTool === 'rect'}
			<div class="control-block">
				<div class="control-row">
					<span class="control-label">모서리 둥글기</span>
					<span class="control-val">{rectCornerRadius}px</span>
				</div>
				<input
					type="range"
					min="0"
					max="48"
					step="2"
					value={rectCornerRadius}
					oninput={(e) => onCornerRadiusChange(Number((e.currentTarget as HTMLInputElement).value))}
					class="insp-slider"
					aria-label="사각형 모서리 둥글기"
				/>
			</div>
		{/if}
	</section>

	<!-- Section 2: Colors & Palettes -->
	<section class="insp-section" class:dimmed={isColorDisabled}>
		<div class="insp-head">
			<span class="insp-title">색상 팔레트</span>
			<span class="hex-tag">{currentColor.toUpperCase()}</span>
		</div>

		<div class="color-input-bar">
			<label class="native-swatch" style="background-color: {currentColor}" title="색상 피커 열기">
				<input
					type="color"
					value={currentColor}
					disabled={isColorDisabled}
					oninput={(e) => onColorChange((e.currentTarget as HTMLInputElement).value)}
					aria-label="사용자 지정 색상"
				/>
			</label>
			<input
				type="text"
				class="hex-input"
				maxlength="7"
				disabled={isColorDisabled}
				bind:value={hexDraft}
				onblur={commitHexInput}
				onkeydown={(e) => e.key === 'Enter' && commitHexInput()}
				aria-label="HEX 색상 코드"
			/>
		</div>

		<div class="palette-tabs" role="tablist" aria-label="색상 팔레트 테마">
			{#each COLOR_PALETTE_GROUPS as group (group.id)}
				<button
					type="button"
					role="tab"
					class="pal-tab"
					class:active={activePaletteId === group.id}
					aria-selected={activePaletteId === group.id}
					disabled={isColorDisabled}
					onclick={() => (activePaletteId = group.id)}
				>
					{group.label}
				</button>
			{/each}
		</div>

		<div class="swatch-grid">
			{#each activePalette.colors as swatch, i (swatch.hex)}
				<button
					type="button"
					class="swatch-cell"
					class:active={currentColor.toLowerCase() === swatch.hex.toLowerCase()}
					style="background-color: {swatch.hex}"
					disabled={isColorDisabled}
					onclick={() => onColorChange(swatch.hex)}
					title={activePaletteId === 'default' && i < 9 ? `${swatch.name} (${i + 1})` : swatch.name}
					aria-label={swatch.name}
				></button>
			{/each}
		</div>

		{#if recentColors.length > 0}
			<div class="recent-block">
				<span class="control-label">최근 색상</span>
				<div class="recent-row">
					{#each recentColors as hex (hex)}
						<button
							type="button"
							class="recent-dot"
							class:active={currentColor.toLowerCase() === hex.toLowerCase()}
							style="background-color: {hex}"
							disabled={isColorDisabled}
							onclick={() => onColorChange(hex)}
							title={hex.toUpperCase()}
							aria-label={`최근 색상 ${hex}`}
						></button>
					{/each}
				</div>
			</div>
		{/if}
	</section>

	<!-- Section 3: Canvas & Background -->
	<section class="insp-section">
		<div class="insp-head">
			<span class="insp-title">캔버스 설정</span>
			<span class="dim-badge">{canvasWidth}×{canvasHeight}</span>
		</div>

		<div class="canvas-tpl-card">
			<div class="canvas-tpl-info">
				<span class="canvas-tpl-name">{activeTemplateName}</span>
				<span class="canvas-tpl-sub">{canvasWidth} × {canvasHeight} px</span>
			</div>
			<div class="canvas-tpl-actions">
				<button
					type="button"
					class="tpl-mini-btn"
					onclick={onSwapOrientation}
					title="가로/세로 방향 전환"
					aria-label="가로 세로 방향 전환"
				>
					⇄
				</button>
				<button type="button" class="tpl-open-btn" onclick={onOpenTemplates}>템플릿</button>
			</div>
		</div>

		<div class="control-block">
			<div class="control-row">
				<span class="control-label">배경</span>
			</div>
			<div class="bg-grid">
				{#each BACKGROUND_OPTIONS as bgOpt (bgOpt.id)}
					<button
						type="button"
						class="bg-tile"
						class:active={background === bgOpt.id}
						onclick={() => onBackgroundChange(bgOpt.id)}
					>
						<span
							class="bg-tile-swatch"
							class:checker={bgOpt.id === 'transparent'}
							style={bgOpt.id !== 'transparent' ? `background-color: ${bgOpt.preview}` : undefined}
						></span>
						<span>{bgOpt.label}</span>
					</button>
				{/each}
			</div>
		</div>

		<div class="control-block">
			<div class="control-row">
				<span class="control-label">모눈 그리드 (G)</span>
				<button
					type="button"
					class="grid-switch"
					class:on={showGrid}
					onclick={onGridToggle}
					aria-pressed={showGrid}
				>
					{showGrid ? '켜짐' : '꺼짐'}
				</button>
			</div>
			{#if showGrid}
				<div class="chip-row">
					{#each GRID_SPACINGS as sp (sp)}
						<button
							type="button"
							class="mini-chip"
							class:active={gridSpacing === sp}
							onclick={() => onGridSpacingChange(sp)}
						>
							{sp}px
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</section>
</aside>

<style>
	.inspector-panel {
		width: 268px;
		height: 100%;
		background: rgba(255, 255, 255, 0.94);
		backdrop-filter: blur(14px);
		border-left: 1px solid #e2e8f0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		z-index: 35;
	}

	.insp-section {
		padding: 14px 16px;
		border-bottom: 1px solid #f1f5f9;
		display: flex;
		flex-direction: column;
		gap: 11px;
		transition: opacity 0.2s ease;
	}

	.insp-section.dimmed {
		opacity: 0.4;
		pointer-events: none;
	}

	.insp-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.insp-title {
		font-size: 12px;
		font-weight: 800;
		color: #0f172a;
		letter-spacing: -0.2px;
	}

	.insp-badge {
		font-size: 11px;
		font-weight: 700;
		color: #2563eb;
		background: #eff6ff;
		padding: 2px 8px;
		border-radius: 9999px;
	}

	.hex-tag,
	.dim-badge {
		font-size: 11px;
		font-weight: 700;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		color: #64748b;
	}

	.stroke-preview-box {
		height: 46px;
		border-radius: 12px;
		background: #f8fafc;
		border: 1px solid #e2e8f0;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}

	.stroke-preview-box.dark-preview {
		background: #0f172a;
		border-color: #334155;
	}

	.control-block {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.control-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.control-label {
		font-size: 11.5px;
		font-weight: 700;
		color: #64748b;
	}

	.control-val {
		font-size: 11.5px;
		font-weight: 700;
		color: #0f172a;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}

	.insp-slider {
		-webkit-appearance: none;
		appearance: none;
		width: 100%;
		height: 5px;
		border-radius: 9999px;
		background: #cbd5e1;
		outline: none;
	}

	.insp-slider::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 15px;
		height: 15px;
		border-radius: 50%;
		background: #ffffff;
		border: 2px solid #0f172a;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
		cursor: pointer;
	}

	.chip-row {
		display: flex;
		gap: 5px;
	}

	.mini-chip {
		flex: 1;
		padding: 4px 0;
		border-radius: 8px;
		border: 1px solid #e2e8f0;
		background: #f8fafc;
		color: #475569;
		font-size: 11px;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.14s ease;
	}

	.mini-chip:hover {
		background: #f1f5f9;
		color: #0f172a;
	}

	.mini-chip.active {
		background: #0f172a;
		border-color: #0f172a;
		color: #ffffff;
	}

	.seg-group {
		display: flex;
		background: #f1f5f9;
		padding: 3px;
		border-radius: 10px;
		gap: 3px;
	}

	.seg-btn {
		flex: 1;
		border: none;
		background: transparent;
		color: #475569;
		font-size: 11.5px;
		font-weight: 700;
		padding: 5px 6px;
		border-radius: 8px;
		cursor: pointer;
		transition: all 0.14s ease;
	}

	.seg-btn.active {
		background: #ffffff;
		color: #0f172a;
		box-shadow: 0 1px 4px rgba(15, 23, 42, 0.12);
	}

	.color-input-bar {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.native-swatch {
		width: 34px;
		height: 32px;
		border-radius: 9px;
		border: 1.5px solid rgba(15, 23, 42, 0.15);
		overflow: hidden;
		position: relative;
		cursor: pointer;
		flex-shrink: 0;
	}

	.native-swatch input[type='color'] {
		position: absolute;
		inset: -10px;
		width: 60px;
		height: 60px;
		opacity: 0;
		cursor: pointer;
	}

	.hex-input {
		flex: 1;
		height: 32px;
		padding: 0 10px;
		border-radius: 9px;
		border: 1px solid #cbd5e1;
		background: #f8fafc;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 12.5px;
		font-weight: 700;
		color: #0f172a;
		outline: none;
	}

	.hex-input:focus {
		border-color: #2563eb;
		background: #ffffff;
	}

	.palette-tabs {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 4px;
	}

	.pal-tab {
		border: none;
		background: #f1f5f9;
		color: #64748b;
		font-size: 11px;
		font-weight: 700;
		padding: 4px 2px;
		border-radius: 7px;
		cursor: pointer;
	}

	.pal-tab.active {
		background: #0f172a;
		color: #ffffff;
	}

	.swatch-grid {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 7px;
	}

	.swatch-cell {
		aspect-ratio: 1;
		border-radius: 8px;
		border: 1.5px solid rgba(15, 23, 42, 0.12);
		cursor: pointer;
		padding: 0;
		transition: transform 0.14s ease, box-shadow 0.14s ease;
	}

	.swatch-cell:hover {
		transform: scale(1.08);
	}

	.swatch-cell.active {
		box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #2563eb;
	}

	.recent-block {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding-top: 4px;
	}

	.recent-row {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.recent-dot {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		border: 1.5px solid rgba(15, 23, 42, 0.15);
		cursor: pointer;
		padding: 0;
	}

	.recent-dot.active {
		box-shadow: 0 0 0 2px #ffffff, 0 0 0 3.5px #2563eb;
	}

	.canvas-tpl-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 9px 10px;
		border-radius: 12px;
		background: #f8fafc;
		border: 1px solid #e2e8f0;
	}

	.canvas-tpl-info {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}

	.canvas-tpl-name {
		font-size: 12.5px;
		font-weight: 700;
		color: #0f172a;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.canvas-tpl-sub {
		font-size: 11px;
		color: #64748b;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}

	.canvas-tpl-actions {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}

	.tpl-mini-btn {
		width: 28px;
		height: 28px;
		border-radius: 8px;
		border: 1px solid #cbd5e1;
		background: #ffffff;
		color: #334155;
		font-weight: 700;
		cursor: pointer;
	}

	.tpl-mini-btn:hover {
		background: #f1f5f9;
	}

	.tpl-open-btn {
		padding: 5px 10px;
		border-radius: 8px;
		border: none;
		background: #0f172a;
		color: #ffffff;
		font-size: 11.5px;
		font-weight: 700;
		cursor: pointer;
	}

	.tpl-open-btn:hover {
		background: #1e293b;
	}

	.bg-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 6px;
	}

	.bg-tile {
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 6px 8px;
		border-radius: 9px;
		border: 1.5px solid #e2e8f0;
		background: #ffffff;
		font-size: 11.5px;
		font-weight: 700;
		color: #334155;
		cursor: pointer;
	}

	.bg-tile.active {
		border-color: #2563eb;
		background: #eff6ff;
		color: #1d4ed8;
	}

	.bg-tile-swatch {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		border: 1px solid #cbd5e1;
		flex-shrink: 0;
	}

	.bg-tile-swatch.checker {
		background-image:
			linear-gradient(45deg, #cbd5e1 25%, transparent 25%),
			linear-gradient(-45deg, #cbd5e1 25%, transparent 25%),
			linear-gradient(45deg, transparent 75%, #cbd5e1 75%),
			linear-gradient(-45deg, transparent 75%, #cbd5e1 75%);
		background-size: 8px 8px;
		background-position: 0 0, 0 4px, 4px -4px, -4px 0;
		background-color: #ffffff;
	}

	.grid-switch {
		border: 1px solid #cbd5e1;
		background: #f8fafc;
		color: #475569;
		font-size: 11px;
		font-weight: 700;
		padding: 3px 10px;
		border-radius: 9999px;
		cursor: pointer;
	}

	.grid-switch.on {
		background: #2563eb;
		border-color: #2563eb;
		color: #ffffff;
	}
</style>
