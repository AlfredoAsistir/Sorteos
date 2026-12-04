import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { FormNavigationDirective } from '../../core/forms/form-navigation.directive';
import { NotificationService } from '../../core/notifications/notification.service';
import { MaterialModule } from '../../material.module';
import { AdminUser, AdminUsersService } from '../../services/admin-users.service';
import { AdminUserEditDialogComponent } from './admin-user-edit-dialog.component';
import { AdminUserGiftDialogComponent } from './admin-user-gift-dialog.component';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [ReactiveFormsModule, MaterialModule, FormNavigationDirective],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUsersComponent implements OnInit {
  @ViewChild('tableScroll') private tableScroll?: ElementRef<HTMLDivElement>;
  readonly searchForm = this.fb.nonNullable.group({ search: [''] });
  mobileColumn: 'user' | 'name' | 'whatsApp' = 'user';
  users: AdminUser[] = [];
  page = 1;
  pageSize = 20;
  totalRecords = 0;
  loading = false;
  private search = '';

  constructor(
    private readonly fb: FormBuilder,
    private readonly service: AdminUsersService,
    private readonly notifications: NotificationService,
    private readonly dialog: MatDialog,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void { this.load(1); }

  searchUsers(): void {
    this.search = this.searchForm.controls.search.value.trim();
    this.load(1);
  }

  load(page: number): void {
    if (this.loading || page < 1 || (page > 1 && page > this.totalPages)) return;
    this.loading = true;
    this.service.getPage(page, this.pageSize, this.search)
      .pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: result => {
          this.users = result.data;
          this.totalRecords = result.totalRecords;
          this.page = result.page;
          this.pageSize = result.pageSize;
          if (this.tableScroll) this.tableScroll.nativeElement.scrollTop = 0;
        },
        error: () => this.notifications.show('Error', 'No fue posible cargar los usuarios.', 'error'),
      });
  }

  edit(user: AdminUser): void {
    this.dialog.open<AdminUserEditDialogComponent, AdminUser, boolean>(AdminUserEditDialogComponent, {
      data: user,
      width: '480px',
      maxWidth: 'calc(100vw - 32px)',
      disableClose: true,
    }).afterClosed().subscribe(updated => {
      if (updated) this.load(this.page);
    });
  }

  changePageSize(event: Event): void {
    const pageSize = Number((event.target as HTMLSelectElement).value);
    if (this.loading || ![20, 50, 100].includes(pageSize)) return;
    this.pageSize = pageSize;
    this.load(1);
  }

  assignGift(user: AdminUser): void {
    this.dialog.open<AdminUserGiftDialogComponent, AdminUser, boolean>(AdminUserGiftDialogComponent, {
      data: user,
      width: '480px',
      maxWidth: 'calc(100vw - 32px)',
      disableClose: true,
    }).afterClosed().subscribe(assigned => {
      if (assigned) this.load(this.page);
    });
  }

  changeMobileColumn(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'user' || value === 'name' || value === 'whatsApp') {
      this.mobileColumn = value;
    }
  }

  get totalPages(): number { return Math.ceil(this.totalRecords / this.pageSize); }
  get firstRecord(): number { return this.totalRecords ? (this.page - 1) * this.pageSize + 1 : 0; }
  get lastRecord(): number { return Math.min(this.page * this.pageSize, this.totalRecords); }
}
