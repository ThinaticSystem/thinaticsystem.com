import {httpResource} from '@angular/common/http';
import {Component, inject} from '@angular/core';
import {MarkdownComponent} from 'ngx-markdown';
import {environment} from '../../environments/environment';
import {LoadingService} from '../services/loading.service';

interface About {
	readonly title: string;
	readonly body: string;
}

@Component({
	selector: 'app-about',
	templateUrl: './about.component.html',
	imports: [MarkdownComponent],
})
export default class AboutComponent {
	readonly about = httpResource<About>(() => `${environment.cmsUrl}/about`);

	constructor() {
		inject(LoadingService).track(this.about.isLoading);
	}
}
