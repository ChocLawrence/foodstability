import { Injectable } from '@angular/core';
import { HttpClient, HttpEvent } from '@angular/common/http';
import { Observable } from 'rxjs';
import { UrlsService } from '../core/urls.service';
import { CoreService } from '../core/core.service';

/** Newsletter mailings to subscribers, and the shared daily email quota. */
@Injectable({
  providedIn: 'root',
})
export class MailingsService {
  private apiBase: string;

  constructor(
    private http: HttpClient,
    private urlService: UrlsService,
    private core: CoreService
  ) {
    this.apiBase = this.urlService.apiUrl();
  }

  getMailings(): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'mailings', 'get', null, null);
  }

  getMailing(id: any): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'mailings/' + id, 'get', null, null);
  }

  createMailing(data: any): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'mailings', 'post', this.payload(data), null);
  }

  updateMailing(id: any, data: any): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'mailings/' + id, 'put', this.payload(data), null);
  }

  deleteMailing(id: any): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'mailings/' + id, 'delete', null, null);
  }

  getMailingRecipients(id: any): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'mailings/' + id + '/recipients', 'get', null, null);
  }

  /** Send one chunk synchronously; already-sent subscribers are skipped by the API. */
  sendMailingToSubscribers(id: any, subscriberIds: number[]): Promise<any> {
    return this.core.makeRemoteRequest(
      this.apiBase + 'mailings/' + id + '/send-to-subscribers', 'post',
      { subscriber_ids: subscriberIds.join(',') }, null, this.core.sendTimeout
    );
  }

  /** { sent, limit, remaining, resets_at } — shared by posts and mailings. */
  getDailyQuota(): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'newsletter/daily-quota', 'get', null, null);
  }

  resetDailyQuota(): Promise<any> {
    return this.core.makeRemoteRequest(this.apiBase + 'newsletter/reset-daily-quota', 'post', {}, null);
  }

  /** Upload an image for a mailing; resolves to { url, path, width, height }. */
  uploadImage(file: File): Observable<HttpEvent<any>> {
    const form = new FormData();
    form.append('upload', file);
    return this.http.post(this.apiBase + 'mailings/images', form, { reportProgress: true, observe: 'events' });
  }

  private payload(data: any) {
    return {
      subject: (data.subject || '').trim(),
      title: (data.title || '').trim(),
      message: data.message || '',
      image_url: (data.image_url || '').trim() || null,
    };
  }
}
