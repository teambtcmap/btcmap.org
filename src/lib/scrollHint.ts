type ScrollMetrics = Pick<
	HTMLElement,
	"scrollTop" | "clientHeight" | "scrollHeight"
>;

// The bottom padding scrolls with the content, and hiding only that hides
// nothing worth a hint.
export const hasMoreBelow = (
	{ scrollTop, clientHeight, scrollHeight }: ScrollMetrics,
	bottomPadding: number,
): boolean => scrollHeight - clientHeight - scrollTop > bottomPadding;
