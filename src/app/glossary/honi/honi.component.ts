import {Component, OnDestroy, OnInit, ChangeDetectionStrategy} from '@angular/core';
import {Title} from '@angular/platform-browser';
import {LoadingService} from '../../services/loading.service';

@Component({
	standalone: true,
	selector: 'app-honi',
	templateUrl: './honi.component.html',
	changeDetection: ChangeDetectionStrategy.Eager,
	styleUrls: ['./honi.component.scss'],
})
export default class HoniComponent implements OnInit, OnDestroy {
	constructor(
		private readonly titleService: Title,
		public readonly loadingService: LoadingService,
	) {}

	ngOnInit(): void {
		this.titleService.setTitle('ほに-用語集 | しなちくシステム');
		this.loadingService.loading = false;
	}

	ngOnDestroy(): void {
		this.loadingService.loading = true;
	}
}
