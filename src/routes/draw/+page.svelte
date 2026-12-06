<script lang="ts">
	import { onMount } from 'svelte';
	import Konva from 'konva';
	import {
		CANVAS_SIZE_PRESETS,
		COLOR_PALETTE,
		createElementId,
		type ArrowElement,
		type CanvasBackground,
		type DrawElement,
		type EllipseElement,
		type FreehandElement,
		type LineElement,
		type Point,
		type RectElement,
		type StrokeDash,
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
	import CanvasTemplateModal from '$lib/draw/CanvasTemplateModal.svelte';
	import StudioInspector from '$lib/draw/StudioInspector.svelte';

	const TOOL_LABELS: Record<ToolType, string> = {
		pen: '펜',
		highlighter: '형광펜',
		eraser: '지우개',
		line: '직선',
		arrow: '화살표',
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
	let strokeDash = $state<StrokeDash>('solid');
	let shapeFillEnabled = $state(false);
	let rectCornerRadius = $state(0);
	let recentColors = $state<string[]>([]);

	// Canvas settings
	let canvasWidth = $state(CANVAS_SIZE_PRESETS[0].width);
	let canvasHeight = $state(CANVAS_SIZE_PRESETS[0].height);
	let background = $state<CanvasBackground>('white');
	let showGrid = $state(false);
	let gridSpacing = $state(32);
	let zoomScale = $state(1);

	// History & persistence state
	let history = $state<HistoryState<DrawElement>>(createHistory([]));
	let hydrated = $state(false);
	let saveStatus = $state<'idle' | 'saved'>('idle');

	// UI overlays & studio panels
	let showInspector = $state(true);
	let showTemplateModal = $state(false);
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

	// Imperative drawing session state (non-reactive for 60fps pointer updates)
	let isDrawing = false;
	let activeFreehand: FreehandElement | null = null;
	let activeFreehandNode: Konva.Line | null = null;
	let shapeStartPoint: Point | null = null;
	let activeShapeElement: LineElement | ArrowElement | RectElement | EllipseElement | null = null;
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
		effectiveTool === 'line' ||
			effectiveTool === 'arrow' ||
			effectiveTool === 'rect' ||
			effectiveTool === 'ellipse'
	);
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

	let activeTemplateName = $derived(
		CANVAS_SIZE_PRESETS.find((p) => p.width === canvasWidth && p.height === canvasHeight)?.name ??
			'사용자 지정'
	);

	function recordRecentColor(hex: string) {
		const normalized = hex.toLowerCase();
		recentColors = [normalized, ...recentColors.filter((c) => c !== normalized)].slice(0, 8);
	}

	function handleColorChange(hex: string) {
		currentColor = hex;
		recordRecentColor(hex);
	}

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
			handleColorChange(hex);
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
		const isMobile = rect.width < 900;
		const fit = fitCanvasToViewport(
			rect.width,
			rect.height,
			canvasWidth,
			canvasHeight,
			isMobile
				? { top: 20, right: 16, bottom: 86, left: 16 }
				: { top: 28, right: 32, bottom: 52, left: 32 }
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

			const isMeaningful =
				finished.type === 'line' || finished.type === 'arrow'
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

	function applyCanvasSize(width: number, height: number, label?: string) {
		canvasWidth = width;
		canvasHeight = height;
		queueMicrotask(() => {
			syncLiveDrawingLayer();
			fitToScreen();
		});
		if (label) {
			showToast(`캔버스 변경: ${label}`);
		}
	}

	function swapCanvasOrientation() {
		applyCanvasSize(canvasHeight, canvasWidth, `${canvasHeight}×${canvasWidth}`);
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

		let element: LineElement | ArrowElement | RectElement | EllipseElement | null = null;
		const id = activeShapeElement?.id ?? createElementId();
		const fill = shapeFillEnabled ? currentColor : null;

		if (currentTool === 'line' || currentTool === 'arrow') {
			const constrained = constrainLineEndpoint(shapeStartPoint, endPoint, shiftKey);
			element = {
				id,
				type: currentTool,
				points: [shapeStartPoint.x, shapeStartPoint.y, constrained.x, constrained.y],
				color: currentColor,
				width: activeWidth,
				opacity: currentOpacity,
				dash: strokeDash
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
				opacity: currentOpacity,
				dash: strokeDash,
				cornerRadius: rectCornerRadius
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
				opacity: currentOpacity,
				dash: strokeDash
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
		const spacing = gridSpacing;

		if (bgLayer) {
			renderBackgroundLayer(bgLayer, w, h, bg);
		}
		if (gridLayer) {
			renderGridLayer(gridLayer, w, h, bg, grid, spacing);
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
		renderGridLayer(gridLayer, canvasWidth, canvasHeight, background, showGrid, gridSpacing);
		syncLiveDrawingLayer();
		fitToScreen();

		// Pointer / Mouse / Touch start
		stage.on('mousedown touchstart', (e) => {
			if (!stage) return;
			showExportMenu = false;

			// Handle two-finger touch pinch & pan
			if ('touches' in e.evt && e.evt.touches.length >= 2) {
				e.evt.preventDefault();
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
					opacity: effectiveTool === 'eraser' ? 1 : currentOpacity,
					dash: effectiveTool === 'pen' ? strokeDash : undefined
				};
				activeFreehand = element;
				const node = createKonvaNode(element) as Konva.Line;
				activeFreehandNode = node;
				drawingLayer?.add(node);
				drawingLayer?.batchDraw();
			} else if (
				effectiveTool === 'line' ||
				effectiveTool === 'arrow' ||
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
				showTemplateModal = false;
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
					handleColorChange(swatch.hex);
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
				case 'a':
					selectTool('arrow');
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
	<title>캔버스 스튜디오 - Yumi Draw</title>
</svelte:head>

<div class="studio-shell">
	<!-- Top Professional Studio Bar -->
	<div class="studio-topbar">
		<div class="topbar-left">
			<button
				type="button"
				class="template-trigger"
				onclick={() => (showTemplateModal = true)}
				title="캔버스 사이즈 템플릿 선택"
			>
				<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect width="18" height="14" x="3" y="5" rx="2" />
					<path d="M7 15h4" />
				</svg>
				<span class="tpl-trigger-name">{activeTemplateName}</span>
				<span class="tpl-trigger-dims">{canvasWidth}×{canvasHeight}</span>
				<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
					<path d="m6 9 6 6 6-6" />
				</svg>
			</button>

			<button
				type="button"
				class="bar-icon-btn swap-btn"
				onclick={swapCanvasOrientation}
				title="가로/세로 방향 전환"
				aria-label="가로 세로 방향 전환"
			>
				⇄
			</button>

			<button
				type="button"
				class="bar-icon-btn"
				class:active={showGrid}
				onclick={() => (showGrid = !showGrid)}
				title="그리드 토글 (G)"
				aria-label="그리드 토글"
				aria-pressed={showGrid}
			>
				<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect width="18" height="18" x="3" y="3" rx="2" />
					<path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
				</svg>
			</button>

			{#if saveStatus === 'saved'}
				<span class="save-badge" title="브라우저에 자동 저장됨">자동 저장됨</span>
			{/if}
		</div>

		<div class="topbar-center">
			<div class="bar-group">
				<button
					type="button"
					class="bar-icon-btn"
					onclick={handleUndo}
					disabled={!canUndoState}
					title="실행 취소 (Ctrl+Z)"
					aria-label="실행 취소"
				>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M3 7v6h6" />
						<path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
					</svg>
				</button>
				<button
					type="button"
					class="bar-icon-btn"
					onclick={handleRedo}
					disabled={!canRedoState}
					title="다시 실행 (Ctrl+Shift+Z)"
					aria-label="다시 실행"
				>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M21 7v6h-6" />
						<path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
					</svg>
				</button>
			</div>

			<div class="bar-divider zoom-divider"></div>

			<div class="zoom-controls" aria-label="확대 및 축소">
				<button
					type="button"
					class="bar-icon-btn"
					onclick={() => zoomByFactor(1 / 1.15)}
					title="축소 (-)"
					aria-label="축소"
				>
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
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
					class="bar-icon-btn"
					onclick={() => zoomByFactor(1.15)}
					title="확대 (+)"
					aria-label="확대"
				>
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
						<path d="M12 5v14M5 12h14" />
					</svg>
				</button>
				<button
					type="button"
					class="zoom-fit-btn"
					onclick={zoomToActualSize}
					title="100% 실제 크기 (Ctrl+1)"
				>
					1:1
				</button>
			</div>
		</div>

		<div class="topbar-right">
			<button
				type="button"
				class="bar-icon-btn shortcuts-btn"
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
				class="bar-icon-btn inspector-toggle"
				class:active={showInspector}
				onclick={() => (showInspector = !showInspector)}
				title={showInspector ? '속성 패널 숨기기' : '속성 패널 열기'}
				aria-label="속성 패널 토글"
				aria-pressed={showInspector}
			>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect width="18" height="18" x="3" y="3" rx="2" />
					<path d="M15 3v18" />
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
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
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
							<span class="export-item-sub">Ctrl+C · 바로 붙여넣기 가능</span>
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<!-- Main 3-Column Desktop Studio Body -->
	<div class="studio-body">
		<!-- Left Vertical Tool Sidebar (Desktop) -->
		<nav class="left-tool-rail" aria-label="드로잉 도구 사이드바">
			<div class="rail-section">
				<span class="rail-label">그리기</span>
				<button
					type="button"
					class="rail-btn"
					class:active={effectiveTool === 'pen'}
					onclick={() => selectTool('pen')}
					title="펜 (P / B)"
					aria-label="펜"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
					</svg>
					<span class="rail-key">P</span>
				</button>

				<button
					type="button"
					class="rail-btn"
					class:active={effectiveTool === 'highlighter'}
					onclick={() => selectTool('highlighter')}
					title="형광펜 (H)"
					aria-label="형광펜"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="m9 11-6 6v3h9l3-3" />
						<path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
					</svg>
					<span class="rail-key">H</span>
				</button>

				<button
					type="button"
					class="rail-btn"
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
					<span class="rail-key">E</span>
				</button>
			</div>

			<div class="rail-divider"></div>

			<div class="rail-section">
				<span class="rail-label">도형</span>
				<button
					type="button"
					class="rail-btn"
					class:active={effectiveTool === 'line'}
					onclick={() => selectTool('line')}
					title="직선 (L · Shift로 45° 정렬)"
					aria-label="직선"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
						<line x1="5" y1="19" x2="19" y2="5" />
					</svg>
					<span class="rail-key">L</span>
				</button>

				<button
					type="button"
					class="rail-btn"
					class:active={effectiveTool === 'arrow'}
					onclick={() => selectTool('arrow')}
					title="화살표 (A · Shift로 45° 정렬)"
					aria-label="화살표"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M5 19 19 5" />
						<path d="M9 5h10v10" />
					</svg>
					<span class="rail-key">A</span>
				</button>

				<button
					type="button"
					class="rail-btn"
					class:active={effectiveTool === 'rect'}
					onclick={() => selectTool('rect')}
					title="사각형 (R · Shift로 정사각형)"
					aria-label="사각형"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<rect width="16" height="16" x="4" y="4" rx="2" />
					</svg>
					<span class="rail-key">R</span>
				</button>

				<button
					type="button"
					class="rail-btn"
					class:active={effectiveTool === 'ellipse'}
					onclick={() => selectTool('ellipse')}
					title="원 / 타원 (C · Shift로 정원)"
					aria-label="원 또는 타원"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<circle cx="12" cy="12" r="8" />
					</svg>
					<span class="rail-key">C</span>
				</button>
			</div>

			<div class="rail-divider"></div>

			<div class="rail-section">
				<span class="rail-label">탐색</span>
				<button
					type="button"
					class="rail-btn"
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
					<span class="rail-key">I</span>
				</button>

				<button
					type="button"
					class="rail-btn"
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
					<span class="rail-key">V</span>
				</button>
			</div>
		</nav>

		<!-- Center Interactive Canvas Workspace -->
		<div class="canvas-stage-area">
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

			<!-- Bottom-Left Desktop Status Bar -->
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

			<!-- Mobile/Tablet Compact Bottom Dock (< 900px only) -->
			<div class="mobile-dock" role="toolbar" aria-label="모바일 도구 모음">
				<div class="m-group">
					<button type="button" class="m-btn" class:active={effectiveTool === 'pen'} onclick={() => selectTool('pen')} aria-label="펜">펜</button>
					<button type="button" class="m-btn" class:active={effectiveTool === 'highlighter'} onclick={() => selectTool('highlighter')} aria-label="형광펜">형광</button>
					<button type="button" class="m-btn" class:active={effectiveTool === 'eraser'} onclick={() => selectTool('eraser')} aria-label="지우개">지우개</button>
					<button type="button" class="m-btn" class:active={effectiveTool === 'arrow'} onclick={() => selectTool('arrow')} aria-label="화살표">화살표</button>
					<button type="button" class="m-btn" class:active={effectiveTool === 'rect'} onclick={() => selectTool('rect')} aria-label="사각형">사각</button>
					<button type="button" class="m-btn" class:active={effectiveTool === 'ellipse'} onclick={() => selectTool('ellipse')} aria-label="원">원</button>
				</div>
				<label class="m-color" style="background-color: {currentColor}">
					<input
						type="color"
						value={currentColor}
						oninput={(e) => handleColorChange((e.currentTarget as HTMLInputElement).value)}
						aria-label="색상 선택"
					/>
				</label>
				<input
					type="range"
					min="1"
					max="60"
					value={activeWidth}
					oninput={(e) => setActiveWidth(Number((e.currentTarget as HTMLInputElement).value))}
					class="m-slider"
					aria-label="선 굵기"
				/>
				<span class="m-width">{activeWidth}px</span>
			</div>
		</div>

		<!-- Right Pro Inspector Sidebar (Desktop) -->
		{#if showInspector}
			<div class="inspector-wrap">
				<StudioInspector
					{effectiveTool}
					{activeToolLabel}
					{currentColor}
					{activeWidth}
					{currentOpacity}
					{strokeDash}
					{shapeFillEnabled}
					{rectCornerRadius}
					{recentColors}
					{canvasWidth}
					{canvasHeight}
					{activeTemplateName}
					{background}
					{showGrid}
					{gridSpacing}
					onColorChange={handleColorChange}
					onWidthChange={setActiveWidth}
					onOpacityChange={(op) => (currentOpacity = op)}
					onDashChange={(d) => (strokeDash = d)}
					onShapeFillChange={(f) => (shapeFillEnabled = f)}
					onCornerRadiusChange={(r) => (rectCornerRadius = r)}
					onBackgroundChange={(bg) => (background = bg)}
					onGridToggle={() => (showGrid = !showGrid)}
					onGridSpacingChange={(sp) => (gridSpacing = sp)}
					onOpenTemplates={() => (showTemplateModal = true)}
					onSwapOrientation={swapCanvasOrientation}
				/>
			</div>
		{/if}
	</div>

	<!-- Toast Notification -->
	{#if toastMessage}
		<div class="toast" role="status" aria-live="polite">{toastMessage}</div>
	{/if}

	<!-- Canvas Size Template Picker Modal -->
	<CanvasTemplateModal
		open={showTemplateModal}
		currentWidth={canvasWidth}
		currentHeight={canvasHeight}
		onSelectSize={applyCanvasSize}
		onClose={() => (showTemplateModal = false)}
	/>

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
					<div class="shortcut-row"><span>직선 / 화살표 / 사각형 / 원</span><kbd>L</kbd> <kbd>A</kbd> <kbd>R</kbd> <kbd>C</kbd></div>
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
	.studio-shell {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: calc(100vh - 56px);
		overflow: hidden;
		background-color: #eef2f7;
		user-select: none;
		-webkit-user-select: none;
	}

	/* Top Professional Studio Bar */
	.studio-topbar {
		height: 48px;
		padding: 0 14px;
		background: #ffffff;
		border-bottom: 1px solid #e2e8f0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-shrink: 0;
		z-index: 45;
	}

	.topbar-left,
	.topbar-center,
	.topbar-right {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.template-trigger {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 5px 11px;
		border-radius: 10px;
		border: 1px solid #e2e8f0;
		background: #f8fafc;
		color: #0f172a;
		font-size: 12.5px;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.template-trigger:hover {
		background: #f1f5f9;
		border-color: #cbd5e1;
	}

	.tpl-trigger-dims {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11.5px;
		font-weight: 700;
		color: #2563eb;
		background: #eff6ff;
		padding: 2px 6px;
		border-radius: 6px;
	}

	.bar-group {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.bar-divider {
		width: 1px;
		height: 20px;
		background: #e2e8f0;
		margin: 0 2px;
	}

	.bar-icon-btn {
		width: 31px;
		height: 31px;
		border-radius: 9px;
		border: none;
		background: transparent;
		color: #334155;
		font-size: 14px;
		font-weight: 700;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: all 0.14s ease;
	}

	.bar-icon-btn:hover:not(:disabled) {
		background: #f1f5f9;
		color: #0f172a;
	}

	.bar-icon-btn.active {
		background: #eff6ff;
		color: #2563eb;
	}

	.bar-icon-btn:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}

	.save-badge {
		font-size: 11px;
		font-weight: 700;
		color: #059669;
		background: #ecfdf5;
		padding: 3px 8px;
		border-radius: 9999px;
		white-space: nowrap;
	}

	.zoom-controls {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.zoom-label {
		border: none;
		background: transparent;
		color: #0f172a;
		font-size: 12px;
		font-weight: 700;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		min-width: 46px;
		padding: 5px 6px;
		border-radius: 8px;
		cursor: pointer;
		text-align: center;
	}

	.zoom-label:hover {
		background: #f1f5f9;
	}

	.zoom-fit-btn {
		border: 1px solid #e2e8f0;
		background: #f8fafc;
		color: #475569;
		font-size: 11px;
		font-weight: 700;
		padding: 3px 7px;
		border-radius: 7px;
		cursor: pointer;
	}

	.zoom-fit-btn:hover {
		background: #f1f5f9;
		color: #0f172a;
	}

	.clear-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 6px 11px;
		background: #fef2f2;
		color: #dc2626;
		border: 1px solid #fecaca;
		border-radius: 10px;
		font-size: 12.5px;
		font-weight: 700;
		cursor: pointer;
		white-space: nowrap;
		transition: all 0.15s ease;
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

	.export-anchor {
		position: relative;
	}

	.export-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 13px;
		background: #0f172a;
		color: #ffffff;
		border: none;
		border-radius: 10px;
		font-size: 12.5px;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.export-btn:hover {
		background: #1e293b;
	}

	.export-menu {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		width: 234px;
		padding: 6px;
		background: rgba(255, 255, 255, 0.98);
		backdrop-filter: blur(16px);
		border: 1px solid #e2e8f0;
		border-radius: 14px;
		box-shadow: 0 18px 36px -8px rgba(15, 23, 42, 0.2);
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

	/* Main 3-Column Studio Body */
	.studio-body {
		flex: 1;
		min-height: 0;
		display: flex;
		position: relative;
	}

	/* Left Vertical Tool Sidebar */
	.left-tool-rail {
		width: 62px;
		height: 100%;
		background: #ffffff;
		border-right: 1px solid #e2e8f0;
		padding: 10px 7px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		overflow-y: auto;
		flex-shrink: 0;
		z-index: 35;
	}

	.rail-section {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 5px;
		width: 100%;
	}

	.rail-label {
		font-size: 10px;
		font-weight: 800;
		color: #94a3b8;
		letter-spacing: -0.2px;
		margin-bottom: 1px;
	}

	.rail-btn {
		position: relative;
		width: 44px;
		height: 40px;
		border-radius: 11px;
		border: 1px solid transparent;
		background: transparent;
		color: #475569;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: all 0.14s ease;
	}

	.rail-btn:hover:not(.active) {
		background: #f1f5f9;
		color: #0f172a;
	}

	.rail-btn.active {
		background: #0f172a;
		color: #ffffff;
		box-shadow: 0 4px 10px -2px rgba(15, 23, 42, 0.3);
	}

	.rail-key {
		position: absolute;
		right: 4px;
		bottom: 3px;
		font-size: 9px;
		font-weight: 800;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		opacity: 0.6;
	}

	.rail-btn.active .rail-key {
		opacity: 0.85;
	}

	.rail-divider {
		width: 30px;
		height: 1px;
		background: #e2e8f0;
		flex-shrink: 0;
	}

	/* Center Canvas Stage Area */
	.canvas-stage-area {
		flex: 1;
		min-width: 0;
		position: relative;
		overflow: hidden;
		background-color: #eef2f7;
		background-image: radial-gradient(#cbd5e1 1px, transparent 1px);
		background-size: 20px 20px;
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

	/* Bottom-Left Desktop Status Bar */
	.desktop-status-bar {
		position: absolute;
		bottom: 12px;
		left: 14px;
		z-index: 32;
		pointer-events: none;
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 5px 11px;
		background: rgba(255, 255, 255, 0.88);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border: 1px solid rgba(226, 232, 240, 0.95);
		border-radius: 10px;
		box-shadow: 0 4px 12px -4px rgba(15, 23, 42, 0.1);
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

	.inspector-wrap {
		height: 100%;
		flex-shrink: 0;
	}

	/* Mobile Bottom Dock (Hidden on Desktop) */
	.mobile-dock {
		display: none;
	}

	/* Toast */
	.toast {
		position: fixed;
		top: 112px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 80;
		padding: 9px 18px;
		background: rgba(15, 23, 42, 0.92);
		color: #ffffff;
		font-size: 13px;
		font-weight: 600;
		border-radius: 9999px;
		box-shadow: 0 10px 24px -6px rgba(15, 23, 42, 0.35);
		white-space: nowrap;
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
		background: #ffffff;
		border-radius: 20px;
		padding: 24px;
		box-shadow: 0 24px 48px -12px rgba(15, 23, 42, 0.28);
		border: 1px solid #e2e8f0;
	}

	.shortcuts-card {
		max-width: 470px;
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

	.btn-danger {
		background: #dc2626;
		color: #ffffff;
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

	/* Tablet & Mobile Responsive Fallback */
	@media (max-width: 1024px) {
		.save-badge,
		.status-hint {
			display: none;
		}
	}

	@media (max-width: 900px) {
		.left-tool-rail,
		.inspector-wrap,
		.inspector-toggle,
		.desktop-status-bar,
		.zoom-fit-btn {
			display: none;
		}

		.mobile-dock {
			position: absolute;
			bottom: 12px;
			left: 50%;
			transform: translateX(-50%);
			z-index: 40;
			max-width: calc(100vw - 20px);
			display: flex;
			align-items: center;
			gap: 8px;
			padding: 7px 10px;
			background: rgba(255, 255, 255, 0.94);
			backdrop-filter: blur(14px);
			border: 1px solid #e2e8f0;
			border-radius: 16px;
			box-shadow: 0 10px 24px -6px rgba(15, 23, 42, 0.16);
			overflow-x: auto;
		}

		.m-group {
			display: flex;
			gap: 4px;
			flex-shrink: 0;
		}

		.m-btn {
			border: none;
			background: #f1f5f9;
			color: #334155;
			font-size: 11.5px;
			font-weight: 700;
			padding: 6px 9px;
			border-radius: 9px;
			cursor: pointer;
			white-space: nowrap;
		}

		.m-btn.active {
			background: #0f172a;
			color: #ffffff;
		}

		.m-color {
			width: 28px;
			height: 28px;
			border-radius: 50%;
			border: 1.5px solid rgba(15, 23, 42, 0.16);
			overflow: hidden;
			position: relative;
			flex-shrink: 0;
		}

		.m-color input {
			position: absolute;
			inset: -10px;
			width: 50px;
			height: 50px;
			opacity: 0;
		}

		.m-slider {
			width: 72px;
			flex-shrink: 0;
		}

		.m-width {
			font-size: 11.5px;
			font-weight: 700;
			color: #334155;
			min-width: 30px;
		}
	}

	@media (max-width: 640px) {
		.studio-topbar {
			padding: 0 10px;
			gap: 6px;
		}
		.topbar-left,
		.topbar-center,
		.topbar-right {
			gap: 4px;
		}
		.tpl-trigger-name,
		.zoom-controls,
		.zoom-divider,
		.swap-btn,
		.shortcuts-btn,
		.clear-btn span {
			display: none;
		}
		.template-trigger {
			padding: 4px 7px;
			gap: 4px;
		}
		.tpl-trigger-dims {
			font-size: 11px;
			padding: 2px 5px;
		}
		.bar-icon-btn {
			width: 28px;
			height: 28px;
		}
		.clear-btn {
			padding: 6px 8px;
		}
		.export-btn {
			padding: 6px 11px;
			font-size: 12px;
			white-space: nowrap;
			flex-shrink: 0;
		}
		.export-menu {
			max-width: calc(100vw - 20px);
		}
	}
</style>