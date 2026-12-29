import { signalLazySceneReady } from "@/components/ui/loading/sceneLifecycle";
import { loadOrbitGlobe } from "./orbitGlobe";
import { createOrbitSpin } from "./orbitSpin";

/** Brings the orbit to life. Rejects if the globe can't load. */
export async function setUpOrbit(root: HTMLElement, boundaryId: string) {
	const stage = root.querySelector<HTMLElement>("[data-stage]");
	const canvas = root.querySelector<HTMLCanvasElement>("[data-globe]");
	if (!stage || !canvas) {
		throw new Error("The tech stack orbit is missing required elements.");
	}

	const lapMs = Number(canvas.dataset.lap) * 1000;
	const spin = createOrbitSpin(stage, lapMs);

	await waitUntilNearby(root);
	const drawGlobe = await loadOrbitGlobe(canvas, spin.angle);

	animateWhileVisible(root, drawGlobe);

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

function animateWhileVisible(element: HTMLElement, onFrame: () => void) {
	let frame: number | undefined;
	let isIntersecting = false;

	const tick = () => {
		onFrame();
		frame = requestAnimationFrame(tick);
	};

	const update = () => {
		const isVisible = isIntersecting && document.visibilityState === "visible";
		if (isVisible && frame === undefined) {
			frame = requestAnimationFrame(tick);
		} else if (!isVisible && frame !== undefined) {
			cancelAnimationFrame(frame);
			frame = undefined;
		}
	};

	new IntersectionObserver(([entry]) => {
		isIntersecting = entry.isIntersecting;
		update();
	}).observe(element);
	document.addEventListener("visibilitychange", update);
}
