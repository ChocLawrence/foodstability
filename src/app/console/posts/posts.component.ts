import { Component, OnInit, ViewChild, Injectable } from '@angular/core';
import { CoreService } from '../../core/core.service';
import { UrlsService } from '../../core/urls.service';
import { PostsService } from '../../services/posts.service';
import { TagsService } from '../../services/tags.service';
import { CategoriesService } from '../../services/categories.service';
import { routerTransition } from '../../router.animations';
import {
  FormBuilder,
  Validators,
  FormGroup,
  FormControl,
} from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import {
  NgbModal,
  ModalDismissReasons,
  NgbDateParserFormatter,
  NgbDateStruct,
} from '@ng-bootstrap/ng-bootstrap';
import { DxDataGridComponent } from 'devextreme-angular';

@Injectable()
export class CustomDateParserFormatter extends NgbDateParserFormatter {
  readonly DELIMITER = '-';

  parse(value: string): NgbDateStruct {
    let result: any = null;
    if (value) {
      let date = value.split(this.DELIMITER);
      result = {
        day: parseInt(date[0], 10),
        month: parseInt(date[1], 10),
        year: parseInt(date[2], 10),
      };
    }
    return result;
  }

  format(date: NgbDateStruct): string {
    let result: any = null;
    if (date) {
      result =
        date.day + this.DELIMITER + date.month + this.DELIMITER + date.year;
    }
    return result;
  }
}

@Component({
  selector: 'app-posts',
  templateUrl: './posts.component.html',
  styleUrls: ['./posts.component.css'],
  animations: [routerTransition()],
})
export class PostsComponent implements OnInit {
  @ViewChild('postModals', { static: false }) postModals: any;
  @ViewChild('postsContainer', { static: false }) postsDataGrid:
    | DxDataGridComponent
    | undefined;

  public loadingData = false;
  public posts: any[] = [];
  public tags: any[] = [];
  public categories: any[] = [];
  public limit = 10;
  public postsCount = 0;
  public animationType = 'wanderingCubes';
  public searchForm: FormGroup;
  public defaultStartDate = '';
  public defaultEndDate = '';
  public defaultStatus = 'all';
  public stdate: any = { year: 0, month: 0, day: 0 };
  public endate: any = { year: 0, month: 0, day: 0 };
  public thisYears = new Date().getFullYear();
  public thisMonth = new Date().getMonth() + 1;
  public thisDay = new Date().getDate();
  public minDate = { year: 2018, month: 1, day: 1 };
  public maxDate = {
    year: this.thisYears,
    month: this.thisMonth,
    day: this.thisDay,
  };

  public data = {
    start: this.defaultStartDate,
    end: this.defaultEndDate,
    title: '',
    doi: '',
    volume: '',
    issue: '',
  };

  public genericPosts: any = [];
  public thePost: any;
  public origin = 'posts';
  public postModalAction = '';

  constructor(
    public _core: CoreService,
    public _urls: UrlsService,
    private datePipe: DatePipe,
    private _formBuilder: FormBuilder,
    private tagsService: TagsService,
    private categoriesService: CategoriesService,
    private postsService: PostsService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    this.searchForm = this._formBuilder.group({
      startd: [this.stdate],
      enddate: [this.endate],
      count: [''],
      title: [''],
      doi: [''],
      volume: [''],
      issue: [''],
    });
  }

  ngOnInit(): void {
    this.initializeDates();
    this.getCategories();
    this.getTags();
  }

  initializeDates() {
    let endDate = new Date();
    let startDate = this._core.getStartDate(endDate);
    // startDate.setDate(1);
    // startDate.setMonth(0);
    this.stdate.year = startDate.getFullYear();
    this.stdate.month = startDate.getMonth() + 1;
    this.stdate.day = startDate.getDate();
    this.endate.year = endDate.getFullYear();
    this.endate.month = endDate.getMonth() + 1;
    this.endate.day = endDate.getDate();
    this.refresh();
  }

  initForm() {
    this.searchForm = this._formBuilder.group({
      startd: [this.stdate],
      enddate: [this.endate],
      count: [''],
      title: [''],
      doi: [''],
      volume: [''],
      issue: [''],
    });
  }

  getCategories() {
    this.loadingData = true;

    this.categoriesService
      .getCategories()
      .then((categories) => {
        this.categories = this._core.normalizeKeys(categories.data);
        this.loadingData = false;
      })
      .catch((e) => {
        this.loadingData = false;
        this._core.handleError(e);
      });
  }

  getTags() {
    this.loadingData = true;

    this.tagsService
      .getTags()
      .then((tags) => {
        this.tags = this._core.normalizeKeys(tags.data);
        this.loadingData = false;
      })
      .catch((e) => {
        this.loadingData = false;
        this._core.handleError(e);
      });
  }

  refresh() {
    this.defaultEndDate = `${this.endate.year}-${this.endate.month}-${this.endate.day}`;
    this.defaultStartDate = `${this.stdate.year}-${this.stdate.month}-${this.stdate.day}`;

    this.initForm();

    let data = this.checkSearchStore();
    
    this.loadForm(data);
    this.getPosts(data);
  }

  onSubmit() {
    const search = this.searchForm.controls;
    let startDate = '';
    let endDate = '';
    if (search['startd'].value && search['enddate'].value) {
      startDate = `${search['startd'].value.year}-${search['startd'].value.month}-${search['startd'].value.day}`;
      endDate = `${search['enddate'].value.year}-${search['enddate'].value.month}-${search['enddate'].value.day}`;
    }

    let data: any = {};
    if (startDate) data.start = startDate;
    if (endDate) data.end = endDate;
    if (search['title'].value && search['title'].value.trim()) {
      data.title = search['title'].value.trim();
    }
    if (search['doi'].value && search['doi'].value.trim()) {
      data.doi = search['doi'].value.trim();
    }
    if (search['volume'].value) {
      data.volume = search['volume'].value;
    }
    if (search['issue'].value) {
      data.issue = search['issue'].value;
    }
    data.visibility = 0;
    this.getPosts(data);
  }

  onSearch() {
    // Trigger search when any field changes
    this.onSubmit();
  }

  refreshDataSource() {
    this.initForm();
    this.data = {
      start: this.defaultStartDate,
      end: this.defaultEndDate,
      title: '',
      doi: '',
      volume: '',
      issue: '',
    };
    this.getPosts(this.data);
  }

  loadForm(formData: any) {
    this.searchForm.patchValue({
      start: this.getStringDate(formData.start),
      end: formData.end,
      title: formData.title || '',
      doi: formData.doi || '',
      volume: formData.volume || '',
      issue: formData.issue || '',
    });
  }

  getStringDate(dateValue: any) {
    if (!this._core.isEmptyOrNull(dateValue)) {
      let newDate = new Date(dateValue);
      let outDate = { year: 0, month: 0, day: 0 };
      outDate.year = newDate.getFullYear();
      outDate.month = newDate.getMonth() + 1;
      outDate.day = newDate.getDate();
      return outDate;
    } else {
      return '';
    }
  }

  getPosts(data: any) {
    this.loadingData = true;

    let searchData = {
      start: data.start,
      end: data.end,
      title: data.title || '',
      doi: data.doi || '',
      volume: data.volume || '',
      issue: data.issue || '',
    };

    localStorage.setItem('posts_search_data', JSON.stringify(searchData));

    this.postsService
      .getPosts(data)
      .then((posts) => {
        if (posts.data.data) {
          this.postsCount = posts.data.data.length;
          this.posts = this._core.normalizeKeys(posts.data.data);
        }else{
          this.postsCount = posts.data.length;
          this.posts = this._core.normalizeKeys(posts.data);
        }

        this.genericPosts = posts.data;
        this.loadingData = false;
        this.openRequestedPost();
      })
      .catch((e) => {
        this.loadingData = false;
        this._core.handleError(e);
      });
  }

  /** Opens the post named by ?view=<id> (links from the dashboard), once. */
  openRequestedPost() {
    const id = this.route.snapshot.queryParamMap.get('view');
    if (!id) return;
    const post = (this.posts || []).find((p: any) => String(p.id) === id);
    this.router.navigate([], { relativeTo: this.route, queryParams: { view: null }, queryParamsHandling: 'merge', replaceUrl: true });
    if (post) this.openPostModal('view', post);
  }

  getTagName(value: string) {
    const tag = (this.tags || []).find((item) => item.id == value);
    return tag ? tag.name : '-';
  }

  openPostModal(action: string, Post: any) {
    this.postModalAction = action;
    this.thePost = Post;
    this.postModals.openModal();
  }

  onPostModalClosed() {
    this.postModalAction = '';
    this.thePost = null;
    this.refresh();
  }

  onPostUpdated(id: any) {
    //this.getPost(id, 'update');
  }

  formatAmount(cost: any) {
    if (!this._core.isEmptyOrNull(cost) || cost !== '')
      return Number(cost).toFixed(2);
    else return '-';
  }

  getDate(date: string) {
    if (!this._core.isEmptyOrNull(date)) {
      return this._core.formatDate(date);
    } else {
      return '';
    }
  }

  checkSearchStore() {

    let searchData = JSON.parse(
      localStorage.getItem('posts_search_data') as '{}'
    );
    let data: any = {};

    if (this._core.isEmptyOrNull(searchData)) {
      data = {
        start: this.defaultStartDate,
        end: this.defaultEndDate,
        title: '',
        doi: '',
        volume: '',
        issue: '',
        visibility: null,
      };
    } else {
      data = {
        start: searchData.start || this.defaultStartDate,
        end: searchData.end || this.defaultEndDate,
        title: searchData.title || '',
        doi: searchData.doi || '',
        volume: searchData.volume || '',
        issue: searchData.issue || '',
        visibility: null,
      };
    }
   
    return data;
  }


  onPageChange(page: number) {
    this.loadingData = true;
    let data = this.checkSearchStore();
    data.page = page;
    this.postsService
      .getPosts(data)
      .then((posts) => {
        if (posts.data.data) {
          this.postsCount = posts.data.data.length;
          this.posts = this._core.normalizeKeys(posts.data.data);
        } else {
          this.postsCount = posts.data.length;
          this.posts = this._core.normalizeKeys(posts.data);
        }
        this.genericPosts = posts.data;
        this.loadingData = false;
      })
      .catch((e) => {
        this.loadingData = false;
        this._core.handleError(e);
      });
  }

  prevPage() {
    // Deprecated - kept for backward compatibility if needed
    if (this.genericPosts.current_page > 1) {
      this.onPageChange(this.genericPosts.current_page - 1);
    }
  }

  nextPage() {
    // Deprecated - kept for backward compatibility if needed
    if (this.genericPosts.current_page < this.genericPosts.last_page) {
      this.onPageChange(this.genericPosts.current_page + 1);
    }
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
