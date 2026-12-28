import {Component} from '@angular/core';
import {RouterLink} from '@angular/router';

@Component({
	selector: 'app-index',
	templateUrl: './index.component.html',
	styleUrl: './index.component.scss',
	imports: [RouterLink],
})
export default class IndexComponent {}
