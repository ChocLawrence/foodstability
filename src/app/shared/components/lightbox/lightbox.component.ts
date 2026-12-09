import { Component, HostListener } from '@angular/core';

/**
 * App-wide image viewer. Any element with a `data-lightbox` attribute opens
 * its image (the attribute value, or the first <img> inside) full size.
 */
@Component({
  selector: 'app-lightbox',
  template: `
    <div class="fs-lightbox" *ngIf="src" (click)="close()" role="dialog" aria-modal="true" [attr.aria-label]="alt">
      <button type="button" class="fs-lightbox__close" (click)="close()" aria-label="Close">
        <i class="fa fa-times" aria-hidden="true"></i>
      </button>
      <figure class="fs-lightbox__figure" (click)="$event.stopPropagation()">
        <img [src]="src" [alt]="alt" />
        <figcaption *ngIf="alt">{{ alt }}</figcaption>
      </figure>
    </div>
  `,
})
export class LightboxComponent {
  src: string | null = null;
  alt = '';

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const trigger = (event.target as HTMLElement | null)?.closest('[data-lightbox]') as HTMLElement | null;
    if (!trigger) return;
    const img = trigger.querySelector('img');
    const src = trigger.getAttribute('data-lightbox') || img?.currentSrc || img?.src;
    if (!src) return;
    event.preventDefault();
    event.stopPropagation();
    this.src = src;
    this.alt = img?.alt || '';
    document.body.classList.add('fs-lightbox-open');
  }

  @HostListener('document:keydown.escape')
  close(): void {
    this.src = null;
    document.body.classList.remove('fs-lightbox-open');
  }
}
