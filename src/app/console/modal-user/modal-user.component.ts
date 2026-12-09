import { Component, OnInit, Input, Output, EventEmitter, ViewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { CoreService } from '../../core/core.service';
import { UrlsService } from '../../core/urls.service';
import { NgbModal, ModalDismissReasons } from '@ng-bootstrap/ng-bootstrap';
import { FormBuilder, Validators, FormGroup, FormArray } from '@angular/forms';
import { UsersService } from '../../services/users.service';

@Component({
  selector: 'app-modal-user',
  templateUrl: './modal-user.component.html',
  styleUrls: ['./modal-user.component.css']
})
export class ModalUserComponent implements OnInit {

  @ViewChild('userModal', { static: false }) userModal: any;


  public file: any;
  public imageObjectUrl: string | null = null;
  public preview: any;
  public default = 'assets/images/default.png';
  public modalTitle = '';
  public modalText = '';
  public loading = false;
  modalReference: any;
  closeResult!: string;


  userForm!: FormGroup;


  @Input() user: any;

  @Input() action: any;
  @Input() origin: any;
  @Output() userModalClosed = new EventEmitter();


  constructor(
    public core: CoreService,
    private fb: FormBuilder,
    public _urls: UrlsService,
    private usersService: UsersService,
    private modalService: NgbModal,
    private sanitizer: DomSanitizer) {

  }

  ngOnInit(): void {
    this.userForm = this.fb.group({
      firstname: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      lastname: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      gender: ['', Validators.required],
      role_id: [1, Validators.required],
      password: ['', [Validators.minLength(8)]],
    });
  }

  /** True when the admin is looking at their own account. */
  get isSelf(): boolean {
    const me = this.core.loginUser?.user;
    return !!(me && this.user && String(me.id) === String(this.user.id));
  }

  // convenience getter for easy access to form fields
  get f() { return this.userForm.controls; }



  openModal() {
    const timer = setTimeout(() => {
      if (this.action == 'view') {
        this.modalTitle = 'User details';
        this.modalReference = this.modalService.open(this.userModal, this.core.ngbModalOptions);
      } else if (this.action == 'addUser') {
        this.modalTitle = 'New user';
        this.userForm.reset({ firstname: '', lastname: '', email: '', phone: '', gender: '', role_id: 1, password: '' });
        this.userForm.controls['password'].setValidators([Validators.required, Validators.minLength(8)]);
        this.userForm.controls['password'].updateValueAndValidity();
        this.userForm.controls['role_id'].enable();
        this.modalReference = this.modalService.open(this.userModal, this.core.ngbModalOptions);
      } else if (this.action == 'updateUser') {
        this.modalTitle = 'Edit user';
        this.populateUserForm();
        this.modalReference = this.modalService.open(this.userModal, this.core.ngbModalOptions);
      } else if (this.action == 'deleteUser') {
        this.modalTitle = 'Delete user';
        this.modalText = `${this.user.firstname} ${this.user.lastname} (${this.user.email}) will lose access to the journal. This cannot be undone.`;
        this.modalReference = this.modalService.open(this.userModal, this.core.ngbModalOptions);
      }

      if (this.modalReference) {
        this.modalReference.result.then((result: any) => {
          this.closeResult = `Closed with: ${result}`;
        }, (reason: any) => {
          this.closeResult = `Dismissed ${this.getDismissReason(reason)}`;
          this.notifyOfModalDismissal();
        });
      }
      clearTimeout(timer);
    }, 10);
  }

  onSubmitUser() {
    if (!this.userFormIsValid() || this.loading) {
      this.userForm.markAllAsTouched();
      return false;
    }
    this.loading = true;
    const values = this.userForm.getRawValue();
    const request = this.action == 'addUser'
      ? this.usersService.createUser(values)
      : this.usersService.adminUpdateUser(this.user.id, values);
    request.then(() => {
      this.core.showSuccess(this.action == 'addUser' ? 'User created' : 'Saved', `${values.firstname} ${values.lastname}`);
      this.loading = false;
      this.closeModal();
    }).catch(e => {
      this.loading = false;
      this.core.handleError(e);
    });
    return false;
  }

  banUser() {
    this.loading = true;
    let id = this.user.id;
    if (!this.core.isEmptyOrNull(id)) {
      this.usersService.banUser(id).then(r => {
        this.core.showSuccess("Success", "Ban Successful...");
        this.loading = false;
        this.closeModal();
      }).catch(e => {
        this.loading = false;
        this.core.handleError(e);
      });
    } else {
      this.core.showError("Error", "Refreshing feed...");
    }
  }

  deleteUser() {
    this.loading = true;
    let id = this.user.id;
    if (!this.core.isEmptyOrNull(id)) {

      this.usersService.deleteUser(id).then(r => {
        this.core.showSuccess("Success", "Deletion Successful...");
        this.loading = false;
        this.closeModal();
      }).catch(e => {
        this.loading = false;
        this.core.handleError(e);
      });
    } else {
      this.core.showError("Error", "Refreshing feed...");
    }
  }

  populateUserForm() {
    this.userForm.reset({
      firstname: this.user.firstname || '',
      lastname: this.user.lastname || '',
      email: this.user.email || '',
      phone: this.user.phone || '',
      gender: this.user.gender || '',
      role_id: Number(this.user.role_id ?? this.user.roleid) === 2 ? 2 : 1,
      password: '',
    });
    this.userForm.controls['password'].setValidators([Validators.minLength(8)]);
    this.userForm.controls['password'].updateValueAndValidity();
    if (this.isSelf) this.userForm.controls['role_id'].disable();
    else this.userForm.controls['role_id'].enable();
  }

  userFormIsValid() {
    return !!this.userForm && this.userForm.valid;
  }

  restoreUserForm() {
    this.populateUserForm();
  }

  resetUserForm() {
    this.userForm?.reset();
  }

  fileChanged($event: any) {
    this.handleUpload($event);
  }
  

  handleUpload(event: any) {
    this.file = event.target.files[0];

    if (this.file && this.file.size > 1000000) {
      this.core.showError("Error", "Limit file to 1 mb");
      return;
    }

    if (this.imageObjectUrl) {
      URL.revokeObjectURL(this.imageObjectUrl);
      this.imageObjectUrl = null;
    }
    if (this.file) {
      this.imageObjectUrl = URL.createObjectURL(this.file);
      this.preview = this.sanitizer.bypassSecurityTrustResourceUrl(this.imageObjectUrl);
    }
  }

  getDate(date: string) {
    if (!this.core.isEmptyOrNull(date)) {
      return this.core.formatDate(date);
    } else {
      return "";
    }
  }

  getRole(role: any) {
    if (role == "1") {
      return "Author";
    } else if (role == "2") {
      return "Admin";
    }
    return false;
  }

  closeModal() {
    this.modalReference.close();
    this.notifyOfModalDismissal();
  }

  notifyOfModalDismissal() {
    if (this.imageObjectUrl) {
      URL.revokeObjectURL(this.imageObjectUrl);
      this.imageObjectUrl = null;
    }
    this.userModalClosed.emit();
    if (this.action == 'updateUser') {
      this.resetUserForm();
    }
  }


  private getDismissReason(reason: any): string {
    if (reason === ModalDismissReasons.ESC) {
      return 'by pressing ESC';
    } else if (reason === ModalDismissReasons.BACKDROP_CLICK) {
      return 'by clicking on a backdrop';
    } else {
      return `with: ${reason}`;
    }
  }

}

