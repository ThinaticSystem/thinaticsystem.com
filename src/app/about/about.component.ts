import {AsyncPipe} from '@angular/common';
import {httpResource} from '@angular/common/http';
import {Component, inject} from '@angular/core';
import {MarkdownPipe} from 'ngx-markdown';
import {environment} from '../../environments/environment';
import {siteMarkdown} from '../providers/markdown/options';
import {LoadingService} from '../services/loading.service';

interface About {
	readonly title: string;
	readonly body: string;
}

@Component({
	selector: 'app-about',
	templateUrl: './about.component.html',
	providers: [siteMarkdown],
	imports: [AsyncPipe, MarkdownPipe],
})
export default class AboutComponent {
	protected readonly about = httpResource<About>(() => `${environment.cmsUrl}/about`);

	constructor() {
		inject(LoadingService).track(this.about.isLoading);
	}
}
