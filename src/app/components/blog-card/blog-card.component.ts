import {DatePipe} from '@angular/common';
import {Component, input} from '@angular/core';
import {RouterLink} from '@angular/router';
import {environment} from '../../../environments/environment';
import type {Blog} from '../../interfaces/blog';

@Component({
	selector: 'app-blog-card',
	templateUrl: './blog-card.component.html',
	styleUrl: './blog-card.component.scss',
	imports: [DatePipe, RouterLink],
})
export class BlogCardComponent {
	readonly article = input.required<Blog>();
	readonly environment = environment;
}
