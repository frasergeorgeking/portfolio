import { signalLazySceneReady } from "@/components/ui/loading/sceneLifecycle";
import { setUpDragging } from "./orbitDrag";
import { loadOrbitGlobe } from "./orbitGlobe";
import { createOrbitSpin } from "./orbitSpin";
import { createOrbitTooltip } from "./orbitTooltip";

/** Brings the orbit to life. Rejects if the globe can't load. */
export async function setUpOrbit(root: HTMLElement, boundaryId: string) {
	const stage = root.querySelector<HTMLElement>("[data-stage]");
	const canvas = root.querySelector<HTMLCanvasElement>("[data-globe]");
	const handle = root.querySelector<HTMLElement>("[data-globe-handle]");
	const label = root.querySelector<HTMLElement>("[data-tooltip]");
	if (!stage || !canvas || !handle || !label) {
		throw new Error("The tech stack orbit is missing required elements.");
	}

	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const lapMs = Number(canvas.dataset.lap) * 1000;
	const spin = createOrbitSpin(stage, lapMs, reducedMotion);

	await waitUntilNearby(root);
	const drawGlobe = await loadOrbitGlobe(canvas, spin.angle);

	const tooltip = createOrbitTooltip(root, label, {
		onShow: spin.slow,
		onHide: spin.resume,
	});

	setUpDragging(handle, {
		onStart: spin.startDrag,
		onRotate: spin.drag,
		onEnd: spin.endDrag,
	});

	animateWhileVisible(root, {
		onFrame: (_now, elapsedMs) => {
			tooltip.update(spin.canCatch());
			spin.update(elapsedMs);
			drawGlobe();
			tooltip.place();
		},
		onStop: spin.settle,
	});

	signalLazySceneReady(boundaryId);
}

function waitUntilNearby(element: HTMLElement) {
	return new Promise<void>((resolve) => {
		const observer = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				observer.disconnect();
				resolve();
			},
			{ rootMargin: "200px" },
		);
		observer.observe(element);
	});
}

interface FrameHandlers {
	onFrame: (now: number, elapsedMs: number) => void;
	onStop: () => void;
}

function animateWhileVisible(
	element: HTMLElement,
	{ onFrame, onStop }: FrameHandlers,
) {
	let frame: number | undefined;
	let previous = 0;
	let isIntersecting = false;

	const tick = () => {
		const now = performance.now();
		const elapsedMs = Math.min(now - previous, 50);
		previous = now;
		onFrame(now, elapsedMs);
		frame = requestAnimationFrame(tick);
	};

	const update = () => {
		const isVisible = isIntersecting && document.visibilityState === "visible";
		if (isVisible && frame === undefined) {
			previous = performance.now();
			frame = requestAnimationFrame(tick);
		} else if (!isVisible && frame !== undefined) {
			cancelAnimationFrame(frame);
			frame = undefined;
			onStop();
		}
	};

	new IntersectionObserver(([entry]) => {
		isIntersecting = entry.isIntersecting;
		update();
	}).observe(element);
	document.addEventListener("visibilitychange", update);
}
