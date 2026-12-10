import { Component, Input, Output, EventEmitter, ViewChild } from '@angular/core';
import { HttpEventType } from '@angular/common/http';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { CoreService } from '../../core/core.service';
import { MailingsService } from '../../services/mailings.service';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/** Compose / edit / view / delete a newsletter mailing (Subscribers > Mailings). */
@Component({
  selector: 'app-modal-mailing',
  templateUrl: './modal-mailing.component.html',
  styleUrls: ['./modal-mailing.component.css'],
})
export class ModalMailingComponent {
  @ViewChild('mailingModal', { static: false }) mailingModal: any;
  /*
   * The form lives in an ng-template rendered by NgbModal, where @ViewChild
   * cannot reach: the editor instance and its file input are handed over by
   * the editor's onInitialized event instead.
   */
  private editor: any = null;
  private bodyImageInput: HTMLInputElement | null = null;

  @Input() mailing: any;
  @Input() action = '';
  @Output() mailingModalClosed = new EventEmitter();
  @Output() mailingSaved = new EventEmitter<any>();
  @Output() mailingDeleted = new EventEmitter<any>();
  /** "Save & choose recipients": the parent opens the recipients modal for this mailing. */
  @Output() sendRequested = new EventEmitter<any>();

  public form: FormGroup;
  public modalTitle = '';
  public saving = false;
  public submitted = false;
  public mode: 'edit' | 'preview' = 'edit';
  public uploadingBody = false;
  public uploadingHeader = false;
  public headerUploadProgress = 0;

  public toolbarItems: any[] = [];
  private modalRef: NgbModalRef | null = null;

  constructor(
    public core: CoreService,
    private fb: FormBuilder,
    private mailingsService: MailingsService,
    private modalService: NgbModal
  ) {
    this.form = this.fb.group({
      subject: ['', [Validators.required, Validators.maxLength(200)]],
      title: ['', [Validators.required, Validators.maxLength(255)]],
      message: [''],
      image_url: ['', [Validators.maxLength(500), Validators.pattern(/^\s*(https?:\/\/\S+)?\s*$/i)]],
    });

    this.toolbarItems = [
      { name: 'undo' }, { name: 'redo' }, { name: 'separator' },
      { name: 'header', acceptedValues: [false, 2, 3] }, { name: 'separator' },
      { name: 'bold' }, { name: 'italic' }, { name: 'underline' }, { name: 'separator' },
      { name: 'alignLeft' }, { name: 'alignCenter' }, { name: 'separator' },
      { name: 'orderedList' }, { name: 'bulletList' }, { name: 'blockquote' }, { name: 'separator' },
      { name: 'link' },
      {
        widget: 'dxButton',
        options: {
          icon: 'image',
          hint: 'Insert image',
          stylingMode: 'text',
          onClick: () => this.bodyImageInput?.click(),
        },
      },
      { name: 'separator' }, { name: 'clear' },
    ];
  }

  onEditorInitialized(e: any, fileInput: HTMLInputElement) {
    this.editor = e.component;
    this.bodyImageInput = fileInput;
  }

  get f() {
    return this.form.controls;
  }

  get readOnly(): boolean {
    return this.action === 'viewMailing';
  }

  get isEditor(): boolean {
    return this.action === 'addMailing' || this.action === 'updateMailing';
  }

  get busy(): boolean {
    return this.saving || this.uploadingBody || this.uploadingHeader;
  }

  openModal() {
    setTimeout(() => {
      this.submitted = false;
      this.saving = false;
      this.mode = this.readOnly ? 'preview' : 'edit';

      if (this.action === 'addMailing') {
        this.modalTitle = 'Compose mailing';
        this.form.reset({ subject: '', title: '', message: '', image_url: '' });
      } else {
        const m = this.mailing || {};
        this.form.reset({ subject: m.subject || '', title: m.title || '', message: m.message || '', image_url: m.image_url || '' });
        this.modalTitle = this.action === 'updateMailing' ? 'Edit mailing'
          : this.action === 'viewMailing' ? 'View mailing' : 'Delete mailing';
      }

      const options = this.action === 'deleteMailing' ? this.core.ngbModalOptions : { ...this.core.ngbModalOptionsXl, scrollable: true };
      this.modalRef = this.modalService.open(this.mailingModal, {
        ...options,
        beforeDismiss: () => !this.saving,
      });
      this.modalRef.result.then(
        () => this.mailingModalClosed.emit(),
        () => this.mailingModalClosed.emit()
      );
    }, 10);
  }

  close() {
    this.modalRef?.close();
  }


  // ---- Validation -------------------------------------------------------------

  /** True when the editor holds no text and no image. */
  messageIsEmpty(): boolean {
    const html: string = this.form.value.message || '';
    if (/<img\s/i.test(html)) {
      return false;
    }
    const div = document.createElement('div');
    div.innerHTML = html;
    return (div.textContent || '').trim() === '';
  }

  // ---- Images -----------------------------------------------------------------

  private validateFile(file: File): string | null {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return 'Only JPEG, PNG, GIF or WebP images are allowed.';
    }
    if (file.size > MAX_BYTES) {
      return 'The image may not be larger than 10 MB.';
    }
    return null;
  }

  private upload(file: File, onProgress?: (pct: number) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      this.mailingsService.uploadImage(file).subscribe({
        next: (event: any) => {
          if (event.type === HttpEventType.UploadProgress && event.total && onProgress) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          } else if (event.type === HttpEventType.Response) {
            const url = event.body?.data?.url;
            url ? resolve(url) : reject('Image upload failed.');
          }
        },
        error: (err: any) => {
          const msg = err?.error?.message;
          const first = msg && typeof msg === 'object' ? (Object.values(msg)[0] as any)?.[0] : null;
          reject(first || (typeof msg === 'string' && msg) || 'Image upload failed.');
        },
      });
    });
  }

  async onBodyImageChosen(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) {
      return;
    }
    const problem = this.validateFile(file);
    if (problem) {
      this.core.showError('Image', problem);
      return;
    }
    const editor = this.editor;
    const range = editor?.getSelection(true);
    const index = range ? range.index : editor ? editor.getLength() : 0;

    this.uploadingBody = true;
    try {
      const url = await this.upload(file);
      if (editor) {
        editor.insertEmbed(index, 'extendedImage', { src: url, alt: '' });
        editor.setSelection(index + 1, 0);
      }
    } catch (e: any) {
      this.core.showError('Image', String(e));
    } finally {
      this.uploadingBody = false;
    }
  }

  async onHeaderImageChosen(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) {
      return;
    }
    const problem = this.validateFile(file);
    if (problem) {
      this.core.showError('Image', problem);
      return;
    }
    this.uploadingHeader = true;
    this.headerUploadProgress = 0;
    try {
      const url = await this.upload(file, (p) => (this.headerUploadProgress = p));
      this.form.patchValue({ image_url: url });
      this.form.controls['image_url'].markAsDirty();
    } catch (e: any) {
      this.core.showError('Image', String(e));
    } finally {
      this.uploadingHeader = false;
    }
  }

  removeHeaderImage() {
    this.form.patchValue({ image_url: '' });
  }

  /**
   * Images pasted or dropped into the editor arrive as base64, which Gmail and
   * Outlook block. Upload each one and point the message at the hosted copy.
   */
  private async hostInlineImages(html: string): Promise<string> {
    const matches = Array.from(new Set(html.match(/data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+/gi) || []));
    for (const dataUrl of matches) {
      const [meta, b64] = dataUrl.split(',');
      const type = meta.substring(5, meta.indexOf(';')).replace('jpg', 'jpeg');
      const bytes = atob(b64);
      const arr = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) {
        arr[i] = bytes.charCodeAt(i);
      }
      const file = new File([arr], 'pasted.' + type.split('/')[1], { type });
      const problem = this.validateFile(file);
      if (problem) {
        throw problem;
      }
      const url = await this.upload(file);
      html = html.split(dataUrl).join(url);
    }
    return html;
  }

  // ---- Save / delete ----------------------------------------------------------

  async save(thenSend = false) {
    this.submitted = true;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.messageIsEmpty()) {
      this.mode = 'edit';
      this.core.showError('Missing information', 'Fill in the subject, title and message.');
      return;
    }

    this.saving = true;
    try {
      const message = await this.hostInlineImages(this.form.value.message || '');
      this.form.patchValue({ message }, { emitEvent: false });
      const values = { ...this.form.value, message };

      const result = this.action === 'updateMailing'
        ? await this.mailingsService.updateMailing(this.mailing.id, values)
        : await this.mailingsService.createMailing(values);

      this.saving = false;
      this.core.showSuccess('Saved', result.message || 'Mailing saved.');
      this.mailingSaved.emit(result.data);
      this.close();
      if (thenSend && result.data) {
        this.sendRequested.emit(result.data);
      }
    } catch (e: any) {
      this.saving = false;
      if (typeof e === 'string') {
        this.core.showError('Image', e);
      } else {
        this.core.handleError(e);
      }
    }
  }

  async confirmDelete() {
    if (!this.mailing?.id) {
      return;
    }
    this.saving = true;
    try {
      const result = await this.mailingsService.deleteMailing(this.mailing.id);
      this.saving = false;
      this.core.showSuccess('Deleted', result.message || 'Mailing deleted.');
      this.mailingDeleted.emit(this.mailing.id);
      this.close();
    } catch (e) {
      this.saving = false;
      this.core.handleError(e);
    }
  }

  requestSend() {
    const m = this.mailing;
    this.close();
    this.sendRequested.emit(m);
  }
}
