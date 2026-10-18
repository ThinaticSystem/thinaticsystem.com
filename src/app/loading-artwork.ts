import {environment} from '../environments/environment';

/** Shell-owned loading artwork; CMS content images stay with their features. */
export const loadingArtwork = {
	animated: environment.cmsUrl + '/uploads/loading_2c53045083.gif',
	reducedMotion: '/assets/site_logo.svg',
} as const;
