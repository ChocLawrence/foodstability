import { Component, OnInit, ViewChild } from '@angular/core';
import { CoreService } from '../../core/core.service';
import { UsersService } from '../../services/users.service';
import { SubmissionService } from '../../services/submission.service';
import { routerTransition } from '../../router.animations';
import { NgbModal, ModalDismissReasons } from '@ng-bootstrap/ng-bootstrap';
import {
  FormBuilder,
  Validators,
  FormGroup,
  FormControl,
} from '@angular/forms';
import { DatePipe } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import {
  NgbDateStruct,
  NgbDateParserFormatter,
} from '@ng-bootstrap/ng-bootstrap';
import { DxDataGridComponent } from 'devextreme-angular';
@Component({
  selector: 'app-submission',
  templateUrl: './submission.component.html',
  styleUrls: ['./submission.component.css'],
})
export class SubmissionComponent implements OnInit {
  submissionForm!: FormGroup;
  public coverFile: any;
  public manuscriptFile: any;
  public supplementaryFile:any;

  public loading = false;
  public loadingData = false;
  public users: any[] = [];
  public limit = 10;
  public animationType = 'wanderingCubes';
  public user: any = null;
  public origin = 'users';
  public menu: any;

  constructor(
    public _core: CoreService,
    private datePipe: DatePipe,
    private fb: FormBuilder,
    private submissionService: SubmissionService,
    private usersService: UsersService
  ) {}

  ngOnInit(): void {
    this.menu = this._core.pageMenu;
    //this.redirectToLogin();
    this.initForm();
    this.getCurrentUser();
  }

  initForm() {
    this.submissionForm = this.fb.group({
      full_name: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      designation: ['', Validators.required],
      contact: [''],
      specialization: ['', Validators.required],
      uni_org: ['', Validators.required],
      article_type: ['', Validators.required],
      article_title: ['', Validators.required],
      cover: ['', Validators.required],
      manuscript: ['', Validators.required],
      confirm: [false, Validators.requiredTrue],
      supplementary: [''],
    });
  }

  getCurrentUser() {
    if (this._core.loginUser) {
      this.user = this._core.loginUser.user;
      this.prefillAuthor();
    }
  }

  getDate(date: string) {
    if (!this._core.isEmptyOrNull(date)) {
      return this._core.formatDate(date);
    } else {
      return '';
    }
  }

  coverFileChanged($event: any) {
    this.handleCoverUpload($event);
  }

  manuscriptFileChanged($event: any) {
    this.handleManuscriptUpload($event);
  }

  supplementaryFileChanged($event: any) {
    this.handleSupplementaryUpload($event);
  }

  handleCoverUpload(event: any) {
    this.coverFile = this.pickFile(event, 'cover');
  }

  handleManuscriptUpload(event: any) {
    this.manuscriptFile = this.pickFile(event, 'manuscript');
  }

  handleSupplementaryUpload(event: any) {
    this.supplementaryFile = this.pickFile(event, 'supplementary');
  }

  /** Returns the chosen file, or null (and clears the field) when it is over 1 MB. */
  private pickFile(event: any, control: string): File | null {
    const file: File | undefined = event?.target?.files?.[0];
    if (!file) return null;
    if (file.size > 1000000) {
      this._core.showError('File too large', `${file.name} is over 1 MB. Please choose a smaller file.`);
      event.target.value = '';
      this.submissionForm.controls[control].setValue('');
      return null;
    }
    return file;
  }

  onSubmit() {
    if (this.submissionFormIsValid()) {
      this.loading = true;
      let values = this.submissionForm.value;
      if (this.manuscriptFile) values.manuscriptFile = this.manuscriptFile;
      if (this.coverFile) values.coverFile = this.coverFile;
      if (this.supplementaryFile)
        values.supplementaryFile = this.supplementaryFile;

      this.addSubmission(values);
    }else{
    }

    return false;
  }

  addSubmission(values: any) {
    this.submissionService
      .addSubmission(values)
      .then((r) => {
        this._core.showSuccess('Manuscript submitted', 'Thank you. The editorial team will reply by e-mail.');
        this.loadingData = false;
        this.loading = false;
        this.resetSubmissionForm();
      })
      .catch((e) => {
        this.loadingData = false;
        this.loading = false;
        this._core.handleError(e);
      });
  }

  submissionFormIsValid() {
    return (
      this.submissionForm.controls['full_name'].valid &&
      this.submissionForm.controls['email'].valid &&
      this.submissionForm.controls['designation'].valid &&
      this.submissionForm.controls['specialization'].valid &&
      this.submissionForm.controls['uni_org'].valid &&
      this.submissionForm.controls['article_type'].valid &&
      this.submissionForm.controls['article_title'].valid &&
      this.submissionForm.controls['cover'].valid &&
      this.submissionForm.controls['manuscript'].valid &&
      this.submissionForm.controls['confirm'].valid
    );
  }

  /** Start from the signed-in author's own name and e-mail. */
  prefillAuthor() {
    if (!this.user || !this.submissionForm) return;
    const name = [this.user.firstname, this.user.lastname].filter(Boolean).join(' ');
    this.submissionForm.patchValue({ full_name: name, email: this.user.email || '' });
  }

  resetSubmissionForm() {
    this.submissionForm?.reset({ designation: '', article_type: '', confirm: false });
    this.coverFile = this.manuscriptFile = this.supplementaryFile = null;
    this.prefillAuthor();
  }

  customizeExcelCell = (options: any) => {
    var gridCell = options.gridCell;
    if (!gridCell) {
      return;
    }

    if (gridCell.rowType === 'data') {
      if (gridCell.column.dataField === 'created_at') {
        options.value = this.datePipe.transform(gridCell.value, 'medium');
      }
    }
  };
}
