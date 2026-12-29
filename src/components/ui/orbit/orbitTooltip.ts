import { clamp } from "./easing";

const GAP = 6;
const EDGE = 4;

interface TooltipHandlers {
	onShow: () => void;
	onHide: () => void;
}

/** Labels the icon under the cursor. Touch has no hover, so it's mouse only. */
export function createOrbitTooltip(
	root: HTMLElement,
	tooltip: HTMLElement,
	{ onShow, onHide }: TooltipHandlers,
) {
	let hovered: HTMLElement | null = null;
	let active: HTMLElement | null = null;

	for (const icon of root.querySelectorAll<HTMLElement>("[data-satellite]")) {
		icon.addEventListener("pointerenter", (event) => {
			if (event.pointerType === "mouse") hovered = icon;
		});
		icon.addEventListener("pointerleave", () => {
			if (hovered === icon) hovered = null;
		});
	}

	return {
		update(canShow: boolean) {
			const next = canShow ? hovered : null;
			if (next === active) return;
			active?.classList.remove("is-active");
			next?.classList.add("is-active");
			active = next;
			tooltip.classList.toggle("opacity-100", next !== null);
			if (next) {
				tooltip.textContent = next.dataset.label ?? "";
				onShow();
			} else {
				onHide();
			}
		},

		place() {
			if (!active) return;
			const bounds = root.getBoundingClientRect();
			const icon = active.getBoundingClientRect();
			const centre = icon.left + icon.width / 2 - bounds.left;
			const above = icon.top - bounds.top - tooltip.offsetHeight - GAP;
			const top = above < EDGE ? icon.bottom - bounds.top + GAP : above;
			const left = clamp(
				centre - tooltip.offsetWidth / 2,
				EDGE,
				bounds.width - tooltip.offsetWidth - EDGE,
			);
			tooltip.style.translate = `${left}px ${top}px`;
		},
	};
}
