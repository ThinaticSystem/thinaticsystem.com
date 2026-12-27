import {environment} from '../environments/environment';

/** 読み込み中に表示する画像 */
export const loadingArtwork = {
	animated: environment.cmsUrl + '/uploads/loading_2c53045083.gif',
	reducedMotion: '/assets/site_logo.svg',
} as const;
