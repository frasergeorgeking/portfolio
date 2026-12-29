import { DOT_GRID } from "@/components/ui/background/dotGrid";
import { mix } from "./easing";

// Distances are in globe diameters unless noted.

const GATHER_CONFIG = {
	// Dots per second.
	minRate: 20,
	maxRate: 200,
	// Travel time at no charge and at full charge.
	slowMs: 900,
	fastMs: 380,
	minDistance: 0.25,
	maxDistance: 0.8,
	// Radians.
	swirl: 0.5,
} as const;

const BURST_CONFIG = {
	count: 170,
	minSpeed: 1,
	maxSpeed: 7,
	// Higher stops them sooner.
	drag: 2.4,
	minLifeMs: 600,
	maxLifeMs: 1500,
} as const;

// For dots left over when a charge is cancelled.
const LET_GO_CONFIG = { drag: 7, minLifeMs: 250, maxLifeMs: 500 } as const;

const WAVE_CONFIG = {
	durationMs: 1000,
	lead: 0.06,
	trail: 0.28,
	opacity: 0.95,
	glow: 0.12,
	// Pixels.
	swell: 1.1,
	push: 5,
} as const;

// The part of the globe inside the card, in radians anticlockwise from the
// right.
const VISIBLE_ARC = { from: 0, to: 3.4 } as const;

// Pixel radius at this globe width.
const DOT_SIZE = { min: 0.5, max: 1.3, globe: 240 } as const;
// How much of its recent path a dot's tail covers.
const TAIL_MS = 40;
const COLOUR = "255, 255, 255";

interface Point {
	x: number;
	y: number;
}

interface View {
	centre: Point;
	diameter: number;
	width: number;
	height: number;
}

interface GatheringDot {
	angle: number;
	distance: number;
	swirl: number;
	size: number;
	progress: number;
	durationMs: number;
}

interface Spark extends Point {
	velocityX: number;
	velocityY: number;
	size: number;
	opacity: number;
	drag: number;
	ageMs: number;
	lifeMs: number;
}

interface Wave {
	strength: number;
	ageMs: number;
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Draws the particles and shockwave behind the globe and its rings. */
export function createOrbitEffects(
	canvas: HTMLCanvasElement,
	globe: HTMLElement,
) {
	const context = canvas.getContext("2d");
	let gathering: GatheringDot[] = [];
	let sparks: Spark[] = [];
	let waves: Wave[] = [];
	let pending: { strength: number; at: number } | undefined;
	// Fraction of a dot carried between frames.
	let dotRemainder = 0;
	let isBlank = true;

	const gatheringPosition = (
		dot: GatheringDot,
		progress: number,
		diameter: number,
	): Point => {
		// Slow start, then rushes in.
		const pull = progress ** 2.4;
		const radius = diameter * (0.5 + dot.distance * (1 - pull) - 0.06 * pull);
		const angle = dot.angle + dot.swirl * pull;
		return { x: Math.cos(angle) * radius, y: -Math.sin(angle) * radius };
	};

	const gatheringOpacity = (dot: GatheringDot) =>
		Math.min(dot.progress * 2.5, 1) * 0.85;

	const letGo = (diameter: number) => {
		for (const dot of gathering) {
			// Keeps its current velocity.
			const stepMs = 8;
			const before = gatheringPosition(
				dot,
				Math.max(dot.progress - stepMs / dot.durationMs, 0),
				diameter,
			);
			const { x, y } = gatheringPosition(dot, dot.progress, diameter);
			sparks.push({
				x,
				y,
				velocityX: ((x - before.x) / stepMs) * 1000,
				velocityY: ((y - before.y) / stepMs) * 1000,
				size: dot.size,
				opacity: gatheringOpacity(dot),
				drag: LET_GO_CONFIG.drag,
				ageMs: 0,
				lifeMs: between(LET_GO_CONFIG.minLifeMs, LET_GO_CONFIG.maxLifeMs),
			});
		}
		gathering = [];
	};

	const gather = (charge: number, elapsedMs: number) => {
		if (charge > 0) {
			const { minRate, maxRate } = GATHER_CONFIG;
			dotRemainder += (mix(minRate, maxRate, charge ** 2) * elapsedMs) / 1000;
		} else {
			dotRemainder = 0;
		}
		for (; dotRemainder >= 1; dotRemainder--) {
			gathering.push({
				angle: between(VISIBLE_ARC.from, VISIBLE_ARC.to),
				distance: between(GATHER_CONFIG.minDistance, GATHER_CONFIG.maxDistance),
				swirl: GATHER_CONFIG.swirl * between(0.4, 1),
				size: between(DOT_SIZE.min, DOT_SIZE.max),
				progress: 0,
				durationMs: mix(GATHER_CONFIG.slowMs, GATHER_CONFIG.fastMs, charge),
			});
		}
		for (const dot of gathering) dot.progress += elapsedMs / dot.durationMs;
		gathering = gathering.filter((dot) => dot.progress < 1);
	};

	const burst = (strength: number, diameter: number) => {
		const addSpark = (x: number, y: number, size: number, opacity = 1) => {
			const distance = Math.hypot(x, y) || 1;
			const speed =
				between(BURST_CONFIG.minSpeed, BURST_CONFIG.maxSpeed) *
				mix(0.35, 1, strength) *
				diameter;
			sparks.push({
				x,
				y,
				velocityX: (x / distance) * speed,
				velocityY: (y / distance) * speed,
				size,
				opacity,
				drag: BURST_CONFIG.drag,
				ageMs: 0,
				lifeMs: between(BURST_CONFIG.minLifeMs, BURST_CONFIG.maxLifeMs),
			});
		};

		for (const dot of gathering) {
			const { x, y } = gatheringPosition(dot, dot.progress, diameter);
			addSpark(x, y, dot.size, gatheringOpacity(dot));
		}
		gathering = [];

		const count = Math.round(BURST_CONFIG.count * strength);
		for (let index = 0; index < count; index++) {
			const angle = between(VISIBLE_ARC.from, VISIBLE_ARC.to);
			const radius = diameter * 0.46;
			addSpark(
				Math.cos(angle) * radius,
				-Math.sin(angle) * radius,
				between(DOT_SIZE.min, DOT_SIZE.max),
			);
		}
		waves.push({ strength, ageMs: 0 });
	};

	const moveSparks = (elapsedMs: number) => {
		const seconds = elapsedMs / 1000;
		for (const spark of sparks) {
			spark.ageMs += elapsedMs;
			spark.x += spark.velocityX * seconds;
			spark.y += spark.velocityY * seconds;
			const slowdown = Math.exp(-spark.drag * seconds);
			spark.velocityX *= slowdown;
			spark.velocityY *= slowdown;
		}
		sparks = sparks.filter((spark) => spark.ageMs < spark.lifeMs);
	};

	const drawDot = (
		context: CanvasRenderingContext2D,
		from: Point,
		to: Point,
		size: number,
		opacity: number,
	) => {
		const colour = `rgba(${COLOUR}, ${opacity})`;
		const length = Math.hypot(to.x - from.x, to.y - from.y);
		context.beginPath();
		if (length < size * 1.5) {
			context.fillStyle = colour;
			context.arc(to.x, to.y, size, 0, Math.PI * 2);
		} else {
			const fade = context.createLinearGradient(from.x, from.y, to.x, to.y);
			fade.addColorStop(0, `rgba(${COLOUR}, 0)`);
			fade.addColorStop(0.6, `rgba(${COLOUR}, ${opacity * 0.3})`);
			fade.addColorStop(1, colour);
			context.fillStyle = fade;
			const direction = Math.atan2(to.y - from.y, to.x - from.x);
			context.moveTo(from.x, from.y);
			context.arc(
				to.x,
				to.y,
				size,
				direction - Math.PI / 2,
				direction + Math.PI / 2,
			);
		}
		context.fill();
	};

	const drawWave = (
		context: CanvasRenderingContext2D,
		wave: Wave,
		{ centre, diameter, width, height }: View,
	) => {
		const progress = wave.ageMs / WAVE_CONFIG.durationMs;
		const lead = WAVE_CONFIG.lead * diameter;
		const trail = WAVE_CONFIG.trail * diameter;
		const start = diameter * 0.45;
		const end = Math.hypot(centre.x, centre.y) + trail;
		const front = mix(start, end, 1 - (1 - progress) ** 2.5);
		// The square root keeps a tap's wave faint, but visible.
		const fade = Math.sqrt(wave.strength) * (1 - progress ** 2);

		const inner = Math.max(front - trail, 0);
		const outer = front + lead;
		const glow = context.createRadialGradient(0, 0, inner, 0, 0, outer);
		const peak = (front - inner) / (outer - inner);
		glow.addColorStop(0, `rgba(${COLOUR}, 0)`);
		glow.addColorStop(peak, `rgba(${COLOUR}, ${WAVE_CONFIG.glow * fade})`);
		glow.addColorStop(1, `rgba(${COLOUR}, 0)`);
		context.fillStyle = glow;
		context.fillRect(-centre.x, -centre.y, width, height);

		// The page's dots stay put as it scrolls, so find where they are now.
		const bounds = canvas.getBoundingClientRect();
		const { spacing, offset } = DOT_GRID;
		const firstDot = (edge: number) =>
			(((offset - edge) % spacing) + spacing) % spacing;
		for (let left = firstDot(bounds.left); left < width; left += spacing) {
			for (let top = firstDot(bounds.top); top < height; top += spacing) {
				const x = left - centre.x;
				const y = top - centre.y;
				const distance = Math.hypot(x, y);
				const behind = front - distance;
				const light = 1 - (behind < 0 ? -behind / lead : behind / trail);
				if (light <= 0) continue;
				const lit = light ** 1.5 * fade;
				const moved = 1 + (WAVE_CONFIG.push * lit) / (distance || 1);
				context.fillStyle = `rgba(${COLOUR}, ${WAVE_CONFIG.opacity * lit})`;
				context.beginPath();
				context.arc(
					x * moved,
					y * moved,
					DOT_GRID.radius + WAVE_CONFIG.swell * lit,
					0,
					Math.PI * 2,
				);
				context.fill();
			}
		}
	};

	const draw = (context: CanvasRenderingContext2D, diameter: number) => {
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		const ratio = Math.min(window.devicePixelRatio, 2);
		const pixelWidth = Math.round(width * ratio);
		const pixelHeight = Math.round(height * ratio);
		if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
			canvas.width = pixelWidth;
			canvas.height = pixelHeight;
		}
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		context.clearRect(0, 0, width, height);

		// These ignore the globe's transforms, so they give its middle.
		const centre = { x: globe.offsetLeft, y: globe.offsetTop };
		context.translate(centre.x, centre.y);
		for (const wave of waves) {
			drawWave(context, wave, { centre, diameter, width, height });
		}
		const scale = diameter / DOT_SIZE.globe;
		for (const dot of gathering) {
			const before = Math.max(dot.progress - TAIL_MS / dot.durationMs, 0);
			drawDot(
				context,
				gatheringPosition(dot, before, diameter),
				gatheringPosition(dot, dot.progress, diameter),
				dot.size * scale,
				gatheringOpacity(dot),
			);
		}
		for (const spark of sparks) {
			const tail = TAIL_MS / 1000;
			const from = {
				x: spark.x - spark.velocityX * tail,
				y: spark.y - spark.velocityY * tail,
			};
			const fade = spark.opacity * (1 - spark.ageMs / spark.lifeMs) ** 1.5;
			drawDot(context, from, spark, spark.size * scale, fade);
		}
	};

	return {
		/** `strength` is 0 to 1. */
		blast(strength: number, at: number) {
			pending = { strength, at };
		},

		/** `charge` is 0 to 1. */
		update(now: number, elapsedMs: number, charge: number) {
			if (!context) return;
			const diameter = globe.offsetWidth;
			// The charge was cancelled, rather than released.
			if (charge === 0 && !pending) letGo(diameter);
			gather(charge, elapsedMs);
			moveSparks(elapsedMs);
			for (const wave of waves) wave.ageMs += elapsedMs;
			waves = waves.filter((wave) => wave.ageMs < WAVE_CONFIG.durationMs);
			if (pending && now >= pending.at) {
				burst(pending.strength, diameter);
				pending = undefined;
			}

			const isEmpty = !gathering.length && !sparks.length && !waves.length;
			// Draw one last time to clear the canvas.
			if (isEmpty && isBlank) return;
			isBlank = isEmpty;
			draw(context, diameter);
		},
	};
}
