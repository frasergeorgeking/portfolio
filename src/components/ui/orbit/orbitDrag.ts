const DRAG_CONFIG = {
	intentThreshold: 6,
	horizontalIntentRatio: 1.15,
} as const;

interface DragHandlers {
	onStart: () => void;
	onRotate: (radians: number) => void;
	onEnd: (isReleased: boolean) => void;
}

/** Sideways dragging only, so a vertical swipe still scrolls the page. */
export function setUpDragging(
	handle: HTMLElement,
	{ onStart, onRotate, onEnd }: DragHandlers,
) {
	let pointerId: number | null = null;
	let intent: "pending" | "horizontal" | "vertical" = "pending";
	let startX = 0;
	let startY = 0;
	let previousX = 0;

	const detectIntent = (event: PointerEvent): typeof intent => {
		const x = Math.abs(event.clientX - startX);
		// Dragging a mouse never scrolls the page.
		const y =
			event.pointerType === "mouse" ? 0 : Math.abs(event.clientY - startY);
		if (Math.max(x, y) < DRAG_CONFIG.intentThreshold) return "pending";
		return x < y * DRAG_CONFIG.horizontalIntentRatio
			? "vertical"
			: "horizontal";
	};

	const finish = (isReleased: boolean) => {
		pointerId = null;
		if (intent !== "horizontal") return;
		handle.classList.remove("is-grabbed");
		onEnd(isReleased);
	};

	const release = (event: PointerEvent) => {
		if (event.pointerId === pointerId) finish(event.type === "pointerup");
	};

	handle.addEventListener("pointerdown", (event) => {
		if (pointerId !== null) return;
		// On a Mac, control-click opens the context menu and may never release.
		if (event.pointerType === "mouse" && (event.button !== 0 || event.ctrlKey))
			return;
		pointerId = event.pointerId;
		intent = "pending";
		startX = event.clientX;
		startY = event.clientY;
	});

	// On the window, as a quick flick can leave the globe before it is captured.
	window.addEventListener("pointermove", (event) => {
		if (event.pointerId !== pointerId) return;

		if (intent === "horizontal") {
			const radius = handle.offsetWidth / 2;
			onRotate((event.clientX - previousX) / radius);
			previousX = event.clientX;
		} else if (intent === "pending") {
			intent = detectIntent(event);
			if (intent !== "horizontal") return;
			previousX = event.clientX;
			handle.setPointerCapture(event.pointerId);
			handle.classList.add("is-grabbed");
			onStart();
		}
	});

	window.addEventListener("pointerup", release);
	window.addEventListener("pointercancel", release);
	// Switching away mid-press can lose the release.
	window.addEventListener("blur", () => {
		if (pointerId !== null) finish(false);
	});
}
