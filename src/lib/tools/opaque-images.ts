const MAX_SIZE = 512;
const NEARLY_OPAQUE = 250;

/** Only Firefox shows the base color around the letters of an opaque paint */
const needed = typeof CSS !== 'undefined' && CSS.supports('-moz-orient', 'inline');

const checked = new Set<string>();

/** The first frame is enough for animated images */
function isOpaque(image: HTMLImageElement): boolean {
	const { naturalWidth, naturalHeight } = image;
	const scale = Math.min(1, MAX_SIZE / Math.max(naturalWidth, naturalHeight));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(naturalWidth * scale));
	canvas.height = Math.max(1, Math.round(naturalHeight * scale));

	const context = canvas.getContext('2d', { willReadFrequently: true });
	if (!context) return false;
	context.drawImage(image, 0, 0, canvas.width, canvas.height);

	const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
	for (let i = 3; i < data.length; i += 4) if (data[i] < NEARLY_OPAQUE) return false;
	return true;
}

/** Sets `variable` to `transparent` on the page once the image is known to have no transparency */
export function checkOpacity(url: string, variable: string): void {
	if (!needed || checked.has(url)) return;
	checked.add(url);

	const image = new Image();
	image.crossOrigin = 'anonymous';
	image.onload = () => {
		if (isOpaque(image)) document.documentElement.style.setProperty(variable, 'transparent');
	};
	image.onerror = () => checked.delete(url);
	image.src = url;
}
