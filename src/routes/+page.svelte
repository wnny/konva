<script lang="ts">
	import { base } from '$app/paths';
</script>

<svelte:head>
	<title>Yumi Draw - 크리에이티브 드로잉 보드</title>
</svelte:head>

<div class="bg-pattern" aria-hidden="true"></div>

<div class="home-container">
	<section class="hero">
		<div class="hero-text fade-up">
			<div class="badge">Svelte 5 + Konva.js Studio</div>
			<h1>나만의 아이디어를<br />자유롭게 스케치하세요</h1>
			<p class="subtitle">
				설치나 로그인 없이 브라우저에서 바로 시작하는 가볍고 빠른 웹 드로잉 보드입니다.<br />
				펜, 형광펜, 도형, 무한 줌·팬, 자동 저장, AI 224×224 내보내기까지 한 번에 경험하세요.
			</p>

			<div class="cta-row">
				<a href="{base}/draw/" class="cta-button">
					그리기 시작하기
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="19"
						height="19"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M5 12h14M12 5l7 7-7 7" />
					</svg>
				</a>
				<span class="cta-hint">브라우저 자동 저장 · 단축키 지원</span>
			</div>
		</div>

		<div class="hero-visual fade-up delay-1">
			<div class="mock-canvas">
				<div class="mock-header">
					<div class="mock-dots">
						<span class="dot red"></span>
						<span class="dot yellow"></span>
						<span class="dot green"></span>
					</div>
					<span class="mock-title">yumi-artwork.png · 100%</span>
				</div>
				<div class="mock-body">
					<svg viewBox="0 0 280 170" class="mock-drawing" aria-hidden="true">
						<path
							d="M24,105 Q78,24 146,88 T252,54"
							fill="none"
							stroke="#2563eb"
							stroke-width="7"
							stroke-linecap="round"
						/>
						<path
							d="M42,132 Q120,148 188,104"
							fill="none"
							stroke="#f59e0b"
							stroke-width="14"
							stroke-linecap="round"
							opacity="0.35"
						/>
						<rect
							x="166"
							y="26"
							width="54"
							height="38"
							rx="6"
							fill="rgba(225, 29, 72, 0.1)"
							stroke="#e11d48"
							stroke-width="3"
						/>
						<circle
							cx="74"
							cy="58"
							r="20"
							fill="rgba(16, 185, 129, 0.12)"
							stroke="#10b981"
							stroke-width="3"
						/>
					</svg>
					<div class="mock-dock" aria-hidden="true">
						<span class="dock-pill active">펜</span>
						<span class="dock-pill">형광펜</span>
						<span class="dock-pill">도형</span>
						<span class="dock-swatch" style="background:#2563eb"></span>
						<span class="dock-swatch" style="background:#e11d48"></span>
						<span class="dock-swatch" style="background:#10b981"></span>
					</div>
				</div>
			</div>
			<div class="blob blob-1" aria-hidden="true"></div>
			<div class="blob blob-2" aria-hidden="true"></div>
		</div>
	</section>

	<section class="features" aria-label="주요 기능">
		<div class="feature-card fade-up delay-1">
			<div class="icon-wrapper blue" aria-hidden="true">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
				</svg>
			</div>
			<h3>펜 · 형광펜 · 도형</h3>
			<p>부드러운 자유 드로잉부터 반투명 형광펜, Shift 정렬을 지원하는 직선·사각형·원 도형까지 지원합니다.</p>
		</div>

		<div class="feature-card fade-up delay-2">
			<div class="icon-wrapper pink" aria-hidden="true">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<circle cx="11" cy="11" r="8" />
					<path d="m21 21-4.3-4.3" />
					<path d="M11 8v6" />
					<path d="M8 11h6" />
				</svg>
			</div>
			<h3>부드러운 줌 & 화면 이동</h3>
			<p>마우스 휠과 두 손가락 핀치로 자유롭게 확대·축소하고, 스페이스바 드래그로 캔버스를 매끄럽게 이동합니다.</p>
		</div>

		<div class="feature-card fade-up delay-3">
			<div class="icon-wrapper amber" aria-hidden="true">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M3 7v6h6" />
					<path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
				</svg>
			</div>
			<h3>Undo / Redo & 자동 저장</h3>
			<p>작업 내용이 브라우저에 자동 저장되며, 최대 100단계의 실행 취소와 다시 실행으로 안심하고 작업할 수 있습니다.</p>
		</div>

		<div class="feature-card fade-up delay-1">
			<div class="icon-wrapper emerald" aria-hidden="true">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect width="18" height="18" x="3" y="3" rx="2" />
					<path d="M3 9h18" />
					<path d="M3 15h18" />
					<path d="M9 3v18" />
					<path d="M15 3v18" />
				</svg>
			</div>
			<h3>스마트 배경 & 그리드</h3>
			<p>화이트·아이보리·다크·투명 배경과 모눈 그리드, 4:3·16:9·1:1 캔버스 비율을 클릭 한 번으로 전환하세요.</p>
		</div>

		<div class="feature-card fade-up delay-2">
			<div class="icon-wrapper violet" aria-hidden="true">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
					<polyline points="7 10 12 15 17 10" />
					<line x1="12" x2="12" y1="15" y2="3" />
				</svg>
			</div>
			<h3>고화질 & AI 224×224 저장</h3>
			<p>줌 상태와 무관하게 2배율 PNG, 투명 배경 PNG, AI 학습용 224×224 리사이즈 이미지 저장과 클립보드 복사를 제공합니다.</p>
		</div>

		<div class="feature-card fade-up delay-3">
			<div class="icon-wrapper cyan" aria-hidden="true">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect width="20" height="14" x="2" y="5" rx="2" />
					<path d="M6 9h.01" />
					<path d="M10 9h.01" />
					<path d="M14 9h.01" />
					<path d="M18 9h.01" />
					<path d="M8 15h8" />
				</svg>
			</div>
			<h3>프로급 단축키 & 터치</h3>
			<p>브러시 커서 미리보기, 키보드 단축키, 모바일 터치 및 반응형 툴바로 어떤 기기에서도 쾌적하게 그릴 수 있습니다.</p>
		</div>
	</section>
</div>

<style>
	.bg-pattern {
		position: fixed;
		inset: 0;
		z-index: -1;
		background-color: #f8fafc;
		background-image: radial-gradient(#cbd5e1 1px, transparent 1px);
		background-size: 24px 24px;
		opacity: 0.55;
	}

	.home-container {
		max-width: 1180px;
		margin: 0 auto;
		padding: 0 24px 80px;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 100%;
	}

	.hero {
		width: 100%;
		margin-top: 64px;
		margin-bottom: 96px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 48px;
	}

	.hero-text {
		flex: 1;
		max-width: 550px;
	}

	.badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 14px;
		background-color: white;
		color: #2563eb;
		border: 1px solid #bfdbfe;
		border-radius: 9999px;
		font-size: 13px;
		font-weight: 700;
		margin-bottom: 22px;
		box-shadow: 0 2px 6px rgba(37, 99, 235, 0.08);
	}

	h1 {
		font-size: 48px;
		font-weight: 900;
		line-height: 1.22;
		margin: 0 0 22px 0;
		background: linear-gradient(135deg, #0f172a, #2563eb 55%, #db2777);
		-webkit-background-clip: text;
		background-clip: text;
		-webkit-text-fill-color: transparent;
		letter-spacing: -1.2px;
	}

	.subtitle {
		font-size: 17px;
		color: #475569;
		line-height: 1.7;
		margin: 0 0 36px 0;
	}

	.cta-row {
		display: flex;
		align-items: center;
		gap: 18px;
		flex-wrap: wrap;
	}

	.cta-button {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		background: linear-gradient(135deg, #0f172a, #1e293b);
		color: white;
		padding: 15px 30px;
		border-radius: 14px;
		font-size: 17px;
		font-weight: 700;
		text-decoration: none;
		transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
		box-shadow: 0 10px 20px -5px rgba(15, 23, 42, 0.3);
	}

	.cta-button:hover {
		transform: translateY(-3px);
		box-shadow: 0 18px 28px -6px rgba(15, 23, 42, 0.38);
	}

	.cta-hint {
		font-size: 13px;
		font-weight: 600;
		color: #64748b;
	}

	.hero-visual {
		flex: 1;
		display: flex;
		justify-content: center;
		position: relative;
	}

	.mock-canvas {
		width: 100%;
		max-width: 460px;
		background: white;
		border-radius: 22px;
		border: 1px solid #e2e8f0;
		box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.14);
		position: relative;
		z-index: 10;
		overflow: hidden;
		animation: float 6s ease-in-out infinite;
	}

	.mock-header {
		height: 42px;
		border-bottom: 1px solid #f1f5f9;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 16px;
		background: #fafafa;
	}

	.mock-dots {
		display: flex;
		gap: 7px;
	}

	.dot {
		width: 11px;
		height: 11px;
		border-radius: 50%;
	}
	.dot.red {
		background-color: #ef4444;
	}
	.dot.yellow {
		background-color: #f59e0b;
	}
	.dot.green {
		background-color: #10b981;
	}

	.mock-title {
		font-size: 12px;
		font-weight: 600;
		color: #94a3b8;
	}

	.mock-body {
		height: 290px;
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		background-image:
			linear-gradient(to right, rgba(148, 163, 184, 0.08) 1px, transparent 1px),
			linear-gradient(to bottom, rgba(148, 163, 184, 0.08) 1px, transparent 1px);
		background-size: 24px 24px;
	}

	.mock-drawing {
		width: 86%;
		height: 76%;
	}

	.mock-dock {
		position: absolute;
		bottom: 16px;
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border-radius: 9999px;
		background: rgba(255, 255, 255, 0.92);
		border: 1px solid #e2e8f0;
		box-shadow: 0 8px 20px -4px rgba(15, 23, 42, 0.12);
	}

	.dock-pill {
		font-size: 11px;
		font-weight: 700;
		color: #64748b;
		padding: 4px 10px;
		border-radius: 9999px;
	}

	.dock-pill.active {
		background: #0f172a;
		color: white;
	}

	.dock-swatch {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 2px solid white;
		box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.12);
	}

	.blob {
		position: absolute;
		border-radius: 50%;
		filter: blur(65px);
		z-index: 0;
		opacity: 0.35;
	}
	.blob-1 {
		width: 240px;
		height: 240px;
		background-color: #3b82f6;
		top: -36px;
		right: -16px;
	}
	.blob-2 {
		width: 200px;
		height: 200px;
		background-color: #ec4899;
		bottom: -24px;
		left: 36px;
	}

	.features {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 24px;
		width: 100%;
	}

	.feature-card {
		background: white;
		padding: 28px 26px;
		border-radius: 20px;
		border: 1px solid #e2e8f0;
		box-shadow: 0 4px 12px -2px rgba(15, 23, 42, 0.04);
		transition: all 0.25s ease;
	}

	.feature-card:hover {
		transform: translateY(-6px);
		box-shadow: 0 18px 28px -8px rgba(15, 23, 42, 0.09);
		border-color: #cbd5e1;
	}

	.icon-wrapper {
		width: 48px;
		height: 48px;
		border-radius: 14px;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 18px;
	}

	.icon-wrapper.blue {
		background-color: #eff6ff;
		color: #2563eb;
	}
	.icon-wrapper.pink {
		background-color: #fdf2f8;
		color: #db2777;
	}
	.icon-wrapper.amber {
		background-color: #fffbeb;
		color: #d97706;
	}
	.icon-wrapper.emerald {
		background-color: #ecfdf5;
		color: #059669;
	}
	.icon-wrapper.violet {
		background-color: #f5f3ff;
		color: #7c3aed;
	}
	.icon-wrapper.cyan {
		background-color: #ecfeff;
		color: #0891b2;
	}

	.feature-card h3 {
		margin: 0 0 10px 0;
		font-size: 18px;
		font-weight: 800;
		color: #0f172a;
	}

	.feature-card p {
		margin: 0;
		color: #64748b;
		line-height: 1.6;
		font-size: 14.5px;
	}

	@keyframes float {
		0% {
			transform: translateY(0px);
		}
		50% {
			transform: translateY(-12px);
		}
		100% {
			transform: translateY(0px);
		}
	}

	.fade-up {
		opacity: 0;
		transform: translateY(24px);
		animation: fadeUpAnim 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.delay-1 {
		animation-delay: 0.12s;
	}
	.delay-2 {
		animation-delay: 0.24s;
	}
	.delay-3 {
		animation-delay: 0.36s;
	}

	@keyframes fadeUpAnim {
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@media (max-width: 992px) {
		.hero {
			flex-direction: column;
			text-align: center;
			margin-top: 36px;
			margin-bottom: 64px;
		}
		.hero-text {
			max-width: 100%;
		}
		.cta-row {
			justify-content: center;
		}
		h1 {
			font-size: 38px;
		}
		.hero-visual {
			width: 100%;
		}
		.features {
			grid-template-columns: repeat(2, 1fr);
		}
	}

	@media (max-width: 640px) {
		h1 {
			font-size: 32px;
		}
		.features {
			grid-template-columns: 1fr;
		}
	}
</style>