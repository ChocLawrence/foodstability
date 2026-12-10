import { Component, Input, Output, EventEmitter, ViewChild } from '@angular/core';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { CoreService } from '../../core/core.service';
import { MailingsService } from '../../services/mailings.service';
import { PostsService } from '../../services/posts.service';

export type NewsletterContentType = 'mailing' | 'post';

/**
 * "Email subscribers" modal for a post or a mailing: shows every subscriber
 * with its send status, lets the admin pick recipients, and sends them in
 * small chunks (one synchronous API request per chunk) with live progress.
 * The API tracks each (item, subscriber) send, so an interrupted or repeated
 * send never emails anyone twice.
 */
@Component({
  selector: 'app-modal-mailing-recipients',
  templateUrl: './modal-mailing-recipients.component.html',
  styleUrls: ['./modal-mailing-recipients.component.css'],
})
export class ModalMailingRecipientsComponent {
  @ViewChild('recipientsModal', { static: false }) recipientsModal: any;

  @Input() content: any;
  @Input() contentType: NewsletterContentType = 'mailing';
  @Output() recipientsModalClosed = new EventEmitter();
  @Output() recipientsUpdated = new EventEmitter<{ sent: number; failed: number; total: number }>();

  public modalTitle = '';
  public itemTitle = '';
  public loadingData = false;
  public recipients: any[] = [];
  public selected = new Set<number>();
  public selectCount: number | null = null;
  /** { sent, limit, remaining, resets_at } */
  public dailyQuota: any = null;
  public sending = false;
  public sendProgress = { total: 0, processed: 0, sent: 0, failed: 0 };
  public confirmResetQuota = false;
  public resettingQuota = false;
  /** Set when the user asks to stop: the current chunk finishes, then the loop ends. */
  public stopRequested = false;
  /** Last "mail account unusable" error from the API, shown until the next send. */
  public accountProblem = '';

  /** Emails per request; each chunk is delivered over SMTP before the API replies. */
  private readonly chunkSize = 5;
  private modalRef: NgbModalRef | null = null;

  constructor(
    public core: CoreService,
    private mailingsService: MailingsService,
    private postsService: PostsService,
    private modalService: NgbModal
  ) {}

  openModal() {
    setTimeout(() => {
      if (!this.content || !this.content.id) {
        this.core.showError('Error', 'Nothing to send.');
        return;
      }
      this.itemTitle = this.contentType === 'mailing' ? this.content.subject : this.content.title;
      this.modalTitle = this.contentType === 'mailing' ? 'Send mailing' : 'Email article to subscribers';
      this.recipients = [];
      this.selected = new Set();
      this.selectCount = null;
      this.confirmResetQuota = false;
      this.accountProblem = '';
      this.sendProgress = { total: 0, processed: 0, sent: 0, failed: 0 };
      this.loadRecipients();

      this.modalRef = this.modalService.open(this.recipientsModal, {
        ...this.core.ngbModalOptionsXl,
        scrollable: true,
        // Never let the modal close while a send loop is running.
        beforeDismiss: () => !this.sending,
      });
      this.modalRef.result.then(
        () => this.recipientsModalClosed.emit(),
        () => this.recipientsModalClosed.emit()
      );
    }, 10);
  }

  closeModal() {
    if (!this.sending && this.modalRef) {
      this.modalRef.close();
    }
  }

  // ---- Data -----------------------------------------------------------------

  loadRecipients() {
    if (!this.content || !this.content.id) {
      return;
    }
    this.loadDailyQuota();
    this.loadingData = true;

    const request = this.contentType === 'mailing'
      ? this.mailingsService.getMailingRecipients(this.content.id)
      : this.postsService.getPostRecipients(this.content.id);

    request
      .then((result) => {
        this.recipients = result.data || [];
        // Drop selections that are no longer sendable.
        const pending = new Set(this.pendingIds());
        this.selected = new Set([...this.selected].filter((id) => pending.has(id)));
        this.loadingData = false;
      })
      .catch((e) => {
        this.loadingData = false;
        this.core.handleError(e);
      });
  }

  loadDailyQuota() {
    this.mailingsService
      .getDailyQuota()
      .then((result) => (this.dailyQuota = result.data || null))
      .catch(() => (this.dailyQuota = null));
  }

  confirmResetQuotaNow() {
    this.confirmResetQuota = false;
    this.resettingQuota = true;
    this.mailingsService
      .resetDailyQuota()
      .then((result) => {
        this.dailyQuota = result.data || null;
        this.resettingQuota = false;
        this.core.showSuccess('Done', "Today's email counter was reset to 0.");
      })
      .catch((e) => {
        this.resettingQuota = false;
        this.core.handleError(e);
      });
  }

  // ---- Counts & selection -----------------------------------------------------

  get sentCount(): number {
    return this.recipients.filter((r) => r.sent).length;
  }

  get failedCount(): number {
    return this.recipients.filter((r) => !r.sent && r.error).length;
  }

  get pendingCount(): number {
    return this.recipients.length - this.sentCount;
  }

  get overQuota(): boolean {
    return !!this.dailyQuota && this.selected.size > this.dailyQuota.remaining;
  }

  get progressPercent(): number {
    return this.sendProgress.total ? Math.round((this.sendProgress.processed / this.sendProgress.total) * 100) : 0;
  }

  get busy(): boolean {
    return this.sending || this.loadingData;
  }

  private pendingIds(): number[] {
    return this.recipients.filter((r) => !r.sent).map((r) => r.subscriber_id);
  }

  isSelected(id: number): boolean {
    return this.selected.has(id);
  }

  toggle(row: any) {
    if (row.sent || this.sending) {
      return;
    }
    if (this.selected.has(row.subscriber_id)) {
      this.selected.delete(row.subscriber_id);
    } else {
      this.selected.add(row.subscriber_id);
    }
    this.selected = new Set(this.selected);
  }

  selectAllPending() {
    this.selected = new Set(this.pendingIds());
  }

  selectFailed() {
    this.selected = new Set(this.recipients.filter((r) => !r.sent && r.error).map((r) => r.subscriber_id));
  }

  /** Select the first N subscribers not sent yet (newest subscribers first, as listed). */
  selectFirstN() {
    const n = Math.floor(Number(this.selectCount));
    if (!n || n < 1) {
      this.core.showError('Error', 'Enter how many subscribers to select.');
      return;
    }
    const pending = this.pendingIds();
    this.selected = new Set(pending.slice(0, n));
    if (n > pending.length) {
      this.core.showInfo('Selection adjusted', `Only ${pending.length} subscriber(s) have not received it yet — all of them are selected.`);
    }
  }

  clearSelection() {
    this.selected = new Set();
    this.selectCount = null;
  }

  // ---- Sending ----------------------------------------------------------------

  private sendChunk(ids: number[]): Promise<any> {
    return this.contentType === 'mailing'
      ? this.mailingsService.sendMailingToSubscribers(this.content.id, ids)
      : this.postsService.sendPostToSubscribers(this.content.id, ids);
  }

  requestStop() {
    this.stopRequested = true;
  }

  async send() {
    if (this.sending || this.selected.size === 0) {
      return;
    }

    // Keep the list order (newest subscribers first).
    let ids = this.recipients.map((r) => r.subscriber_id).filter((id) => this.selected.has(id));

    if (this.dailyQuota && typeof this.dailyQuota.remaining === 'number') {
      if (this.dailyQuota.remaining <= 0) {
        this.core.showError('Daily limit reached', "Today's email limit is used up. Try again tomorrow.");
        return;
      }
      if (ids.length > this.dailyQuota.remaining) {
        ids = ids.slice(0, this.dailyQuota.remaining);
        this.core.showInfo('Selection adjusted', `Only ${ids.length} email(s) can still be sent today. Send the rest tomorrow.`);
      }
    }

    this.sending = true;
    this.stopRequested = false;
    this.accountProblem = '';
    this.sendProgress = { total: ids.length, processed: 0, sent: 0, failed: 0 };
    let quotaExhausted = false;
    let networkError: any = null;
    let accountError = '';

    for (let i = 0; i < ids.length && !quotaExhausted && !networkError && !accountError && !this.stopRequested; i += this.chunkSize) {
      const chunk = ids.slice(i, i + this.chunkSize);
      let result: any = null;
      try {
        result = await this.sendChunk(chunk);
      } catch (e: any) {
        if (e && e.status === 429) {
          // Quota ran out (e.g. another admin was sending at the same time).
          quotaExhausted = true;
          break;
        }
        if (e && e.status === 503) {
          // The mail account itself is unusable (e.g. rejected login): retrying cannot help.
          accountError = (e.error && typeof e.error.message === 'string' && e.error.message) || 'The mail server refused to send.';
          break;
        }
        // One retry: the API skips subscribers who already got it, so a retry never duplicates.
        try {
          result = await this.sendChunk(chunk);
        } catch (e2: any) {
          networkError = e2;
        }
      }

      if (result) {
        const data = result.data || {};
        this.sendProgress.sent += data.sent || 0;
        this.sendProgress.failed += data.failed || 0;
        this.sendProgress.processed += chunk.length;
        quotaExhausted = !!data.quota_exhausted;
        if (data.quota) {
          this.dailyQuota = data.quota;
        }
        // Reflect results in the list right away.
        (data.results || []).forEach((r: any) => {
          const row = this.recipients.find((x) => x.subscriber_id === r.subscriber_id);
          if (row) {
            row.sent = !!r.success;
            row.error = r.success ? null : r.error;
            row.sent_at = r.success ? new Date().toISOString() : row.sent_at;
          }
          if (r.success) {
            this.selected.delete(r.subscriber_id);
          }
        });
        // Rows skipped as already sent are no longer selectable either.
        chunk.forEach((id) => {
          const row = this.recipients.find((x) => x.subscriber_id === id);
          if (!row || row.sent) {
            this.selected.delete(id);
          }
        });
        this.selected = new Set(this.selected);
        this.recipients = [...this.recipients];
      }
    }

    const { sent, failed, total, processed } = this.sendProgress;
    const stopped = this.stopRequested;
    this.sending = false;
    this.stopRequested = false;

    if (accountError) {
      this.accountProblem = accountError;
      this.core.showError('Email account problem', accountError);
    } else if (networkError) {
      this.core.showError(
        'Sending interrupted',
        `${sent} of ${total} email(s) were sent before a connection error. Press Send again to continue — nobody gets a duplicate.`
      );
    } else if (quotaExhausted) {
      this.core.showWarning('Daily limit reached', `${sent} email(s) were sent before today's limit ran out. Send to the rest tomorrow.`);
    } else if (stopped) {
      this.core.showInfo('Sending stopped', `${sent} email(s) sent; ${total - processed} not attempted.`);
    } else if (failed > 0) {
      this.core.showWarning('Finished with errors', `${sent} sent, ${failed} failed. Use "Select failed" to retry them.`);
    } else {
      this.core.showSuccess('Sent', `${sent} email(s) sent successfully.`);
    }

    this.loadRecipients();
    this.recipientsUpdated.emit({ sent, failed, total });
  }
}
