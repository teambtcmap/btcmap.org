// Auto-grow for a textarea (#1793): the height that shows all of the text,
// between the `rows` it starts with and `maxRows`, past which it scrolls
// inside. Phones can't drag a textarea bigger (iOS Safari has no resize
// handle), so a long comment would otherwise scroll in a three-line box.

export type TextareaMetrics = {
	// The element's scrollHeight measured at `height: auto`: text plus padding
	scrollHeight: number;
	lineHeight: number;
	paddingY: number;
	borderY: number;
};

export type TextareaFit = {
	// Border-box height in px
	height: number;
	// True once the text needs more than `maxRows`: the textarea scrolls
	overflows: boolean;
};

export const fitTextarea = (
	{ scrollHeight, lineHeight, paddingY, borderY }: TextareaMetrics,
	rows: number,
	maxRows: number,
): TextareaFit => {
	const min = rows * lineHeight + paddingY + borderY;
	const max = Math.max(rows, maxRows) * lineHeight + paddingY + borderY;
	const content = scrollHeight + borderY;
	return {
		height: Math.min(Math.max(content, min), max),
		// scrollHeight is a whole number: text at exactly maxRows with a
		// fractional line height can come out a pixel over
		overflows: content > max + 1,
	};
};

// The computed-style fields measureTextarea reads
export type TextareaStyle = Pick<
	CSSStyleDeclaration,
	| "lineHeight"
	| "fontSize"
	| "paddingTop"
	| "paddingBottom"
	| "borderTopWidth"
	| "borderBottomWidth"
>;

export const measureTextarea = (
	style: TextareaStyle,
	scrollHeight: number,
): TextareaMetrics => {
	const px = (v: string) => Number.parseFloat(v) || 0;
	// `line-height: normal` doesn't parse; browsers draw it at about 1.2em
	const lineHeight = px(style.lineHeight) || px(style.fontSize) * 1.2;
	return {
		scrollHeight,
		lineHeight,
		paddingY: px(style.paddingTop) + px(style.paddingBottom),
		borderY: px(style.borderTopWidth) + px(style.borderBottomWidth),
	};
};
