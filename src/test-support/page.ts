import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {RouterTestingHarness} from '@angular/router/testing';
import {appConfig} from '../app/app.config';
import {LoadingService} from '../app/services/loading.service';
import {environment} from '../environments/environment';

/** 公開サイトと同じルーティングで画面を開く。通信の応答だけをテストから返す */
export async function openPage(path: string) {
	TestBed.configureTestingModule({providers: [...appConfig.providers, provideHttpClientTesting()]});
	const harness = await RouterTestingHarness.create(path);
	const http = TestBed.inject(HttpTestingController);

	const render = async () => {
		await new Promise(resolve => setTimeout(resolve));
		harness.detectChanges();
	};

	return {
		http,
		render,
		isLoading: () => TestBed.inject(LoadingService).loading(),

		async visit(nextPath: string) {
			await harness.navigateByUrl(nextPath);
		},

		async respond(url: string, body: Parameters<ReturnType<typeof http.expectOne>['flush']>[0]) {
			http.expectOne(url).flush(body);
			await render();
		},

		async fail(url: string, status = 503) {
			http.expectOne(url).flush(null, {status, statusText: 'Fixture'});
			await render();
		},
	};
}

export const cms = (path: string) => `${environment.cmsUrl}${path}`;
