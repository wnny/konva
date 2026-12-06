<script lang="ts">
	import { onMount } from 'svelte';
	import Konva from 'konva';
	import {
		BACKGROUND_OPTIONS,
		CANVAS_SIZE_PRESETS,
		COLOR_PALETTE,
		createElementId,
		type CanvasBackground,
		type DrawElement,
		type EllipseElement,
		type FreehandElement,
		type LineElement,
		type Point,
		type RectElement,
		type ToolType
	} from '$lib/draw/types';
	import {
		computeEllipseFromDrag,
		computeRectFromDrag,
		computeZoomAroundPoint,
		constrainLineEndpoint,
		fitCanvasToViewport,
		getTouchCenter,
		getTouchDistance,
		screenToCanvas
	} from '$lib/draw/geometry';
	import {
		STORAGE_KEY,
		canRedo,
		canUndo,
		createHistory,
		deserializeDrawing,
		pushSnapshot,
		redoHistory,
		serializeDrawing,
		undoHistory,
		type HistoryState
	} from '$lib/draw/history';
	import {
		createKonvaNode,
		renderBackgroundLayer,
		renderGridLayer,
		sampleColorAtPointer,
		syncDrawingLayer
	} from '$lib/draw/renderer';
	import {
		copyArtworkToClipboard,
		downloadArtworkAi224,
		downloadArtworkPng
	} from '$lib/draw/export';

	const TOOL_LABELS: Record<ToolType, string> = {
		pen: '펜',
		highlighter: '형광펜',
		eraser: '지우개',
		line: '직선',
		rect: '사각형',
		ellipse: '원 / 타원',
		eyedropper: '스포이드',
		hand: '화면 이동'
	};

	// DOM & Konva refs
	let viewportEl = $state<HTMLDivElement | null>(null);
	let konvaHostEl = $state<HTMLDivElement | null>(null);
	let stage: Konva.Stage | null = null;
	let bgLayer: Konva.Layer | null = null;
	let drawingLayer: Konva.Layer | null = null;
	let previewLayer: Konva.Layer | null = null;
	let gridLayer: Konva.Layer | null = null;

	// Tool & brush settings
	let currentTool = $state<ToolType>('pen');
	let currentColor = $state('#2563eb');
	let penWidth = $state(5);
	let highlighterWidth = $state(22);
	let eraserWidth = $state(20);
	let currentOpacity = $state(1);
	let shapeFillEnabled = $state(false);

	// Canvas settings
	let canvasWidth = $state(CANVAS_SIZE_PRESETS[0].width);
	let canvasHeight = $state(CANVAS_SIZE_PRESETS[0].height);
	let background = $state<CanvasBackground>('white');
	let showGrid = $state(false);
	let zoomScale = $state(1);

	// History & persistence state
	let history = $state<HistoryState<DrawElement>>(createHistory([]));
	let hydrated = $state(false);
	let saveStatus = $state<'idle' | 'saved'>('idle');

	// UI overlays & interaction state
	let isSpacePressed = $state(false);
	let isAltPressed = $state(false);
	let isPanning = $state(false);
	let showExportMenu = $state(false);
	let showClearModal = $state(false);
	let showShortcutsModal = $state(false);
	let toastMessage = $state<string | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	// Desktop brush cursor & live canvas coordinate preview
	let cursorVisible = $state(false);
	let cursorX = $state(0);
	let cursorY = $state(0);
	let cursorCanvasPos = $state<Point | null>(null);

	// Imperative drawing session state (not reactive for 60fps pointer updates)
	let isDrawing = false;
	let activeFreehand: FreehandElement | null = null;
	let activeFreehandNode: Konva.Line | null = null;
	let shapeStartPoint: Point | null = null;
	let activeShapeElement: LineElement | RectElement | EllipseElement | null = null;
	let panStartPointer: Point | null = null;
	let panStartStagePos: Point | null = null;
	let lastPinchDistance: number | null = null;
	let lastPinchCenter: Point | null = null;

	// Derived states
	let effectiveTool = $derived<ToolType>(
		isSpacePressed ? 'hand' : isAltPressed ? 'eyedropper' : currentTool
	);
	let canUndoState = $derived(canUndo(history));
	let canRedoState = $derived(canRedo(history));
	let elementCount = $derived(history.present.length);
	let zoomPercent = $derived(Math.round(zoomScale * 100));
	let isShapeTool = $derived(
		effectiveTool === 'line' || effectiveTool === 'rect' || effectiveTool === 'ellipse'
	);
	let isColorDisabled = $derived(effectiveTool === 'eraser' || effectiveTool === 'hand');
	let showBrushCursor = $derived(
		cursorVisible &&
			!isPanning &&
			(effectiveTool === 'pen' || effectiveTool === 'highlighter' || effectiveTool === 'eraser')
	);
	let activeToolLabel = $derived(TOOL_LABELS[effectiveTool]);
	let isCursorInsideCanvas = $derived(
		cursorCanvasPos !== null &&
			cursorCanvasPos.x >= 0 &&
			cursorCanvasPos.x <= canvasWidth &&
			cursorCanvasPos.y >= 0 &&
			cursorCanvasPos.y <= canvasHeight
	);

	let activeWidth = $derived.by(() => {
		if (currentTool === 'eraser') return eraserWidth;
		if (currentTool === 'highlighter') return highlighterWidth;
		return penWidth;
	});

	let brushCursorSize = $derived(Math.max(8, activeWidth * zoomScale));

	let activePresetId = $derived(
		CANVAS_SIZE_PRESETS.find((p) => p.width === canvasWidth && p.height === canvasHeight)?.id ??
			'custom'
	);

	function handleViewportPointerMove(e: PointerEvent) {
		if (e.pointerType === 'touch') {
			cursorVisible = false;
			cursorCanvasPos = null;
			return;
		}
		if (!viewportEl) return;
		const rect = viewportEl.getBoundingClientRect();
		const localX = e.clientX - rect.left;
		const localY = e.clientY - rect.top;
		cursorX = localX;
		cursorY = localY;
		cursorVisible = true;

		if (stage) {
			const pt = screenToCanvas({ x: localX, y: localY }, stage.position(), stage.scaleX());
			cursorCanvasPos = { x: Math.round(pt.x), y: Math.round(pt.y) };
		}
	}

	function handleViewportPointerLeave() {
		cursorVisible = false;
		cursorCanvasPos = null;
	}

	function pickColorAtScreenPoint(pointer: Point) {
		if (!bgLayer || !drawingLayer) return;
		const hex = sampleColorAtPointer(bgLayer, drawingLayer, pointer, background);
		if (hex) {
			currentColor = hex;
			if (currentTool === 'eyedropper') {
				selectTool('pen');
			}
			showToast(`색상 추출됨: ${hex.toUpperCase()}`);
		}
	}

	function zoomToActualSize() {
		if (!stage) return;
		const center = { x: stage.width() / 2, y: stage.height() / 2 };
		const result = computeZoomAroundPoint(center, stage.position(), stage.scaleX(), 1);
		stage.scale({ x: result.scale, y: result.scale });
		stage.position(result.position);
		stage.batchDraw();
		zoomScale = result.scale;
		showToast('100% 실제 크기로 보기');
	}

	function setActiveWidth(value: number) {
		const clamped = Math.min(60, Math.max(1, Math.round(value)));
		if (currentTool === 'eraser') {
			eraserWidth = clamped;
		} else if (currentTool === 'highlighter') {
			highlighterWidth = clamped;
		} else {
			penWidth = clamped;
		}
	}

	function selectTool(tool: ToolType) {
		currentTool = tool;
		if (tool === 'highlighter' && currentOpacity > 0.6) {
			currentOpacity = 0.4;
		} else if (tool !== 'highlighter' && currentOpacity < 0.5) {
			currentOpacity = 1;
		}
	}

	function showToast(message: string) {
		toastMessage = message;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toastMessage = null;
		}, 2400);
	}

	function fitToScreen() {
		if (!stage || !viewportEl) return;
		const rect = viewportEl.getBoundingClientRect();
		const isMobile = rect.width < 640;
		const fit = fitCanvasToViewport(
			rect.width,
			rect.height,
			canvasWidth,
			canvasHeight,
			isMobile
				? { top: 68, right: 16, bottom: 84, left: 16 }
				: { top: 74, right: 36, bottom: 96, left: 36 }
		);
		stage.scale({ x: fit.scale, y: fit.scale });
		stage.position(fit.position);
		stage.batchDraw();
		zoomScale = fit.scale;
	}

	function zoomByFactor(factor: number) {
		if (!stage || !viewportEl) return;
		const center = { x: stage.width() / 2, y: stage.height() / 2 };
		const result = computeZoomAroundPoint(
			center,
			stage.position(),
			stage.scaleX(),
			stage.scaleX() * factor
		);
		stage.scale({ x: result.scale, y: result.scale });
		stage.position(result.position);
		stage.batchDraw();
		zoomScale = result.scale;
	}

	function getCanvasPointer(): Point | null {
		if (!stage) return null;
		const pointer = stage.getPointerPosition();
		if (!pointer) return null;
		return screenToCanvas(pointer, stage.position(), stage.scaleX());
	}

	function syncLiveDrawingLayer() {
		if (!drawingLayer) return;
		syncDrawingLayer(drawingLayer, history.present, canvasWidth, canvasHeight);
	}

	function cancelCurrentInteraction() {
		if (activeFreehandNode) {
			activeFreehandNode.destroy();
			activeFreehandNode = null;
			drawingLayer?.batchDraw();
		}
		activeFreehand = null;
		shapeStartPoint = null;
		activeShapeElement = null;
		previewLayer?.destroyChildren();
		previewLayer?.batchDraw();
		isDrawing = false;
		isPanning = false;
		panStartPointer = null;
		panStartStagePos = null;
	}

	function finishCurrentInteraction() {
		if (isPanning) {
			isPanning = false;
			panStartPointer = null;
			panStartStagePos = null;
		}

		if (!isDrawing) return;
		isDrawing = false;

		if (activeFreehand) {
			const finished = activeFreehand;
			activeFreehand = null;
			activeFreehandNode = null;
			history = pushSnapshot(history, [...history.present, finished]);
			return;
		}

		if (activeShapeElement) {
			const finished = activeShapeElement;
			activeShapeElement = null;
			shapeStartPoint = null;
			previewLayer?.destroyChildren();
			previewLayer?.batchDraw();

			// Avoid committing tiny accidental clicks with zero size
			const isMeaningful =
				finished.type === 'line'
					? Math.hypot(
							finished.points[2] - finished.points[0],
							finished.points[3] - finished.points[1]
						) >= 2
					: finished.type === 'rect'
						? finished.width >= 2 || finished.height >= 2
						: finished.radiusX >= 1 || finished.radiusY >= 1;

			if (isMeaningful) {
				history = pushSnapshot(history, [...history.present, finished]);
				drawingLayer?.add(createKonvaNode(finished));
				drawingLayer?.batchDraw();
			}
		}
	}

	function handleUndo() {
		if (!canUndo(history)) return;
		cancelCurrentInteraction();
		history = undoHistory(history);
		syncLiveDrawingLayer();
	}

	function handleRedo() {
		if (!canRedo(history)) return;
		cancelCurrentInteraction();
		history = redoHistory(history);
		syncLiveDrawingLayer();
	}

	function confirmClearCanvas() {
		cancelCurrentInteraction();
		if (history.present.length > 0) {
			history = pushSnapshot(history, []);
			syncLiveDrawingLayer();
		}
		showClearModal = false;
		fitToScreen();
		showToast('캔버스를 초기화했습니다 (Ctrl+Z로 복구 가능)');
	}

	function handlePresetChange(presetId: string) {
		const preset = CANVAS_SIZE_PRESETS.find((p) => p.id === presetId);
		if (!preset) return;
		canvasWidth = preset.width;
		canvasHeight = preset.height;
		queueMicrotask(() => {
			syncLiveDrawingLayer();
			fitToScreen();
		});
	}

	function handleExport(mode: 'png-2x' | 'png-transparent' | 'png-ai-224' | 'clipboard') {
		showExportMenu = false;
		const options = {
			elements: history.present,
			width: canvasWidth,
			height: canvasHeight,
			background
		};

		if (mode === 'png-2x') {
			downloadArtworkPng({ ...options, pixelRatio: 2, transparent: false });
			showToast('고화질 PNG(2×) 이미지를 저장했습니다');
		} else if (mode === 'png-transparent') {
			downloadArtworkPng({ ...options, pixelRatio: 2, transparent: true });
			showToast('투명 배경 PNG 이미지를 저장했습니다');
		} else if (mode === 'png-ai-224') {
			downloadArtworkAi224(options);
			showToast('AI 학습용 224×224 PNG를 저장했습니다');
		} else if (mode === 'clipboard') {
			copyArtworkToClipboard({ ...options, pixelRatio: 2, transparent: false })
				.then((ok) => {
					if (ok) {
						showToast('이미지를 클립보드에 복사했습니다');
					} else {
						showToast('이 브라우저에서는 클립보드 복사가 지원되지 않습니다');
					}
				})
				.catch(() => {
					showToast('클립보드 복사에 실패했습니다');
				});
		}
	}

	function updateShapePreview(endPoint: Point, shiftKey: boolean) {
		if (!shapeStartPoint || !previewLayer) return;

		let element: LineElement | RectElement | EllipseElement | null = null;
		const id = activeShapeElement?.id ?? createElementId();
		const fill = shapeFillEnabled ? currentColor : null;

		if (currentTool === 'line') {
			const constrained = constrainLineEndpoint(shapeStartPoint, endPoint, shiftKey);
			element = {
				id,
				type: 'line',
				points: [shapeStartPoint.x, shapeStartPoint.y, constrained.x, constrained.y],
				color: currentColor,
				width: activeWidth,
				opacity: currentOpacity
			};
		} else if (currentTool === 'rect') {
			const rect = computeRectFromDrag(shapeStartPoint, endPoint, shiftKey);
			element = {
				id,
				type: 'rect',
				x: rect.x,
				y: rect.y,
				width: rect.width,
				height: rect.height,
				color: currentColor,
				strokeWidth: activeWidth,
				fill,
				opacity: currentOpacity
			};
		} else if (currentTool === 'ellipse') {
			const ellipse = computeEllipseFromDrag(shapeStartPoint, endPoint, shiftKey);
			element = {
				id,
				type: 'ellipse',
				x: ellipse.x,
				y: ellipse.y,
				radiusX: ellipse.radiusX,
				radiusY: ellipse.radiusY,
				color: currentColor,
				strokeWidth: activeWidth,
				fill,
				opacity: currentOpacity
			};
		}

		if (element) {
			activeShapeElement = element;
			previewLayer.destroyChildren();
			previewLayer.clip({ x: 0, y: 0, width: canvasWidth, height: canvasHeight });
			previewLayer.add(createKonvaNode(element));
			previewLayer.batchDraw();
		}
	}

	// Re-render background & grid when settings change
	$effect(() => {
		const w = canvasWidth;
		const h = canvasHeight;
		const bg = background;
		const grid = showGrid;

		if (bgLayer) {
			renderBackgroundLayer(bgLayer, w, h, bg);
		}
		if (gridLayer) {
			renderGridLayer(gridLayer, w, h, bg, grid);
		}
		if (drawingLayer) {
			drawingLayer.clip({ x: 0, y: 0, width: w, height: h });
			drawingLayer.batchDraw();
		}
	});

	// Auto-save to localStorage (debounced)
	$effect(() => {
		if (!hydrated) return;

		const payload = {
			version: 1 as const,
			canvasWidth,
			canvasHeight,
			background,
			showGrid,
			elements: history.present
		};

		const timer = setTimeout(() => {
			try {
				localStorage.setItem(STORAGE_KEY, serializeDrawing(payload));
				saveStatus = 'saved';
			} catch {
				// Ignore storage quota errors gracefully
			}
		}, 350);

		return () => clearTimeout(timer);
	});

	onMount(() => {
		// Restore previously saved session
		try {
			const restored = deserializeDrawing(localStorage.getItem(STORAGE_KEY));
			if (restored) {
				canvasWidth = restored.canvasWidth;
				canvasHeight = restored.canvasHeight;
				background = restored.background;
				showGrid = restored.showGrid;
				history = createHistory(restored.elements);
				if (restored.elements.length > 0) {
					saveStatus = 'saved';
				}
			}
		} catch {
			// Ignore localStorage access errors
		}
		hydrated = true;

		if (!viewportEl || !konvaHostEl) return;
		const rect = viewportEl.getBoundingClientRect();

		stage = new Konva.Stage({
			container: konvaHostEl,
			width: Math.max(300, rect.width),
			height: Math.max(300, rect.height)
		});

		bgLayer = new Konva.Layer({ listening: false });
		drawingLayer = new Konva.Layer({ listening: false });
		previewLayer = new Konva.Layer({ listening: false });
		gridLayer = new Konva.Layer({ listening: false });

		stage.add(bgLayer);
		stage.add(drawingLayer);
		stage.add(previewLayer);
		stage.add(gridLayer);

		renderBackgroundLayer(bgLayer, canvasWidth, canvasHeight, background);
		renderGridLayer(gridLayer, canvasWidth, canvasHeight, background, showGrid);
		syncLiveDrawingLayer();
		fitToScreen();

		// Pointer / Mouse / Touch start
		stage.on('mousedown touchstart', (e) => {
			if (!stage) return;
			showExportMenu = false;

			// Handle two-finger touch pinch & pan
			if ('touches' in e.evt && e.evt.touches.length >= 2) {
				e.evt.preventDefault();
				// Abort single-finger stroke if it just started
				if (isDrawing && activeFreehand && activeFreehand.points.length <= 6) {
					cancelCurrentInteraction();
				} else {
					finishCurrentInteraction();
				}
				const t1 = { x: e.evt.touches[0].clientX, y: e.evt.touches[0].clientY };
				const t2 = { x: e.evt.touches[1].clientX, y: e.evt.touches[1].clientY };
				lastPinchDistance = getTouchDistance(t1, t2);
				lastPinchCenter = getTouchCenter(t1, t2);
				return;
			}

			// Middle mouse button, Right mouse button, or Hand tool / Spacebar => Pan
			const isMiddleOrRightClick = 'button' in e.evt && (e.evt.button === 1 || e.evt.button === 2);
			if (isMiddleOrRightClick || effectiveTool === 'hand') {
				e.evt.preventDefault();
				const pointer = stage.getPointerPosition();
				if (!pointer) return;
				isPanning = true;
				panStartPointer = pointer;
				panStartStagePos = { ...stage.position() };
				return;
			}

			// Eyedropper tool or Alt+Click => Pick color directly from canvas
			const isAltClick = 'altKey' in e.evt && Boolean(e.evt.altKey);
			if (effectiveTool === 'eyedropper' || isAltClick) {
				e.evt.preventDefault();
				const pointer = stage.getPointerPosition();
				if (pointer) {
					pickColorAtScreenPoint(pointer);
				}
				return;
			}

			const pos = getCanvasPointer();
			if (!pos) return;

			isDrawing = true;

			if (effectiveTool === 'pen' || effectiveTool === 'highlighter' || effectiveTool === 'eraser') {
				const element: FreehandElement = {
					id: createElementId(),
					type: 'freehand',
					tool: effectiveTool,
					points: [pos.x, pos.y, pos.x + 0.01, pos.y + 0.01],
					color: currentColor,
					width: activeWidth,
					opacity: effectiveTool === 'eraser' ? 1 : currentOpacity
				};
				activeFreehand = element;
				const node = createKonvaNode(element) as Konva.Line;
				activeFreehandNode = node;
				drawingLayer?.add(node);
				drawingLayer?.batchDraw();
			} else if (
				effectiveTool === 'line' ||
				effectiveTool === 'rect' ||
				effectiveTool === 'ellipse'
			) {
				shapeStartPoint = pos;
				updateShapePreview(pos, 'shiftKey' in e.evt ? Boolean(e.evt.shiftKey) : false);
			}
		});

		// Pointer / Mouse / Touch move
		stage.on('mousemove touchmove', (e) => {
			if (!stage) return;

			// Handle two-finger pinch-to-zoom & pan
			if ('touches' in e.evt && e.evt.touches.length >= 2) {
				e.evt.preventDefault();
				const stageBox = stage.container().getBoundingClientRect();
				const t1 = { x: e.evt.touches[0].clientX, y: e.evt.touches[0].clientY };
				const t2 = { x: e.evt.touches[1].clientX, y: e.evt.touches[1].clientY };
				const dist = getTouchDistance(t1, t2);
				const center = getTouchCenter(t1, t2);

				if (lastPinchDistance && lastPinchCenter) {
					const localCenter = {
						x: center.x - stageBox.left,
						y: center.y - stageBox.top
					};
					const dx = center.x - lastPinchCenter.x;
					const dy = center.y - lastPinchCenter.y;
					const scaleFactor = dist / lastPinchDistance;

					const movedPos = { x: stage.x() + dx, y: stage.y() + dy };
					const zoomed = computeZoomAroundPoint(
						localCenter,
						movedPos,
						stage.scaleX(),
						stage.scaleX() * scaleFactor
					);
					stage.scale({ x: zoomed.scale, y: zoomed.scale });
					stage.position(zoomed.position);
					stage.batchDraw();
					zoomScale = zoomed.scale;
				}

				lastPinchDistance = dist;
				lastPinchCenter = center;
				return;
			}

			if (isPanning && panStartPointer && panStartStagePos) {
				e.evt.preventDefault();
				const pointer = stage.getPointerPosition();
				if (!pointer) return;
				stage.position({
					x: panStartStagePos.x + (pointer.x - panStartPointer.x),
					y: panStartStagePos.y + (pointer.y - panStartPointer.y)
				});
				stage.batchDraw();
				return;
			}

			if (!isDrawing) return;
			e.evt.preventDefault();

			const pos = getCanvasPointer();
			if (!pos) return;

			if (activeFreehand && activeFreehandNode) {
				const pts = activeFreehand.points;
				const lastX = pts[pts.length - 2];
				const lastY = pts[pts.length - 1];
				// Skip redundant sub-pixel points to keep memory lean
				if (Math.hypot(pos.x - lastX, pos.y - lastY) < 0.75) return;

				pts.push(pos.x, pos.y);
				activeFreehandNode.points(pts);
				drawingLayer?.batchDraw();
			} else if (shapeStartPoint) {
				updateShapePreview(pos, 'shiftKey' in e.evt ? Boolean(e.evt.shiftKey) : false);
			}
		});

		stage.on('touchend', (e) => {
			if ('touches' in e.evt && e.evt.touches.length < 2) {
				lastPinchDistance = null;
				lastPinchCenter = null;
			}
			finishCurrentInteraction();
		});

		// Wheel: Alt+Wheel adjusts brush width; regular/Ctrl+Wheel zooms around pointer
		stage.on('wheel', (e) => {
			if (!stage) return;
			e.evt.preventDefault();

			if (e.evt.altKey) {
				const step = e.evt.deltaY < 0 ? 2 : -2;
				setActiveWidth(activeWidth + step);
				return;
			}

			const pointer = stage.getPointerPosition();
			if (!pointer) return;

			const scaleBy = e.evt.ctrlKey ? 1.06 : 1.1;
			const oldScale = stage.scaleX();
			const targetScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
			const next = computeZoomAroundPoint(pointer, stage.position(), oldScale, targetScale);

			stage.scale({ x: next.scale, y: next.scale });
			stage.position(next.position);
			stage.batchDraw();
			zoomScale = next.scale;
		});

		// Window-level release handlers fix sticky drawing when pointer leaves canvas
		const handleGlobalRelease = () => {
			lastPinchDistance = null;
			lastPinchCenter = null;
			finishCurrentInteraction();
		};

		const handleKeyDown = (e: KeyboardEvent) => {
			const target = e.target as HTMLElement | null;
			const isTyping =
				target &&
				(target.tagName === 'INPUT' ||
					target.tagName === 'TEXTAREA' ||
					target.tagName === 'SELECT');

			if (e.key === 'Escape') {
				showExportMenu = false;
				showClearModal = false;
				showShortcutsModal = false;
				return;
			}

			if (isTyping) return;

			if (e.key === 'Alt') {
				isAltPressed = true;
			}

			const mod = e.metaKey || e.ctrlKey;

			if (mod && e.key.toLowerCase() === 'z') {
				e.preventDefault();
				if (e.shiftKey) {
					handleRedo();
				} else {
					handleUndo();
				}
				return;
			}

			if (mod && e.key.toLowerCase() === 'y') {
				e.preventDefault();
				handleRedo();
				return;
			}

			if (mod && e.key.toLowerCase() === 's') {
				e.preventDefault();
				handleExport('png-2x');
				return;
			}

			if (mod && e.key.toLowerCase() === 'c') {
				e.preventDefault();
				handleExport('clipboard');
				return;
			}

			if (mod && e.key === '1') {
				e.preventDefault();
				zoomToActualSize();
				return;
			}

			if (mod && e.key === '0') {
				e.preventDefault();
				fitToScreen();
				return;
			}

			if (e.code === 'Space' && !e.repeat) {
				e.preventDefault();
				isSpacePressed = true;
				return;
			}

			// Quick palette color selection (1-9)
			if (!mod && !e.altKey && /^[1-9]$/.test(e.key)) {
				const idx = Number(e.key) - 1;
				const swatch = COLOR_PALETTE[idx];
				if (swatch) {
					currentColor = swatch.hex;
					if (currentTool === 'eraser' || currentTool === 'hand') {
						selectTool('pen');
					}
					showToast(`색상 선택: ${swatch.name}`);
				}
				return;
			}

			switch (e.key.toLowerCase()) {
				case 'b':
				case 'p':
					selectTool('pen');
					break;
				case 'h':
					selectTool('highlighter');
					break;
				case 'e':
					selectTool('eraser');
					break;
				case 'l':
					selectTool('line');
					break;
				case 'r':
					selectTool('rect');
					break;
				case 'c':
				case 'o':
					selectTool('ellipse');
					break;
				case 'i':
					selectTool('eyedropper');
					break;
				case 'v':
					selectTool('hand');
					break;
				case 'g':
					showGrid = !showGrid;
					break;
				case '[':
					setActiveWidth(activeWidth - 2);
					break;
				case ']':
					setActiveWidth(activeWidth + 2);
					break;
				case '0':
					fitToScreen();
					break;
				case '=':
				case '+':
					zoomByFactor(1.15);
					break;
				case '-':
					zoomByFactor(1 / 1.15);
					break;
				case '?':
					showShortcutsModal = !showShortcutsModal;
					break;
			}
		};

		const handleKeyUp = (e: KeyboardEvent) => {
			if (e.code === 'Space') {
				isSpacePressed = false;
				if (isPanning) {
					finishCurrentInteraction();
				}
			}
			if (e.key === 'Alt') {
				isAltPressed = false;
			}
		};

		const handleWindowBlur = () => {
			isSpacePressed = false;
			isAltPressed = false;
			cursorVisible = false;
			finishCurrentInteraction();
		};

		const resizeObserver = new ResizeObserver((entries) => {
			if (!stage) return;
			const entry = entries[0];
			if (!entry) return;
			const { width, height } = entry.contentRect;
			if (width < 100 || height < 100) return;

			const oldW = stage.width();
			const oldH = stage.height();
			stage.size({ width, height });
			// Keep canvas visually centered on resize
			stage.position({
				x: stage.x() + (width - oldW) / 2,
				y: stage.y() + (height - oldH) / 2
			});
			stage.batchDraw();
		});

		const handleGlobalMouseDown = (e: MouseEvent) => {
			if (!showExportMenu) return;
			const target = e.target as HTMLElement | null;
			if (!target?.closest('.export-anchor')) {
				showExportMenu = false;
			}
		};

		resizeObserver.observe(viewportEl);
		window.addEventListener('mousedown', handleGlobalMouseDown);
		window.addEventListener('mouseup', handleGlobalRelease);
		window.addEventListener('blur', handleWindowBlur);
		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);

		return () => {
			resizeObserver.disconnect();
			window.removeEventListener('mousedown', handleGlobalMouseDown);
			window.removeEventListener('mouseup', handleGlobalRelease);
			window.removeEventListener('blur', handleWindowBlur);
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
			if (toastTimer) clearTimeout(toastTimer);
			stage?.destroy();
			stage = null;
		};
	});
</script>

<svelte:head>
	<title>캔버스 - Yumi Draw</title>
</svelte:head>

<div class="studio-shell">
	<!-- Top Floating HUD -->
	<div class="hud-top">
		<div class="hud-pill hud-left">
			<label class="sr-only" for="canvas-preset-select">캔버스 비율</label>
			<select
				id="canvas-preset-select"
				class="preset-select"
				value={activePresetId}
				onchange={(e) => handlePresetChange((e.currentTarget as HTMLSelectElement).value)}
				title="캔버스 크기 선택"
			>
				{#each CANVAS_SIZE_PRESETS as preset (preset.id)}
					<option value={preset.id}>{preset.label}</option>
				{/each}
			</select>

			<div class="hud-divider"></div>

			<div class="bg-switcher" role="group" aria-label="배경색 선택">
				{#each BACKGROUND_OPTIONS as bgOpt (bgOpt.id)}
					<button
						type="button"
						class="bg-dot"
						class:active={background === bgOpt.id}
						class:checker={bgOpt.id === 'transparent'}
						style={bgOpt.id !== 'transparent' ? `background-color: ${bgOpt.preview}` : undefined}
						onclick={() => (background = bgOpt.id)}
						title={`배경: ${bgOpt.label}`}
						aria-label={`배경: ${bgOpt.label}`}
					></button>
				{/each}
			</div>

			<button
				type="button"
				class="hud-icon-btn"
				class:active={showGrid}
				onclick={() => (showGrid = !showGrid)}
				title="그리드 토글 (G)"
				aria-label="그리드 토글"
				aria-pressed={showGrid}
			>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect width="18" height="18" x="3" y="3" rx="2" />
					<path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
				</svg>
			</button>

			{#if saveStatus === 'saved'}
				<span class="save-badge" title="브라우저에 자동 저장됨">자동 저장됨</span>
			{/if}
		</div>

		<div class="hud-pill hud-right">
			<div class="hud-group">
				<button
					type="button"
					class="hud-icon-btn"
					onclick={handleUndo}
					disabled={!canUndoState}
					title="실행 취소 (Ctrl+Z)"
					aria-label="실행 취소"
				>
					<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M3 7v6h6" />
						<path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
					</svg>
				</button>
				<button
					type="button"
					class="hud-icon-btn"
					onclick={handleRedo}
					disabled={!canRedoState}
					title="다시 실행 (Ctrl+Shift+Z)"
					aria-label="다시 실행"
				>
					<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M21 7v6h-6" />
						<path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
					</svg>
				</button>
			</div>

			<div class="hud-divider"></div>

			<div class="zoom-controls" aria-label="확대 및 축소">
				<button
					type="button"
					class="hud-icon-btn"
					onclick={() => zoomByFactor(1 / 1.15)}
					title="축소 (-)"
					aria-label="축소"
				>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
						<path d="M5 12h14" />
					</svg>
				</button>
				<button
					type="button"
					class="zoom-label"
					onclick={fitToScreen}
					title="화면에 맞추기 (0)"
				>
					{zoomPercent}%
				</button>
				<button
					type="button"
					class="hud-icon-btn"
					onclick={() => zoomByFactor(1.15)}
					title="확대 (+)"
					aria-label="확대"
				>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
						<path d="M12 5v14M5 12h14" />
					</svg>
				</button>
			</div>

			<div class="hud-divider"></div>

			<button
				type="button"
				class="hud-icon-btn"
				onclick={() => (showShortcutsModal = true)}
				title="단축키 안내 (?)"
				aria-label="단축키 안내"
			>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<circle cx="12" cy="12" r="10" />
					<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
					<path d="M12 17h.01" />
				</svg>
			</button>

			<button
				type="button"
				class="clear-btn"
				onclick={() => (showClearModal = true)}
				disabled={elementCount === 0}
				title={elementCount === 0 ? '초기화할 그림이 없습니다' : '캔버스 초기화'}
				aria-label="캔버스 초기화"
			>
				<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M3 6h18" />
					<path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
					<path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
				</svg>
				<span>초기화</span>
			</button>

			<div class="export-anchor">
				<button
					type="button"
					class="export-btn"
					onclick={() => (showExportMenu = !showExportMenu)}
					aria-expanded={showExportMenu}
					aria-haspopup="menu"
				>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
						<polyline points="7 10 12 15 17 10" />
						<line x1="12" x2="12" y1="15" y2="3" />
					</svg>
					<span>저장</span>
				</button>

				{#if showExportMenu}
					<div class="export-menu" role="menu">
						<button type="button" class="export-item" role="menuitem" onclick={() => handleExport('png-2x')}>
							<span class="export-item-title">고화질 PNG 저장</span>
							<span class="export-item-sub">2× 해상도 ({canvasWidth * 2}×{canvasHeight * 2})</span>
						</button>
						<button type="button" class="export-item" role="menuitem" onclick={() => handleExport('png-transparent')}>
							<span class="export-item-title">투명 배경 PNG</span>
							<span class="export-item-sub">배경 제외 · 스티커/합성용</span>
						</button>
						<button type="button" class="export-item" role="menuitem" onclick={() => handleExport('png-ai-224')}>
							<span class="export-item-title">AI 학습용 224×224 PNG</span>
							<span class="export-item-sub">비율 유지 중앙 정렬 리사이즈</span>
						</button>
						<div class="export-sep"></div>
						<button type="button" class="export-item" role="menuitem" onclick={() => handleExport('clipboard')}>
							<span class="export-item-title">클립보드에 복사</span>
							<span class="export-item-sub">바로 붙여넣기 가능</span>
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<!-- Interactive Canvas Viewport -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="canvas-viewport"
		class:cursor-none={showBrushCursor}
		class:cursor-grab={effectiveTool === 'hand' && !isPanning}
		class:cursor-grabbing={isPanning}
		class:cursor-crosshair={(isShapeTool || effectiveTool === 'eyedropper') && !isPanning}
		bind:this={viewportEl}
		onpointermove={handleViewportPointerMove}
		onpointerleave={handleViewportPointerLeave}
		oncontextmenu={(e) => e.preventDefault()}
	>
		<!-- Dedicated empty mount node for Konva so Konva never wipes sibling Svelte overlays -->
		<div class="konva-host" bind:this={konvaHostEl}></div>

		{#if showBrushCursor}
			<div
				class="brush-cursor"
				class:is-eraser={effectiveTool === 'eraser'}
				class:is-highlighter={effectiveTool === 'highlighter'}
				style="
					left: {cursorX}px;
					top: {cursorY}px;
					width: {brushCursorSize}px;
					height: {brushCursorSize}px;
					border-color: {effectiveTool === 'eraser' ? '#334155' : currentColor};
					background-color: {effectiveTool === 'eraser' ? 'rgba(255, 255, 255, 0.35)' : 'transparent'};
				"
				aria-hidden="true"
			>
				<span
					class="brush-cursor-dot"
					style="background-color: {effectiveTool === 'eraser' ? '#334155' : currentColor};"
				></span>
			</div>
		{/if}
	</div>

	<!-- Desktop Live Status Pill (Bottom-Left) -->
	<div class="desktop-status-bar" aria-live="off">
		<span class="status-tool">{activeToolLabel}</span>
		<span class="status-sep">·</span>
		<span class="status-coords" class:out={!isCursorInsideCanvas}>
			{#if cursorCanvasPos}
				X {cursorCanvasPos.x}, Y {cursorCanvasPos.y}
			{:else}
				{canvasWidth}×{canvasHeight}
			{/if}
		</span>
		<span class="status-sep">·</span>
		<span class="status-hint">Alt+휠 굵기 · 우클릭 이동 · Alt+클릭 스포이드</span>
	</div>

	<!-- Bottom Floating Glassmorphism Toolbar -->
	<div class="floating-dock" role="toolbar" aria-label="그리기 도구 모음">
		<!-- Tools -->
		<div class="tool-pill-group">
			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'pen'}
				onclick={() => selectTool('pen')}
				title="펜 (P / B)"
				aria-label="펜"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
				</svg>
			</button>

			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'highlighter'}
				onclick={() => selectTool('highlighter')}
				title="형광펜 (H)"
				aria-label="형광펜"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="m9 11-6 6v3h9l3-3" />
					<path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
				</svg>
			</button>

			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'eraser'}
				onclick={() => selectTool('eraser')}
				title="지우개 (E)"
				aria-label="지우개"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
					<path d="M22 21H7" />
					<path d="m5 11 9 9" />
				</svg>
			</button>

			<div class="tool-mini-sep"></div>

			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'line'}
				onclick={() => selectTool('line')}
				title="직선 (L · Shift로 45° 정렬)"
				aria-label="직선"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
					<line x1="5" y1="19" x2="19" y2="5" />
				</svg>
			</button>

			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'rect'}
				onclick={() => selectTool('rect')}
				title="사각형 (R · Shift로 정사각형)"
				aria-label="사각형"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect width="16" height="16" x="4" y="4" rx="2" />
				</svg>
			</button>

			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'ellipse'}
				onclick={() => selectTool('ellipse')}
				title="원 / 타원 (C · Shift로 정원)"
				aria-label="원 또는 타원"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<circle cx="12" cy="12" r="8" />
				</svg>
			</button>

			<div class="tool-mini-sep"></div>

			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'eyedropper'}
				onclick={() => selectTool('eyedropper')}
				title="스포이드 (I 또는 Alt+클릭)"
				aria-label="스포이드"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="m2 22 1-1h3l9-9" />
					<path d="M3 21v-3l9-9" />
					<path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
				</svg>
			</button>

			<button
				type="button"
				class="tool-btn"
				class:active={effectiveTool === 'hand'}
				onclick={() => selectTool('hand')}
				title="화면 이동 (V · Space 또는 우클릭 드래그)"
				aria-label="화면 이동"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2" />
					<path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2" />
					<path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8" />
					<path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
				</svg>
			</button>
		</div>

		<div class="dock-divider"></div>

		<!-- Colors -->
		<div class="color-section" class:dimmed={isColorDisabled}>
			<div class="swatch-list" role="group" aria-label="추천 색상">
				{#each COLOR_PALETTE as swatch, i (swatch.hex)}
					<button
						type="button"
						class="swatch-btn"
						class:active={currentColor.toLowerCase() === swatch.hex.toLowerCase()}
						style="background-color: {swatch.hex}"
						disabled={isColorDisabled}
						onclick={() => (currentColor = swatch.hex)}
						title={i < 9 ? `${swatch.name} (${i + 1})` : swatch.name}
						aria-label={swatch.name}
					></button>
				{/each}
			</div>

			<label class="color-picker-wrapper" title="사용자 지정 색상" style="background-color: {currentColor}">
				<input type="color" bind:value={currentColor} disabled={isColorDisabled} aria-label="색상 선택" />
				<span class="picker-ring" aria-hidden="true">+</span>
			</label>
		</div>

		<div class="dock-divider"></div>

		<!-- Brush Width & Opacity / Fill -->
		<div class="slider-group">
			<div class="slider-control" title="선 굵기 ([ / ] 또는 Alt+휠)">
				<span
					class="dot-preview"
					style="
						width: {Math.min(18, Math.max(4, activeWidth * 0.45))}px;
						height: {Math.min(18, Math.max(4, activeWidth * 0.45))}px;
						background-color: {isColorDisabled ? '#64748b' : currentColor};
						opacity: {effectiveTool === 'eraser' ? 0.6 : currentOpacity};
					"
				></span>
				<input
					type="range"
					min="1"
					max="60"
					value={activeWidth}
					oninput={(e) => setActiveWidth(Number((e.currentTarget as HTMLInputElement).value))}
					class="modern-slider"
					aria-label="선 굵기"
				/>
				<span class="slider-value">{activeWidth}px</span>
			</div>

			{#if effectiveTool !== 'eraser' && effectiveTool !== 'hand' && effectiveTool !== 'eyedropper'}
				<div class="slider-control opacity-control" title="투명도">
					<span class="slider-label">투명도</span>
					<input
						type="range"
						min="0.1"
						max="1"
						step="0.05"
						bind:value={currentOpacity}
						class="modern-slider short"
						aria-label="투명도"
					/>
					<span class="slider-value">{Math.round(currentOpacity * 100)}%</span>
				</div>
			{/if}

			{#if currentTool === 'rect' || currentTool === 'ellipse'}
				<button
					type="button"
					class="fill-toggle"
					class:active={shapeFillEnabled}
					onclick={() => (shapeFillEnabled = !shapeFillEnabled)}
					title="도형 내부 채우기 토글"
				>
					{shapeFillEnabled ? '채움' : '외곽선'}
				</button>
			{/if}
		</div>
	</div>

	<!-- Toast Notification -->
	{#if toastMessage}
		<div class="toast" role="status" aria-live="polite">{toastMessage}</div>
	{/if}

	<!-- Clear Confirmation Modal -->
	{#if showClearModal}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="modal-backdrop" onclick={() => (showClearModal = false)}>
			<div
				class="modal-card"
				role="dialog"
				aria-modal="true"
				aria-labelledby="clear-modal-title"
				tabindex="-1"
				onclick={(e) => e.stopPropagation()}
			>
				<h2 id="clear-modal-title">캔버스를 모두 지울까요?</h2>
				<p>
					현재 그려진 {elementCount}개의 요소를 모두 초기화합니다.<br />
					지운 직후에도 <strong>Ctrl+Z</strong>로 다시 되돌릴 수 있습니다.
				</p>
				<div class="modal-actions">
					<button type="button" class="btn-secondary" onclick={() => (showClearModal = false)}>
						취소
					</button>
					<button type="button" class="btn-danger" onclick={confirmClearCanvas}>
						모두 지우기
					</button>
				</div>
			</div>
		</div>
	{/if}

	<!-- Keyboard Shortcuts Modal -->
	{#if showShortcutsModal}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="modal-backdrop" onclick={() => (showShortcutsModal = false)}>
			<div
				class="modal-card shortcuts-card"
				role="dialog"
				aria-modal="true"
				aria-labelledby="shortcuts-modal-title"
				tabindex="-1"
				onclick={(e) => e.stopPropagation()}
			>
				<div class="modal-head">
					<h2 id="shortcuts-modal-title">데스크탑 단축키 안내</h2>
					<button type="button" class="close-btn" onclick={() => (showShortcutsModal = false)} aria-label="닫기">
						✕
					</button>
				</div>
				<div class="shortcut-grid">
					<div class="shortcut-row"><span>펜 / 형광펜 / 지우개</span><kbd>P</kbd> <kbd>H</kbd> <kbd>E</kbd></div>
					<div class="shortcut-row"><span>직선 / 사각형 / 원</span><kbd>L</kbd> <kbd>R</kbd> <kbd>C</kbd></div>
					<div class="shortcut-row"><span>스포이드 (색상 추출)</span><kbd>I</kbd> 또는 <kbd>Alt</kbd>+클릭</div>
					<div class="shortcut-row"><span>빠른 색상 선택</span><kbd>1</kbd> ~ <kbd>9</kbd></div>
					<div class="shortcut-row"><span>정사각형 · 정원 · 45°</span><kbd>Shift</kbd> + 드래그</div>
					<div class="shortcut-row"><span>화면 이동 (팬)</span><kbd>Space</kbd> / 우클릭 드래그</div>
					<div class="shortcut-row"><span>브러시 굵기 조절</span><kbd>[</kbd> <kbd>]</kbd> 또는 <kbd>Alt</kbd>+휠</div>
					<div class="shortcut-row"><span>실행 취소 / 다시 실행</span><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Shift+Z</kbd></div>
					<div class="shortcut-row"><span>확대·축소 / 맞춤 / 100%</span><kbd>+</kbd> <kbd>-</kbd> <kbd>0</kbd> <kbd>Ctrl+1</kbd></div>
					<div class="shortcut-row"><span>그리드 / 복사 / 저장</span><kbd>G</kbd> <kbd>Ctrl+C</kbd> <kbd>Ctrl+S</kbd></div>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		border: 0;
	}

	.studio-shell {
		position: relative;
		width: 100%;
		height: calc(100vh - 56px);
		overflow: hidden;
		background-color: #eef2f7;
		background-image: radial-gradient(#cbd5e1 1px, transparent 1px);
		background-size: 20px 20px;
		user-select: none;
		-webkit-user-select: none;
	}

	.canvas-viewport {
		position: absolute;
		inset: 0;
		touch-action: none;
		overflow: hidden;
	}

	.konva-host {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.canvas-viewport.cursor-none,
	.canvas-viewport.cursor-none :global(*) {
		cursor: none !important;
	}
	.canvas-viewport.cursor-grab,
	.canvas-viewport.cursor-grab :global(*) {
		cursor: grab !important;
	}
	.canvas-viewport.cursor-grabbing,
	.canvas-viewport.cursor-grabbing :global(*) {
		cursor: grabbing !important;
	}
	.canvas-viewport.cursor-crosshair,
	.canvas-viewport.cursor-crosshair :global(*) {
		cursor: crosshair !important;
	}

	.brush-cursor {
		position: absolute;
		pointer-events: none;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		border: 1.5px solid #2563eb;
		box-shadow:
			0 0 0 1px rgba(255, 255, 255, 0.9),
			inset 0 0 0 1px rgba(255, 255, 255, 0.65);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 30;
		will-change: left, top, width, height;
	}

	.brush-cursor.is-eraser {
		border-style: dashed;
		box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.95);
	}

	.brush-cursor.is-highlighter {
		opacity: 0.85;
	}

	.brush-cursor-dot {
		width: 3px;
		height: 3px;
		border-radius: 50%;
		box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.95);
		flex-shrink: 0;
	}

	.desktop-status-bar {
		position: absolute;
		top: 66px;
		left: 16px;
		z-index: 35;
		pointer-events: none;
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 5px 11px;
		background: rgba(255, 255, 255, 0.82);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border: 1px solid rgba(226, 232, 240, 0.9);
		border-radius: 10px;
		box-shadow: 0 4px 12px -4px rgba(15, 23, 42, 0.08);
		font-size: 11.5px;
		color: #475569;
	}

	.status-tool {
		font-weight: 700;
		color: #0f172a;
	}

	.status-coords {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-weight: 600;
		color: #2563eb;
		min-width: 82px;
	}

	.status-coords.out {
		color: #94a3b8;
	}

	.status-sep {
		color: #cbd5e1;
	}

	.status-hint {
		color: #64748b;
	}

	/* Top HUD */
	.hud-top {
		position: absolute;
		top: 14px;
		left: 16px;
		right: 16px;
		z-index: 40;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		pointer-events: none;
	}

	.hud-pill {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 10px;
		background: rgba(255, 255, 255, 0.88);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
		border: 1px solid rgba(226, 232, 240, 0.9);
		border-radius: 16px;
		box-shadow: 0 6px 20px -6px rgba(15, 23, 42, 0.12);
	}

	.hud-group {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.hud-divider {
		width: 1px;
		height: 20px;
		background-color: #e2e8f0;
		flex-shrink: 0;
	}

	.preset-select {
		border: none;
		background: #f1f5f9;
		color: #334155;
		font-size: 12.5px;
		font-weight: 700;
		padding: 6px 10px;
		border-radius: 10px;
		cursor: pointer;
		outline: none;
	}

	.preset-select:hover {
		background: #e2e8f0;
	}

	.bg-switcher {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 0 4px;
	}

	.bg-dot {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		border: 1.5px solid #cbd5e1;
		cursor: pointer;
		padding: 0;
		transition: transform 0.15s, box-shadow 0.15s;
	}

	.bg-dot.checker {
		background-image:
			linear-gradient(45deg, #cbd5e1 25%, transparent 25%),
			linear-gradient(-45deg, #cbd5e1 25%, transparent 25%),
			linear-gradient(45deg, transparent 75%, #cbd5e1 75%),
			linear-gradient(-45deg, transparent 75%, #cbd5e1 75%);
		background-size: 8px 8px;
		background-position: 0 0, 0 4px, 4px -4px, -4px 0;
		background-color: white;
	}

	.bg-dot:hover {
		transform: scale(1.12);
	}

	.bg-dot.active {
		box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #2563eb;
		border-color: #2563eb;
	}

	.save-badge {
		font-size: 11.5px;
		font-weight: 700;
		color: #059669;
		background: #ecfdf5;
		padding: 4px 8px;
		border-radius: 9999px;
		white-space: nowrap;
	}

	.hud-icon-btn {
		width: 32px;
		height: 32px;
		border-radius: 10px;
		border: none;
		background: transparent;
		color: #334155;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.hud-icon-btn:hover:not(:disabled) {
		background: #f1f5f9;
		color: #0f172a;
	}

	.hud-icon-btn.active {
		background: #eff6ff;
		color: #2563eb;
	}

	.hud-icon-btn:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}

	.clear-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 6px 12px;
		background: #fef2f2;
		color: #dc2626;
		border: 1px solid #fecaca;
		border-radius: 11px;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
		white-space: nowrap;
		transition: all 0.16s ease;
	}

	.clear-btn:hover:not(:disabled) {
		background: #fee2e2;
		border-color: #fca5a5;
		color: #b91c1c;
	}

	.clear-btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.zoom-controls {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.zoom-label {
		border: none;
		background: transparent;
		color: #334155;
		font-size: 12.5px;
		font-weight: 700;
		min-width: 46px;
		padding: 5px 6px;
		border-radius: 8px;
		cursor: pointer;
		text-align: center;
	}

	.zoom-label:hover {
		background: #f1f5f9;
	}

	.export-anchor {
		position: relative;
	}

	.export-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 7px 14px;
		background: #0f172a;
		color: white;
		border: none;
		border-radius: 11px;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.18s ease;
	}

	.export-btn:hover {
		background: #1e293b;
		transform: translateY(-1px);
	}

	.export-menu {
		position: absolute;
		top: calc(100% + 10px);
		right: 0;
		width: 230px;
		padding: 6px;
		background: rgba(255, 255, 255, 0.96);
		backdrop-filter: blur(16px);
		border: 1px solid #e2e8f0;
		border-radius: 14px;
		box-shadow: 0 18px 36px -8px rgba(15, 23, 42, 0.18);
		display: flex;
		flex-direction: column;
		gap: 2px;
		z-index: 60;
	}

	.export-item {
		width: 100%;
		text-align: left;
		border: none;
		background: transparent;
		padding: 9px 11px;
		border-radius: 10px;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 2px;
		transition: background 0.14s ease;
	}

	.export-item:hover {
		background: #f1f5f9;
	}

	.export-item-title {
		font-size: 13px;
		font-weight: 700;
		color: #0f172a;
	}

	.export-item-sub {
		font-size: 11.5px;
		color: #64748b;
	}

	.export-sep {
		height: 1px;
		background: #e2e8f0;
		margin: 4px 6px;
	}

	/* Bottom Floating Dock */
	.floating-dock {
		position: absolute;
		bottom: 18px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 40;
		width: max-content;
		max-width: calc(100vw - 24px);
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px 14px;
		background: rgba(255, 255, 255, 0.9);
		backdrop-filter: blur(18px);
		-webkit-backdrop-filter: blur(18px);
		border: 1px solid rgba(226, 232, 240, 0.95);
		border-radius: 22px;
		box-shadow:
			0 12px 32px -8px rgba(15, 23, 42, 0.16),
			0 4px 10px -4px rgba(15, 23, 42, 0.08);
		overflow-x: auto;
		scrollbar-width: none;
	}

	.floating-dock::-webkit-scrollbar {
		display: none;
	}

	.tool-pill-group {
		display: flex;
		align-items: center;
		gap: 4px;
		background: #f1f5f9;
		padding: 4px;
		border-radius: 14px;
		flex-shrink: 0;
	}

	.tool-btn {
		width: 36px;
		height: 36px;
		border-radius: 11px;
		border: none;
		background: transparent;
		color: #475569;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: all 0.16s ease;
		flex-shrink: 0;
	}

	.tool-btn:hover:not(.active) {
		background: rgba(255, 255, 255, 0.65);
		color: #0f172a;
	}

	.tool-btn.active {
		background: #0f172a;
		color: white;
		box-shadow: 0 3px 8px rgba(15, 23, 42, 0.22);
	}

	.tool-mini-sep {
		width: 1px;
		height: 18px;
		background: #cbd5e1;
		margin: 0 2px;
	}

	.dock-divider {
		width: 1px;
		height: 28px;
		background: #e2e8f0;
		flex-shrink: 0;
	}

	.color-section {
		display: flex;
		align-items: center;
		gap: 8px;
		transition: opacity 0.2s ease;
		flex-shrink: 0;
	}

	.color-section.dimmed {
		opacity: 0.3;
		pointer-events: none;
	}

	.swatch-list {
		display: grid;
		grid-template-columns: repeat(5, 20px);
		gap: 5px;
	}

	.swatch-btn {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		border: 1.5px solid rgba(15, 23, 42, 0.14);
		cursor: pointer;
		padding: 0;
		transition: transform 0.14s ease, box-shadow 0.14s ease;
	}

	.swatch-btn:hover {
		transform: scale(1.16);
	}

	.swatch-btn.active {
		box-shadow: 0 0 0 2px white, 0 0 0 4px #2563eb;
		transform: scale(1.1);
	}

	.color-picker-wrapper {
		width: 34px;
		height: 34px;
		border-radius: 50%;
		overflow: hidden;
		position: relative;
		box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.7), 0 0 0 1.5px rgba(15, 23, 42, 0.15);
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		transition: transform 0.15s ease;
	}

	.color-picker-wrapper:hover {
		transform: scale(1.08);
	}

	.color-picker-wrapper input[type='color'] {
		position: absolute;
		inset: -10px;
		width: 60px;
		height: 60px;
		opacity: 0;
		cursor: pointer;
	}

	.picker-ring {
		font-size: 13px;
		font-weight: 800;
		color: white;
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
		pointer-events: none;
	}

	.slider-group {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	.slider-control {
		display: flex;
		align-items: center;
		gap: 8px;
		background: #f1f5f9;
		padding: 6px 12px;
		border-radius: 12px;
	}

	.dot-preview {
		border-radius: 50%;
		display: inline-block;
		flex-shrink: 0;
		box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.15);
	}

	.slider-label {
		font-size: 11.5px;
		font-weight: 700;
		color: #64748b;
	}

	.slider-value {
		font-size: 12px;
		font-weight: 700;
		color: #334155;
		min-width: 34px;
		text-align: right;
	}

	.modern-slider {
		-webkit-appearance: none;
		appearance: none;
		width: 82px;
		height: 5px;
		background: #cbd5e1;
		border-radius: 9999px;
		outline: none;
	}

	.modern-slider.short {
		width: 62px;
	}

	.modern-slider::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: white;
		border: 2px solid #0f172a;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2);
		cursor: pointer;
	}

	.fill-toggle {
		border: 1px solid #cbd5e1;
		background: white;
		color: #334155;
		font-size: 12px;
		font-weight: 700;
		padding: 7px 11px;
		border-radius: 11px;
		cursor: pointer;
		white-space: nowrap;
		flex-shrink: 0;
		transition: all 0.15s ease;
	}

	.fill-toggle.active {
		background: #2563eb;
		border-color: #2563eb;
		color: white;
	}

	/* Toast */
	.toast {
		position: absolute;
		top: 72px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 70;
		padding: 9px 18px;
		background: rgba(15, 23, 42, 0.92);
		color: white;
		font-size: 13px;
		font-weight: 600;
		border-radius: 9999px;
		box-shadow: 0 10px 24px -6px rgba(15, 23, 42, 0.35);
		animation: toastIn 0.2s ease-out;
		white-space: nowrap;
	}

	@keyframes toastIn {
		from {
			opacity: 0;
			transform: translate(-50%, -8px);
		}
		to {
			opacity: 1;
			transform: translate(-50%, 0);
		}
	}

	/* Modals */
	.modal-backdrop {
		position: fixed;
		inset: 0;
		z-index: 120;
		background: rgba(15, 23, 42, 0.42);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px;
	}

	.modal-card {
		width: 100%;
		max-width: 400px;
		background: white;
		border-radius: 20px;
		padding: 24px;
		box-shadow: 0 24px 48px -12px rgba(15, 23, 42, 0.28);
		border: 1px solid #e2e8f0;
	}

	.shortcuts-card {
		max-width: 460px;
	}

	.modal-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 16px;
	}

	.modal-card h2 {
		margin: 0 0 10px 0;
		font-size: 19px;
		font-weight: 800;
		color: #0f172a;
	}

	.modal-head h2 {
		margin: 0;
	}

	.modal-card p {
		margin: 0 0 22px 0;
		font-size: 14.5px;
		line-height: 1.6;
		color: #475569;
	}

	.close-btn {
		border: none;
		background: #f1f5f9;
		color: #475569;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		cursor: pointer;
		font-weight: 700;
	}

	.close-btn:hover {
		background: #e2e8f0;
		color: #0f172a;
	}

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
	}

	.btn-secondary,
	.btn-danger {
		padding: 9px 18px;
		border-radius: 11px;
		font-size: 14px;
		font-weight: 700;
		cursor: pointer;
		border: none;
	}

	.btn-secondary {
		background: #f1f5f9;
		color: #334155;
	}
	.btn-secondary:hover {
		background: #e2e8f0;
	}

	.btn-danger {
		background: #dc2626;
		color: white;
	}
	.btn-danger:hover {
		background: #b91c1c;
	}

	.shortcut-grid {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.shortcut-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		font-size: 13.5px;
		color: #334155;
		padding-bottom: 8px;
		border-bottom: 1px solid #f1f5f9;
	}

	.shortcut-row:last-child {
		border-bottom: none;
		padding-bottom: 0;
	}

	.shortcut-row span {
		font-weight: 600;
		color: #0f172a;
		margin-right: auto;
	}

	kbd {
		background: #f1f5f9;
		border: 1px solid #cbd5e1;
		border-bottom-width: 2px;
		border-radius: 6px;
		padding: 2px 7px;
		font-size: 12px;
		font-weight: 700;
		color: #334155;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}

	@media (max-width: 900px) {
		.hud-top {
			flex-wrap: wrap;
			top: 10px;
			left: 10px;
			right: 10px;
			gap: 8px;
		}
		.save-badge,
		.opacity-control,
		.desktop-status-bar {
			display: none;
		}
		.floating-dock {
			bottom: 12px;
			padding: 7px 10px;
			gap: 8px;
		}
	}

	@media (max-width: 600px) {
		.preset-select {
			max-width: 104px;
			font-size: 11.5px;
			padding: 5px 6px;
		}
		.zoom-controls {
			display: none;
		}
		.clear-btn {
			padding: 7px 9px;
		}
		.clear-btn span {
			display: none;
		}
		.swatch-list {
			grid-template-columns: repeat(5, 18px);
			gap: 4px;
		}
		.swatch-btn {
			width: 18px;
			height: 18px;
		}
	}
</style>