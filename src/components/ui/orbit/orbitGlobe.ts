/**
 * Loads the globe, and returns a function that draws it at its current angle.
 * Rejects if it can't be drawn.
 */
export async function loadOrbitGlobe(
	canvas: HTMLCanvasElement,
	angle: () => number,
) {
	const { default: createGlobe } = await import("cobe");
	const view = () => ({
		phi: angle(),
		width: canvas.offsetWidth,
		height: canvas.offsetWidth,
	});
	const globe = createGlobe(canvas, {
		...view(),
		devicePixelRatio: Math.min(window.devicePixelRatio, 2),
		theta: 0.25,
		dark: 1,
		diffuse: 1.2,
		mapSamples: 16000,
		mapBrightness: 5,
		baseColor: [0.3, 0.3, 0.3],
		markerColor: [0.98, 0.8, 0.08],
		glowColor: [0.2, 0.2, 0.2],
		markers: [],
	});
	const draw = () => globe.update(view());

	// The map isn't ready until just after the globe is created.
	await new Promise(requestAnimationFrame);
	draw();

	// Without WebGL or working shaders, cobe draws nothing instead of throwing.
	const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
	if (!gl?.getParameter(gl.CURRENT_PROGRAM)) {
		throw new Error("The tech stack globe needs WebGL.");
	}
	return draw;
}
