import { ApplicationRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { concat, interval, Subscription } from 'rxjs';
import { filter, first } from 'rxjs/operators';

/**
 * Tells people when a newer version of the site has been deployed.
 *
 * The service worker downloads new builds in the background but only switches
 * to them once every tab is closed. This checks for updates (on start, every
 * 30 minutes and when the tab becomes visible again) and, when one is ready,
 * offers a one-click refresh instead.
 */
@Component({
  selector: 'app-update-prompt',
  template: `
    <div class="fs-update" *ngIf="ready" role="status" aria-live="polite">
      <span class="fs-update__dot" aria-hidden="true"></span>
      <span class="fs-update__text">{{ 'A new version of the site is available.' | translate }}</span>
      <button type="button" class="fs-update__btn" (click)="reload()" [disabled]="reloading">
        {{ (reloading ? 'Refreshing…' : 'Refresh') | translate }}
      </button>
      <button type="button" class="fs-update__close" (click)="ready = false" [attr.aria-label]="'Later' | translate">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    </div>
  `,
})
export class UpdatePromptComponent implements OnInit, OnDestroy {
  ready = false;
  reloading = false;
  private subs = new Subscription();
  private readonly checkEveryMs = 30 * 60 * 1000;

  constructor(private sw: SwUpdate, private appRef: ApplicationRef, private zone: NgZone) {}

  ngOnInit(): void {
    if (!this.sw.isEnabled) return;

    this.subs.add(
      this.sw.versionUpdates
        .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'))
        .subscribe(() => this.zone.run(() => (this.ready = true)))
    );

    // The cached app can no longer be served (e.g. files evicted): reload onto the live build.
    this.subs.add(this.sw.unrecoverable.subscribe(() => document.location.reload()));

    // Poll only once the app is stable, otherwise the interval keeps Angular from settling.
    const stable$ = this.appRef.isStable.pipe(first((s) => s === true));
    this.subs.add(concat(stable$, interval(this.checkEveryMs)).subscribe(() => this.check()));

    document.addEventListener('visibilitychange', this.onVisible);
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  reload(): void {
    this.reloading = true;
    this.sw
      .activateUpdate()
      .catch(() => undefined)
      .then(() => document.location.reload());
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible') this.check();
  };

  private check(): void {
    this.sw.checkForUpdate().catch(() => undefined);
  }
}
