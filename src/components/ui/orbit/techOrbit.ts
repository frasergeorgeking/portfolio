import { signalLazySceneReady } from "@/components/ui/loading/sceneLifecycle";
import { createGlobeCharge } from "./globeCharge";
import { setUpDragging } from "./orbitDrag";
import { createOrbitEffects } from "./orbitEffects";
import { loadOrbitGlobe } from "./orbitGlobe";
import { createOrbitSpin } from "./orbitSpin";
import { createOrbitTooltip } from "./orbitTooltip";
import { createRingMotion } from "./ringMotion";

/** Brings the orbit to life. Rejects if the globe can't load. */
export async function setUpOrbit(root: HTMLElement, boundaryId: string) {
	const stage = root.querySelector<HTMLElement>("[data-stage]");
	const canvas = root.querySelector<HTMLCanvasElement>("[data-globe]");
	const handle = root.querySelector<HTMLElement>("[data-globe-handle]");
	const effectsCanvas = root.querySelector<HTMLCanvasElement>("[data-effects]");
	const label = root.querySelector<HTMLElement>("[data-tooltip]");
	if (!stage || !canvas || !handle || !effectsCanvas || !label) {
		throw new Error("The tech stack orbit is missing required elements.");
	}

	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const lapMs = Number(canvas.dataset.lap) * 1000;
	const spin = createOrbitSpin(stage, lapMs, reducedMotion);

	await waitUntilNearby(root);
	const drawGlobe = await loadOrbitGlobe(canvas, spin.angle);

	const charge = createGlobeCharge(canvas, reducedMotion);
	const rings = createRingMotion([
		...root.querySelectorAll<HTMLElement>("[data-ring]"),
	]);
	const effects = createOrbitEffects(effectsCanvas, handle);
	const tooltip = createOrbitTooltip(root, label, {
		onShow: spin.slow,
		onHide: spin.resume,
	});

	const release = (isSwipe: boolean) => {
		const push = charge.release(isSwipe);
		if (!push) return;
		rings.push(push);
		effects.blast(push.strength, push.at);
	};

	setUpDragging(handle, {
		onPress: charge.press,
		onTap: () => release(false),
		onCancel: charge.cancel,
		onStart: () => {
			charge.lock();
			spin.startDrag();
		},
		onRotate: spin.drag,
		onEnd: (isReleased) => {
			if (isReleased) release(true);
			else charge.cancel();
			spin.endDrag(isReleased);
		},
	});

	animateWhileVisible(root, {
		onFrame: (now, elapsedMs) => {
			tooltip.update(spin.canCatch() && !charge.isHeld());
			spin.update(elapsedMs, charge.isHeld());
			const shake = charge.update(now, elapsedMs);
			if (shake) rings.shake(shake);
			rings.update(now, elapsedMs, charge.strain(now));
			effects.update(now, elapsedMs, charge.level(now));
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
