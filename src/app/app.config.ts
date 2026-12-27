import {provideHttpClient} from '@angular/common/http';
import type {ApplicationConfig} from '@angular/core';
import {provideRouter, withInMemoryScrolling} from '@angular/router';
import {MARKED_OPTIONS, provideMarkdown} from 'ngx-markdown';
import {routes} from './app.routes';
import {markedOptionsFactory} from './providers/markdown/options';

export const appConfig = {
	providers: [
		provideRouter(routes, withInMemoryScrolling({scrollPositionRestoration: 'top', anchorScrolling: 'enabled'})),
		provideHttpClient(),
		provideMarkdown({markedOptions: {provide: MARKED_OPTIONS, useFactory: markedOptionsFactory}}),
	],
} satisfies ApplicationConfig;
