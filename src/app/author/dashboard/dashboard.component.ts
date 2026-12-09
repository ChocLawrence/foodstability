import { Component, OnInit } from '@angular/core';
import { CoreService } from '../../core/core.service';
import { PostsService } from '../../services/posts.service';

/**
 * Author home. Submissions are e-mailed (not stored) and articles are not linked
 * to author accounts, so the stats here describe the journal an author is
 * publishing in: output, readership, the current issue and what readers open most.
 */
@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
})
export class DashboardComponent implements OnInit {
  public loadingData = false;
  public user: any = null;

  public publishedCount = 0;
  public totalReads = 0;
  public thisYearCount = 0;
  public currentIssue: { volume: string; issue: string; count: number } | null = null;
  public mostRead: any[] = [];
  public latest: any[] = [];
  public readonly year = new Date().getFullYear();

  constructor(public _core: CoreService, private postsService: PostsService) {}

  ngOnInit(): void {
    this.user = this._core.loginUser ? this._core.loginUser.user : null;
    this.loadPosts();
  }

  get firstName(): string {
    return (this.user && this.user.firstname) || '';
  }

  loadPosts(): void {
    this.loadingData = true;
    const now = new Date();
    const data: any = {
      start: '2018-1-1',
      end: `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`,
      page: 1,
      page_size: 500,
      sortBy: 'created_at',
      sortOrder: 'desc',
    };
    this.postsService
      .getPosts(data)
      .then((res) => {
        const raw = res && res.data ? (Array.isArray(res.data) ? res.data : res.data.data || []) : [];
        this.buildStats(this._core.normalizeKeys(raw) || []);
        this.loadingData = false;
      })
      .catch((e) => {
        this.loadingData = false;
        this._core.handleError(e);
      });
  }

  private buildStats(posts: any[]): void {
    const views = (p: any) => Number(p.view_count) || 0;
    const num = (v: any) => parseInt(String(v), 10) || 0;

    this.publishedCount = posts.length;
    this.totalReads = posts.reduce((sum, p) => sum + views(p), 0);
    this.thisYearCount = posts.filter((p) => {
      const d = new Date(String(p.created_at || '').replace(' ', 'T'));
      return !isNaN(d.getTime()) && d.getFullYear() === this.year;
    }).length;

    const top = [...posts].sort((a, b) => num(b.volume) - num(a.volume) || num(b.issue) - num(a.issue))[0];
    this.currentIssue = top
      ? {
          volume: String(top.volume),
          issue: String(top.issue),
          count: posts.filter((p) => String(p.volume) === String(top.volume) && String(p.issue) === String(top.issue)).length,
        }
      : null;

    this.mostRead = [...posts].sort((a, b) => views(b) - views(a)).slice(0, 5);
    this.latest = posts.slice(0, 4);
  }

  getDate(date: string): string {
    return date ? this._core.formatDate(date) : '-';
  }
}
