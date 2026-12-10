import { Component, OnInit, ViewChild } from '@angular/core';
import { CoreService } from '../../core/core.service';
import { SubscribersService } from '../../services/subscribers.service';
import { MailingsService } from '../../services/mailings.service';
import { ActivatedRoute, Router } from '@angular/router';
import { routerTransition } from '../../router.animations';
import { NgbModal, ModalDismissReasons } from '@ng-bootstrap/ng-bootstrap';
import {
  FormBuilder,
  Validators,
  FormGroup,
  FormControl
} from '@angular/forms';
import { DatePipe } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser'
import {
  NgbDateStruct,
  NgbDateParserFormatter
} from "@ng-bootstrap/ng-bootstrap";

@Component({
  selector: 'app-subscribers',
  templateUrl: './subscribers.component.html',
  styleUrls: ['./subscribers.component.css']
})
export class SubscribersComponent implements OnInit {

  @ViewChild('subscriberModals', { static: false }) subscriberModals: any;
  @ViewChild('mailingModals', { static: false }) mailingModals: any;
  @ViewChild('recipientsModals', { static: false }) recipientsModals: any;


  public loadingData = false;
  public subscribers: any[] = [];
  public modes: any[] = [];
  public limit = 10;
  public subscribersCount = 0;
  public animationType = 'wanderingCubes';

  public theSubscriber: any;
  public origin = 'Subscribers';
  public subscriberModalAction = '';

  public activeTab: 'subscribers' | 'mailings' = 'subscribers';
  public loadingMailings = false;
  public mailings: any[] = [];
  public theMailing: any = null;
  public mailingModalAction = '';
  public recipientsMailing: any = null;

  constructor(public _core: CoreService,
    private datePipe: DatePipe,
    private subscribersService: SubscribersService,
    private mailingsService: MailingsService,
    private route: ActivatedRoute,
    private router: Router) { }

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('tab') === 'mailings') {
      this.activeTab = 'mailings';
    }
    this.getSubscribers();
    this.getMailings();
  }

  setTab(tab: 'subscribers' | 'mailings') {
    this.activeTab = tab;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'mailings' ? 'mailings' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  getMailings() {
    this.loadingMailings = true;
    this.mailingsService
      .getMailings()
      .then((result) => {
        this.mailings = result.data || [];
        this.loadingMailings = false;
      })
      .catch((e) => {
        this.loadingMailings = false;
        this._core.handleError(e);
      });
  }

  openMailingModal(action: string, mailing: any) {
    this.mailingModalAction = action;
    this.theMailing = mailing;
    this.mailingModals.openModal();
  }

  onMailingModalClosed() {
    this.mailingModalAction = '';
    this.theMailing = null;
  }

  openRecipientsModal(mailing: any) {
    if (!mailing) {
      return;
    }
    this.recipientsMailing = mailing;
    this.recipientsModals.openModal();
  }

  /** Copy a mailing (typically one already sent) into a new editable draft. */
  duplicateMailing(mailing: any) {
    this.loadingMailings = true;
    this.mailingsService
      .createMailing({ subject: mailing.subject, title: mailing.title, message: mailing.message, image_url: mailing.image_url })
      .then((result) => {
        this.loadingMailings = false;
        this._core.showSuccess('Duplicated', 'A new draft copy was created.');
        this.getMailings();
        this.openMailingModal('updateMailing', result.data);
      })
      .catch((e) => {
        this.loadingMailings = false;
        this._core.handleError(e);
      });
  }


  getSubscribers() {
    this.loadingData = true;

    this.subscribersService
      .getSubscribers()
      .then(subscribers => {
        this.subscribersCount = subscribers.data.length;
        // Newest first; the oldest imports have no date and go last.
        this.subscribers = this._core.normalizeKeys(subscribers.data).sort((a: any, b: any) =>
          (b.created_at ? Date.parse(String(b.created_at).replace(' ', 'T')) : 0) -
          (a.created_at ? Date.parse(String(a.created_at).replace(' ', 'T')) : 0));
        this.loadingData = false;
      })
      .catch(e => {
        this.loadingData = false;
        this._core.handleError(e);
      });

  }

  getsubscriberName(value: string) {
    let subscriber = this.subscribers.filter((item) => {
      return item._id == value;
    });
    return subscriber[0].name;
  }


  getModeName(value: string) {
    let mode = this.modes.filter((item) => {
      return item._id == value;
    });
    return mode[0].name;
  }


  openSubscriberModal(action: string, subscriber: any) {
    this.subscriberModalAction = action;
    this.theSubscriber = subscriber;
    this.subscriberModals.openModal();
  }

  onSubscriberModalClosed() {
    this.subscriberModalAction = '';
    this.theSubscriber = null;
    this.getSubscribers();
  }

  onsubscriberUpdated(id: any) {
    //this.getsubscriber(id, 'update');
  }

  formatAmount(cost: any) {
    if (!this._core.isEmptyOrNull(cost) || cost !== "")
      return Number(cost).toFixed(2);
    else return "-";
  }

  getDate(date: string) {
    if (!this._core.isEmptyOrNull(date)) {
      return this._core.formatDate(date);
    } else {
      return "";
    }
  }

  customizeExcelCell = (options: any) => {
    var gridCell = options.gridCell;
    if (!gridCell) {
      return;
    }

    if (gridCell.rowType === "data") {

      if (gridCell.column.dataField === 'createdat') {
        options.value = this.datePipe.transform(gridCell.value, "medium");
      }

    }
  };

}


