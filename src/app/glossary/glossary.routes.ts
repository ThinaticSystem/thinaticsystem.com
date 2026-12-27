import type {Routes} from '@angular/router';

const routes = [
	{
		path: '',
		title: '用語集 | しなちくシステム',
		loadComponent: () => import('./index/index.component'),
	},
	{
		path: 'honi',
		title: 'ほに-用語集 | しなちくシステム',
		loadComponent: () => import('./honi/honi.component'),
	},
	{
		path: 'gomamayo',
		title: 'ゴママヨ-用語集 | しなちくシステム',
		loadComponent: () => import('./gomamayo/gomamayo.component'),
	},
] satisfies Routes;
export default routes;
