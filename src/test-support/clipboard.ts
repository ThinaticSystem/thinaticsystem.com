import {TestBed} from '@angular/core/testing';
import {ClipboardService} from 'ngx-clipboard';
import {vi} from 'vitest';

/** JSDOMにないクリップボードの代わりに、コピーの成否をテストから決める */
export function stubClipboard() {
	const clipboard = TestBed.inject(ClipboardService);
	vi.spyOn(clipboard, 'isSupported', 'get').mockReturnValue(true);

	return vi.spyOn(clipboard, 'copyFromContent').mockReturnValue(true);
}
