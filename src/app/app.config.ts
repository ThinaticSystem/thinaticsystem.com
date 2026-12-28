import type {ApplicationConfig} from '@angular/core';
import {provideRouter, withComponentInputBinding, withInMemoryScrolling} from '@angular/router';
import {routes} from './app.routes';

export const appConfig = {
	providers: [
		provideRouter(
			routes,
			withComponentInputBinding(),
			withInMemoryScrolling({scrollPositionRestoration: 'top', anchorScrolling: 'enabled'}),
		),
	],
} satisfies ApplicationConfig;
