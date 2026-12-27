import type {Routes} from '@angular/router';

export const routes = [
	{
		path: '',
		title: 'しなちくシステム',
		loadComponent: () => import('./index/index.component'),
	},
	{
		path: 'about',
		title: 'しなちくシステムについて | しなちくシステム',
		loadComponent: () => import('./about/about.component'),
	},
	{
		path: 'blog',
		loadChildren: () => import('./blog/blog.routes'),
	},
	{
		path: 'discography',
		loadChildren: () => import('./discography/discography.routes'),
	},
	{
		path: 'glossary',
		loadChildren: () => import('./glossary/glossary.routes'),
	},
	{
		path: '404',
		loadComponent: () => import('./notfound/notfound.component'),
	},
	{
		path: '**',
		redirectTo: '404',
	},
] satisfies Routes;
