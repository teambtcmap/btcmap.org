type ScrollMetrics = Pick<
	HTMLElement,
	"scrollTop" | "clientHeight" | "scrollHeight"
>;

// The modal's bottom padding scrolls with its content (24px at most), and
// hiding only that hides nothing worth a hint.
const BOTTOM_PADDING = 24;

export const hasMoreBelow = ({
	scrollTop,
	clientHeight,
	scrollHeight,
}: ScrollMetrics): boolean =>
	scrollHeight - clientHeight - scrollTop > BOTTOM_PADDING;
