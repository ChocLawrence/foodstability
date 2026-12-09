import { Component, HostListener, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { CoreService } from '../../../core/core.service';
import { AuthenticationService } from '../../../services/authentication.service';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
})
export class HeaderComponent implements OnInit {
  public pushRightClass: any;
  public loadingData = false;
  public menuOpen = false;

  private readonly titles: { [key: string]: string } = {
    dashboard: 'Dashboard',
    posts: 'Posts',
    categories: 'Categories',
    tags: 'Tags',
    subscribers: 'Subscribers',
    users: 'Users',
    settings: 'Account',
    submission: 'Submission',
  };

  get user(): any {
    return this._core.loginUser ? this._core.loginUser.user : null;
  }

  get settingsLink(): string {
    return this.router.url.startsWith('/author') ? '/author/settings' : '/console/settings';
  }

  get sectionTitle(): string {
    const segment = this.router.url.split('?')[0].split('/')[2] || 'dashboard';
    return this.titles[segment] || 'Dashboard';
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  closeMenu(): void {
    this.menuOpen = false;
  }

  constructor(
    private translate: TranslateService,
    public router: Router,
    private authenticationService: AuthenticationService,
    public _core: CoreService
  ) {}

  ngOnInit() {}

  logout() {
    this.loadingData = false;
    this._core.showSuccess('Success', 'Logging off..');
    this.authenticationService
      .logout()
      .then((r) => {
        localStorage.clear();
        window.location.href = '/';
        this.loadingData = false;
      })
      .catch((e) => {
        this.loadingData = false;
        this._core.handleError(e);
      });
  }
}
