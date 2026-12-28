import type {Routes} from '@angular/router';

const routes = [
	{
		path: '',
		title: 'Discography | しなちくシステム',
		loadComponent: () => import('./discography.component'),
	},
	{
		path: '',
		loadChildren: () => import('./detail/detail.routes'),
	},
] satisfies Routes;
export default routes;
